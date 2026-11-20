# Deploy lên VPS (Ubuntu + PM2 + Nginx + HTTPS) — nhiều app trên 1 server

Build trên máy Windows bằng **Git Bash**, upload bản đã build lên VPS, PM2 chạy app, Nginx đứng trước làm HTTPS.
VPS **không cần** source code hay chạy `npm install`. Một VPS chạy được **nhiều app** (nhiều source): mỗi app có
thư mục, cổng, domain, nginx site và process PM2 riêng.

```
Máy local (Git Bash)                         VPS (Ubuntu)
─────────────────────                        ─────────────────────────────────────────────
<repo>/scripts/deploy/deploy.sh              /var/www/
  ├─ build.sh → deploy-pkg.tar.gz ──scp──►     PORTS.md                  sổ cổng của các app
  └─ ssh: giải nén, đổi symlink, pm2 start     markvault/
                                                 releases/<timestamp>/   mỗi lần deploy 1 bản
                                                 current -> releases/<timestamp>
                                                 shared/.env             PORT + bí mật (tạo tay)
                                                 shared/data/            dữ liệu, không mất khi deploy
                                               app2/ (cấu trúc y hệt)
                                             /etc/nginx/sites-available/{markvault,app2}
                                             ~/.pm2/logs/<app>-out.log, <app>-error.log

Internet ──443──► Nginx ─┬─ markvault.example.com ──► 127.0.0.1:3000  (PM2: markvault)
                         └─ app2.example.com      ──► 127.0.0.1:3001  (PM2: app2)
```

**Quy ước:** tên app = tên thư mục trong `/var/www/` = tên process PM2 = tên file nginx site.
Script tự lấy tên PM2 từ thư mục cuối của `APP_DIR`, không cần khai báo ở chỗ khác.

Thay các giá trị ví dụ trong tài liệu:

| Ví dụ | Thay bằng |
|---|---|
| `203.0.113.10` | IP của VPS |
| `markvault` / `markvault.example.com` / `3000` | tên app / domain / cổng của app đang thêm |
| `deploy` | user deploy (giữ nguyên cũng được) |

---

## Phần A — Setup server (làm 1 lần cho cả VPS)

### A1. Tạo SSH key trên máy local (Git Bash)
```bash
ls ~/.ssh/id_ed25519.pub || ssh-keygen -t ed25519 -C "vps-deploy"
```

### A2. Đăng nhập VPS bằng root, tạo user `deploy`
```bash
ssh root@203.0.113.10

apt update && apt upgrade -y
adduser deploy                 # đặt mật khẩu (dùng cho sudo)
usermod -aG sudo deploy
exit
```

Copy SSH key lên (chạy ở Git Bash local):
```bash
ssh-copy-id deploy@203.0.113.10
ssh deploy@203.0.113.10        # phải vào được mà không hỏi mật khẩu
```

*(Tuỳ chọn, nên làm)* tắt đăng nhập bằng mật khẩu và root — **chỉ làm sau khi đã vào được bằng key**:
```bash
sudo sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/; s/^#\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config
sudo systemctl restart ssh
```

Từ đây trở đi, mọi lệnh chạy trên VPS bằng user `deploy`.

### A3. Nginx + firewall
```bash
sudo apt install -y nginx ufw
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable

sudo rm -f /etc/nginx/sites-enabled/default    # bỏ trang mặc định của nginx
```
Không mở cổng 3000, 3001… ra ngoài: các app chỉ nghe ở `127.0.0.1`, Nginx chuyển tiếp vào.

### A3b. Cấu hình Nginx an toàn dùng chung cho mọi app

**1. TLS chỉ cho phép 1.2 / 1.3.** File `nginx.conf` mặc định của Ubuntu còn bật TLS 1.0/1.1 (đã lỗi thời). Phải sửa ở
đây vì với nhiều site cùng cổng 443, Nginx lấy `ssl_protocols` của server mặc định:
```bash
sudo sed -i 's/^\(\s*\)ssl_protocols .*/\1ssl_protocols TLSv1.2 TLSv1.3;/' /etc/nginx/nginx.conf
grep -n ssl_protocols /etc/nginx/nginx.conf      # phải thấy: ssl_protocols TLSv1.2 TLSv1.3;
```

**2. Thiết lập chung** (file trong `conf.d/` được nạp vào khối `http` tự động):
```bash
sudo tee /etc/nginx/conf.d/00-hardening.conf > /dev/null <<'EOF'
# Không lộ phiên bản nginx trong header / trang lỗi
server_tokens off;

# Chỉ gửi "Connection: upgrade" khi client thật sự xin WebSocket
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

# Giới hạn tốc độ cho các endpoint nhập mật khẩu: 10 lần/phút mỗi IP
limit_req_zone $binary_remote_addr zone=auth:10m rate=10r/m;
limit_req_status 429;

# Đóng kết nối chậm (chống slowloris cơ bản)
client_header_timeout 15s;
client_body_timeout   30s;
EOF
```

**3. Tham số TLS** (theo Mozilla "intermediate"), dùng lại cho mọi site HTTPS:
```bash
sudo tee /etc/nginx/snippets/ssl-params.conf > /dev/null <<'EOF'
ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305;
ssl_prefer_server_ciphers off;
ssl_session_timeout 1d;
ssl_session_cache shared:SSL:10m;
ssl_session_tickets off;
EOF
```

**4. Header gửi vào app.** Nginx là proxy duy nhất, nên **ghi đè** `X-Forwarded-*` bằng giá trị thật thay vì nối thêm
vào giá trị client gửi lên. App MarkVault lấy IP từ `X-Forwarded-For` để khoá đăng nhập sai (`src/lib/rate-limit.ts`).
Nếu dùng `$proxy_add_x_forwarded_for`, kẻ tấn công tự đặt header này là đổi được "IP" mỗi lần thử.
```bash
sudo tee /etc/nginx/snippets/proxy-app.conf > /dev/null <<'EOF'
proxy_http_version 1.1;
proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-For   $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-Host  $host;
proxy_set_header Upgrade           $http_upgrade;
proxy_set_header Connection        $connection_upgrade;
# Next.js gửi "X-Powered-By: Next.js": không cần cho người ngoài biết
proxy_hide_header X-Powered-By;
EOF
```

**5. Server mặc định chặn truy cập lạ.** Request vào bằng IP hoặc domain không khai báo sẽ bị đóng kết nối, thay vì rơi
vào app đầu tiên. Truy cập bằng IP cũng không lộ ra cert (và tên domain) của bạn.
```bash
sudo mkdir -p /var/www/letsencrypt              # webroot cho certbot (dùng ở B4)
nginx -v                                         # xem phiên bản
sudo nano /etc/nginx/sites-available/00-default
```
Nginx **≥ 1.19.4** (Ubuntu 24.04 trở lên):
```nginx
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    return 444;
}
server {
    listen 443 ssl default_server;
    listen [::]:443 ssl default_server;
    server_name _;
    ssl_reject_handshake on;
}
```
Nginx **1.18** (Ubuntu 22.04): chưa có `ssl_reject_handshake`, dùng cert tự ký có sẵn của Ubuntu
(`sudo apt install -y ssl-cert` nếu chưa có `/etc/ssl/certs/ssl-cert-snakeoil.pem`):
```nginx
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;
    return 444;
}
server {
    listen 443 ssl default_server;
    listen [::]:443 ssl default_server;
    server_name _;
    include snippets/snakeoil.conf;
    return 444;
}
```
```bash
sudo ln -sf /etc/nginx/sites-available/00-default /etc/nginx/sites-enabled/00-default
sudo nginx -t && sudo systemctl reload nginx
```

### A4. Certbot (Let's Encrypt)
```bash
sudo apt install -y certbot python3-certbot-nginx
```
Chứng chỉ được cấp riêng cho từng domain ở bước B4 và tự gia hạn (systemd timer của certbot).

### A5. Node.js 22 và PM2
Node trên VPS phải cùng major version với máy build (**22**).
```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v                         # v22.x

sudo npm install -g pm2
pm2 startup systemd             # in ra 1 lệnh `sudo env PATH=...` → copy và chạy lệnh đó
```

### A6. Xoay vòng log với pm2-logrotate (bắt buộc)
Mặc định PM2 ghi log vào `~/.pm2/logs/<app>-out.log` và `<app>-error.log` **không giới hạn dung lượng**,
nhiều app chạy lâu sẽ đầy ổ đĩa. `pm2-logrotate` áp dụng cho **tất cả app** trong PM2: cắt file log theo
kích thước / theo ngày và xoá bản cũ.

Chạy bằng user `deploy` (**không dùng `sudo`**: module được cài vào `~/.pm2` của user đang chạy PM2):
```bash
pm2 install pm2-logrotate

pm2 set pm2-logrotate:max_size 10M                  # cắt khi file log vượt 10 MB
pm2 set pm2-logrotate:retain 14                     # giữ 14 file cũ cho mỗi log
pm2 set pm2-logrotate:compress true                 # nén gzip file đã cắt
pm2 set pm2-logrotate:rotateInterval '0 0 * * *'    # và cắt mỗi ngày lúc 00:00 dù chưa đủ 10 MB
pm2 set pm2-logrotate:dateFormat YYYY-MM-DD_HH-mm-ss
pm2 set pm2-logrotate:workerInterval 30             # 30 giây kiểm tra kích thước 1 lần
pm2 set pm2-logrotate:rotateModule true             # xoay cả log của chính các module PM2

pm2 save
```
| Tham số | Mặc định | Giá trị dùng ở đây | Ý nghĩa |
|---|---|---|---|
| `max_size` | `10M` | `10M` | Kích thước tối đa 1 file log trước khi cắt |
| `retain` | `30` | `14` | Số file đã cắt được giữ lại (bản cũ hơn bị xoá) |
| `compress` | `false` | `true` | Nén `.gz` file đã cắt, tiết kiệm ổ đĩa |
| `rotateInterval` | `0 0 * * *` | `0 0 * * *` | Lịch cắt định kỳ (cú pháp cron) |
| `dateFormat` | `YYYY-MM-DD_HH-mm-ss` | giữ nguyên | Hậu tố ngày giờ trong tên file đã cắt |
| `workerInterval` | `30` | `30` | Chu kỳ (giây) kiểm tra kích thước |
| `rotateModule` | `true` | `true` | Xoay cả log của module |

Nhiều tham số trùng giá trị mặc định nhưng vẫn nên `set` rõ ràng để sau này nhìn cấu hình là biết.
Ước tính: mỗi app 2 file log × (1 file đang ghi + 14 file nén) — vài chục MB mỗi app.

Kiểm tra:
```bash
pm2 ls                            # có module pm2-logrotate, trạng thái online
pm2 conf pm2-logrotate            # xem cấu hình hiện tại
ls -lh ~/.pm2/logs/               # sau vài ngày sẽ thấy file dạng markvault-out__2026-10-06_00-00-00.log.gz
```
Cấu hình được lưu trong `~/.pm2/module_conf.json`, không mất khi deploy lại hay reboot.

### A7. Thư mục chung và sổ cổng
```bash
sudo mkdir -p /var/www
sudo chown "$USER":"$USER" /var/www          # $USER = user đang SSH vào (user sẽ chạy PM2 và deploy)
ls -ld /var/www                              # cột chủ sở hữu phải là user của bạn, không phải root
[ -f /var/www/PORTS.md ] || printf '# Cổng của các app trên VPS này\n\n| App | Cổng | Domain |\n|---|---|---|\n' > /var/www/PORTS.md
```
Nếu bạn dùng user khác `deploy` (vd `myuser`), dùng đúng user đó cho mọi bước và đặt `VPS_USER=myuser`
trong `scripts/deploy/deploy.env`. PM2, `pm2 startup`, `pm2-logrotate` cũng phải chạy bằng chính user này.
Mỗi khi thêm app, ghi 1 dòng vào `/var/www/PORTS.md` để không bao giờ cấp trùng cổng.
Xem nhanh cổng nào đang bị dùng: `sudo ss -ltnp | grep 127.0.0.1`.

### A8. Swap — tránh OOM (nên làm, nhất là VPS ≤ 4 GB RAM)
Mỗi app Next.js dùng khoảng 100–200 MB RAM, cộng Nginx, PM2… Khi hết RAM mà không có swap, Linux **OOM killer**
sẽ giết process (thường là app Node) → site sập. Swap là vùng “RAM dự phòng” trên ổ đĩa: chậm hơn RAM nhưng giúp
vượt qua các đợt tăng đột biến thay vì bị kill.

Làm trực tiếp trên VPS (SSH bằng user `deploy`). Chọn kích thước theo bảng:

| RAM VPS | Swap gợi ý |
|---|---|
| 1 GB | 2G |
| 2 GB | 2G–4G |
| 4 GB | 2G–4G |
| ≥ 8 GB | 2G–4G (chủ yếu để phòng hờ) |

**1. Kiểm tra hiện trạng**
```bash
free -h                        # dòng "Swap:" toàn 0 → chưa có swap
swapon --show                  # không in gì → chưa có swap
df -h /                        # ổ / phải còn trống > kích thước swap + 1 GB
findmnt -no FSTYPE /           # ext4 / xfs thì OK; nếu là btrfs thì KHÔNG dùng cách swapfile này
```

**2. Tạo swap file** (ví dụ 2G — thay số theo bảng trên)
```bash
sudo fallocate -l 2G /swapfile
# Nếu fallocate báo lỗi, dùng thay bằng: sudo dd if=/dev/zero of=/swapfile bs=1M count=2048 status=progress
sudo chmod 600 /swapfile       # chỉ root đọc được (bắt buộc, mkswap sẽ cảnh báo nếu thiếu)
sudo mkswap /swapfile
sudo swapon /swapfile
swapon --show                  # phải thấy /swapfile
```

**3. Giữ swap sau khi reboot**
```bash
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

**4. Tinh chỉnh kernel**
```bash
sudo tee /etc/sysctl.d/99-swap.conf > /dev/null <<'CONF'
# Ưu tiên RAM, chỉ dùng swap khi thật sự thiếu (mặc định Ubuntu = 60)
vm.swappiness=10
# Giữ cache thư mục/file lâu hơn (mặc định = 100)
vm.vfs_cache_pressure=50
CONF
sudo sysctl -p /etc/sysctl.d/99-swap.conf
```

| Tham số | Giá trị | Ý nghĩa |
|---|---|---|
| `vm.swappiness` | `10` | 0–100. Thấp = giữ app trong RAM, chỉ đẩy ra swap khi gần hết RAM. Cao = swap sớm, app chậm hơn |
| `vm.vfs_cache_pressure` | `50` | Thấp hơn 100 = kernel giữ cache metadata file lâu hơn, đỡ đọc đĩa |

**5. Kiểm tra lại** (nên `sudo reboot` một lần rồi chạy lại để chắc chắn swap tự bật)
```bash
free -h
swapon --show
cat /proc/sys/vm/swappiness /proc/sys/vm/vfs_cache_pressure    # 10 và 50
```

**Đổi kích thước swap** (vd lên 4G):
```bash
sudo swapoff /swapfile         # có thể mất một lúc nếu đang có nhiều dữ liệu trong swap
sudo fallocate -l 4G /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
free -h
```
(Dòng trong `/etc/fstab` giữ nguyên, không cần sửa.)

**Gỡ swap:**
```bash
sudo swapoff /swapfile
sudo rm /swapfile
sudo sed -i '\|^/swapfile |d' /etc/fstab
sudo rm /etc/sysctl.d/99-swap.conf     # rồi reboot để về thông số mặc định
```

Swap chỉ là lưới an toàn. Nếu `free -h` thấy swap **thường xuyên** bị dùng nhiều (vài trăm MB trở lên), VPS đang thiếu
RAM thật: giảm số app, giảm `max_memory_restart`, hoặc nâng gói VPS. Kiểm tra app nào từng bị OOM kill:
```bash
sudo dmesg -T | grep -i -E 'killed process|out of memory'
```

Server đã sẵn sàng. Từ giờ mỗi app mới chỉ cần làm Phần B.

---

## Phần B — Thêm 1 app mới (lặp lại cho mỗi app)

Ví dụ dưới đây là MarkVault: app `markvault`, cổng `3000`, domain `markvault.example.com`.
App tiếp theo dùng cổng `3001`, `3002`…

### B1. Chọn tên + cổng, ghi vào sổ
```bash
echo '| markvault | 3000 | markvault.example.com |' >> /var/www/PORTS.md
cat /var/www/PORTS.md
```

### B2. Trỏ domain về VPS
Ở trang quản lý DNS, tạo bản ghi **A**: `markvault.example.com` → `203.0.113.10`.
Kiểm tra từ máy local: `nslookup markvault.example.com` ra đúng IP thì mới làm B4.

### B3. Thư mục app và `shared/.env`
Chạy bằng **user deploy, không dùng `sudo`**: app (PM2) và `deploy.sh` chạy bằng user này nên phải là chủ của
thư mục app và file `.env`.
```bash
mkdir -p /var/www/markvault/{releases,shared/data}
nano /var/www/markvault/shared/.env          # KHÔNG dùng `sudo nano`
chmod 600 /var/www/markvault/shared/.env
ls -la /var/www/markvault/shared             # .env và data/ phải thuộc user deploy, không phải root
```
> Lỡ tạo bằng `sudo` (file thuộc `root`): sửa bằng `sudo chown -R "$USER":"$USER" /var/www/markvault`.

Siết quyền thư mục dữ liệu (chứa token đăng nhập và hash mật khẩu), để user / app khác trên VPS không đọc được.
`deploy.sh` tự làm việc này cho thư mục, và app tạo file mới với quyền `600`; lệnh dưới dành cho dữ liệu đã có từ trước:
```bash
chmod 700 /var/www/markvault/shared /var/www/markvault/shared/data
find /var/www/markvault/shared/data -type f -exec chmod 600 {} +
find /var/www/markvault/shared/data -mindepth 1 -type d -exec chmod 700 {} +
```
Nội dung `shared/.env` của MarkVault (`openssl rand -base64 24` để sinh mật khẩu):
```ini
# Cổng riêng của app này — phải khớp /var/www/PORTS.md và nginx site
PORT=3000

SITE_URL=https://markvault.example.com
ADMIN_PASSWORD=dan-mat-khau-vua-tao-vao-day
DATA_DIR=/var/www/markvault/shared/data
MAX_UPLOAD_MB=10
```
`PORT` là bắt buộc với mọi app: `deploy.sh` đọc nó để kiểm tra app đã lên chưa.
`NODE_ENV=production` và `HOSTNAME=127.0.0.1` đã nằm trong `scripts/deploy/ecosystem.config.cjs`.

### B4. Lấy chứng chỉ HTTPS
Bước này dùng **webroot**: certbot chỉ đặt file xác minh vào `/var/www/letsencrypt`, **không sửa** file nginx của bạn.
Lúc gia hạn cũng không đụng tới cấu hình, nên không bị lỗi khi port 80 đã redirect hết sang HTTPS.

Tạo trước site chỉ có HTTP để Let's Encrypt xác minh domain:
```bash
sudo tee /etc/nginx/sites-available/markvault > /dev/null <<'EOF'
server {
    listen 80;
    listen [::]:80;
    server_name markvault.example.com;
    location /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
    location / { return 404; }
}
EOF
sudo ln -sf /etc/nginx/sites-available/markvault /etc/nginx/sites-enabled/markvault
sudo nginx -t && sudo systemctl reload nginx

sudo certbot certonly --webroot -w /var/www/letsencrypt -d markvault.example.com \
  --deploy-hook "systemctl reload nginx"
```
`--deploy-hook` reload nginx mỗi lần gia hạn thành công, để nginx dùng cert mới.

> Nếu trước đó đã chạy `certbot --nginx` cho domain này: chạy lại lệnh `certonly --webroot` ở trên và chọn
> **"Renew & replace the certificate"**, để lần gia hạn sau dùng webroot.

### B5. Nginx site hoàn chỉnh (HTTPS)
Ghi đè file site bằng cấu hình cuối. Thay domain và **cổng của app** (`PORT` trong `shared/.env`):
```bash
sudo nano /etc/nginx/sites-available/markvault
```
```nginx
# HTTP: chỉ phục vụ xác minh Let's Encrypt, còn lại chuyển hết sang HTTPS
server {
    listen 80;
    listen [::]:80;
    server_name markvault.example.com;

    location /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
    location / { return 301 https://$host$request_uri; }
}

server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name markvault.example.com;

    ssl_certificate     /etc/letsencrypt/live/markvault.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/markvault.example.com/privkey.pem;
    include snippets/ssl-params.conf;

    # Lớn hơn MAX_UPLOAD_MB một chút
    client_max_body_size 12m;

    # Endpoint nhập mật khẩu: thêm giới hạn tốc độ ở tầng nginx (zone "auth" khai báo ở A3b)
    location ~ ^/api/(auth/login|folders/[^/]+/unlock)$ {
        limit_req zone=auth burst=5 nodelay;
        proxy_pass http://127.0.0.1:3000;   # PORT của app này
        include snippets/proxy-app.conf;
    }

    location / {
        proxy_pass http://127.0.0.1:3000;   # PORT của app này
        include snippets/proxy-app.conf;
    }
}
```
```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot renew --dry-run                     # kiểm tra tự gia hạn
```

Các header bảo mật (`Strict-Transport-Security`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`,
`Permissions-Policy`, `frame-ancestors`) **MarkVault đã tự gửi** (`next.config.ts`), nên không thêm lại ở nginx: header
bị gửi trùng 2 lần sẽ gây lỗi khó đoán. App khác không tự gửi thì thêm vào khối `server { listen 443 ... }` của app đó:
```nginx
add_header Strict-Transport-Security "max-age=31536000" always;
add_header X-Content-Type-Options "nosniff" always;
add_header X-Frame-Options "DENY" always;
add_header Referrer-Policy "strict-origin-when-cross-origin" always;
```

### B6. Kiểm tra bảo mật
Chạy ở Git Bash local:
```bash
curl -sI http://markvault.example.com  | head -3     # 301 → https://...
curl -sI https://markvault.example.com | grep -i -E '^(server|x-powered-by|strict-transport)'
#   server: nginx                (không có số phiên bản; không có dòng x-powered-by)
#   strict-transport-security: max-age=31536000; includeSubDomains
curl -sk https://203.0.113.10 -o /dev/null -w '%{http_code}\n'   # 000 = bị chặn (đúng)
curl -sI --tlsv1.1 --tls-max 1.1 https://markvault.example.com    # phải lỗi: TLS 1.1 bị từ chối
```
Chấm điểm TLS online: <https://www.ssllabs.com/ssltest/>, mục tiêu **A** hoặc **A+**.

Trên VPS, xem cấu hình nginx đang thực sự chạy: `sudo nginx -T | less`.

> **MarkVault bắt buộc HTTPS:** ở production app đặt cookie `secure` (`src/lib/auth.ts`). Trình duyệt bỏ cookie
> này nếu vào bằng `http://`, nên **không đăng nhập admin được** khi chưa có HTTPS.

Trước lần deploy đầu, mở domain sẽ báo **502** — bình thường vì app chưa chạy.

---

## Phần C — Deploy từ máy local (Git Bash)

### C1. Cấu hình 1 lần cho mỗi repo
```bash
cd /c/path/to/MarkVault          # thư mục repo trên máy bạn
cp scripts/deploy/deploy.env.example scripts/deploy/deploy.env
nano scripts/deploy/deploy.env      # hoặc mở bằng VS Code
```
Điền `VPS_HOST`, `VPS_USER`, `VPS_PORT`, `APP_DIR=/var/www/markvault`, `HEALTH_URL`. File này nằm trong `.gitignore`.

### C2. Deploy
```bash
./scripts/deploy/deploy.sh                # build + upload + chạy
./scripts/deploy/deploy.sh --check        # chạy lint/typecheck/test trước khi build
./scripts/deploy/deploy.sh --skip-build   # upload lại gói đã build sẵn
```
Script làm lần lượt:
1. `build.sh`: `npm run build` → gom `.next/standalone`, `.next/static`, `public/`, `ecosystem.config.cjs` vào `deploy-pkg/` → nén `deploy-pkg.tar.gz` (bỏ mọi `.env*` và `.data` local).
2. `scp` gói lên `<APP_DIR>/.incoming-<timestamp>.tar.gz` trên VPS (thư mục của user deploy, không dùng `/tmp` vì user khác trên VPS cũng ghi được vào đó). File này bị xoá sau khi giải nén, kể cả khi deploy lỗi.
3. Đọc `PORT` trong `shared/.env`, giải nén vào `releases/<timestamp>`, trỏ `current` sang bản mới, `pm2 delete <app>` + `pm2 start` + `pm2 save` (app đó downtime vài giây, **các app khác không bị ảnh hưởng**).
4. Chờ app trả lời ở `127.0.0.1:<PORT>`; nếu không lên thì in 40 dòng log cuối và báo lỗi.
5. Giữ lại `KEEP_RELEASES` bản gần nhất của app đó, xoá bản cũ hơn.

Chỉ build, không deploy: `./scripts/deploy/build.sh`.

### C3. Rollback về bản trước
```bash
./scripts/deploy/rollback.sh
```
Dữ liệu (`shared/data`) không bị ảnh hưởng khi deploy hay rollback.

### C4. Dùng bộ script này cho source khác
- **Source Next.js khác:** bật `output: "standalone"` trong `next.config`, copy cả thư mục `scripts/deploy/` sang repo đó,
  thêm vào `.gitignore` 3 dòng `deploy-pkg/`, `deploy-pkg.tar.gz`, `scripts/deploy/deploy.env`, rồi làm Phần B cho app mới
  và C1 với `APP_DIR=/var/www/<app-moi>`. Không cần sửa script.
- **Source Node khác (Express, NestJS…):** giữ `deploy.sh`, `rollback.sh`, `lib.sh`, `ecosystem.config.cjs`; chỉ viết lại
  `build.sh` sao cho tạo ra `deploy-pkg.tar.gz` chứa file khởi động và `ecosystem.config.cjs`, rồi sửa `script:` trong
  `ecosystem.config.cjs` (vd `dist/main.js`). App phải đọc cổng từ biến `PORT`.
- `instances: 1` là bắt buộc riêng với MarkVault (lưu dữ liệu bằng file JSON). App khác dùng database thì có thể bật cluster.

---

## Phần D — Vận hành

### Xem trạng thái / log
```bash
ssh deploy@203.0.113.10 pm2 ls                                        # tất cả app
ssh deploy@203.0.113.10 pm2 logs markvault --lines 100 --nostream     # log 1 app
ssh -t deploy@203.0.113.10 pm2 monit                                  # CPU/RAM từng app
```

### Đổi mật khẩu admin / biến môi trường của 1 app
```bash
ssh deploy@203.0.113.10
nano /var/www/markvault/shared/.env
pm2 restart markvault          # Node đọc lại file qua --env-file
```
Nếu đổi `PORT`: sửa cả `proxy_pass` trong nginx site, `/var/www/PORTS.md`, rồi `sudo systemctl reload nginx`.

### Gỡ 1 app
```bash
pm2 delete markvault && pm2 save
sudo rm /etc/nginx/sites-enabled/markvault /etc/nginx/sites-available/markvault
sudo systemctl reload nginx
sudo certbot delete --cert-name markvault.example.com
rm -rf /var/www/markvault      # backup shared/ trước nếu cần
```
Xoá dòng tương ứng trong `/var/www/PORTS.md`.

### Backup dữ liệu MarkVault (chạy ở Git Bash local)
```bash
ssh deploy@203.0.113.10 "tar -czf - -C /var/www/markvault/shared data" > "markvault-data-$(date +%Y%m%d).tar.gz"
```
Khôi phục: copy file lên VPS rồi `tar -xzf ... -C /var/www/markvault/shared` và `pm2 restart markvault`.

### Lưu ý
- **MarkVault chỉ chạy 1 process** (`instances: 1`, fork mode): dữ liệu lưu bằng file JSON, nhiều process sẽ ghi đè lẫn nhau.
- Mọi app dùng chung Node 22 cài ở A5. Nếu có app cần Node version khác: cài thêm bằng `nvm` và đặt
  `interpreter: "/home/deploy/.nvm/versions/node/vXX/bin/node"` trong `ecosystem.config.cjs` của app đó.
- Build trên Windows chạy được trên Linux vì MarkVault không dùng `next/image` (binary `sharp` trong gói là bản Windows
  nhưng không bao giờ được load). App nào dùng `next/image` thì đặt `images: { unoptimized: true }` hoặc build trên Linux.

### Xử lý sự cố

| Triệu chứng | Nguyên nhân / cách xử lý |
|---|---|
| Site báo **502 Bad Gateway** | App chưa chạy hoặc crash: `pm2 logs <app>`. Hoặc `proxy_pass` trong nginx khác `PORT` trong `shared/.env`. Với MarkVault hay gặp: thiếu/sai `ADMIN_PASSWORD` (< 8 ký tự). |
| `EADDRINUSE` trong log | Trùng cổng với app khác. Kiểm tra `/var/www/PORTS.md` và `sudo ss -ltnp`. |
| `add PORT=<free port> to .../shared/.env` | Thiếu dòng `PORT=` (B3). |
| `deploy.sh` báo `grep: /var/www/<app>/shared/.env: Permission denied` | File `.env` (hoặc cả thư mục app) được tạo bằng `sudo` nên thuộc `root`, mà quyền `600` chỉ cho chủ file đọc. User deploy (và PM2) không đọc được. Sửa trên VPS: `sudo chown -R deploy:deploy /var/www/<app>` (thay `deploy` bằng user của bạn), `chmod 600 /var/www/<app>/shared/.env`, rồi `./scripts/deploy/deploy.sh --skip-build`. Xoá file tạm còn sót (nếu có): `rm -f /var/www/<app>/.incoming-*.tar.gz`. |
| `shared/.env missing` | Chưa làm B3 cho app này, hoặc `APP_DIR` trong `deploy.env` sai. |
| Đăng nhập admin MarkVault xong vẫn bị đẩy về trang login | Đang vào bằng `http://` hoặc IP. Phải dùng `https://domain`. |
| Đăng nhập báo **429** ngay cả khi gõ đúng | Vượt giới hạn nginx (10 lần/phút/IP, zone `auth`). Đợi 1 phút. Có thể tăng `rate` hoặc `burst` ở A3b/B5. |
| Vào bằng IP thì trình duyệt báo lỗi kết nối / `ERR_SSL_UNRECOGNIZED_NAME_ALERT` | Đúng thiết kế: server mặc định (A3b bước 5) chặn mọi request không đúng domain. |
| `nginx -t` báo `unknown directive "ssl_reject_handshake"` | Nginx 1.18 (Ubuntu 22.04): dùng biến thể snakeoil ở A3b bước 5. |
| `nginx -t` báo `cannot load certificate .../live/<domain>/...` | Chưa lấy cert (B4) hoặc gõ sai domain trong đường dẫn. |
| Upload file lớn báo **413** | Tăng `client_max_body_size` trong nginx site (và `MAX_UPLOAD_MB` nếu cần). |
| `deploy.sh` báo `$'\r': command not found` | File `.sh` bị đổi sang CRLF. Repo có `.gitattributes` ép LF; sửa nhanh: `sed -i 's/\r$//' scripts/deploy/*.sh`. |
| Ổ đĩa đầy, `~/.pm2/logs` rất lớn | Chưa cài/cấu hình `pm2-logrotate` (A6). Dọn nhanh: `pm2 flush`. |
| Sau khi reboot VPS app không tự chạy | Chưa chạy lệnh mà `pm2 startup` in ra, hoặc chưa `pm2 save`. |
| App bị restart liên tục, `pm2 ls` thấy `↺` tăng | Thiếu RAM / vượt `max_memory_restart`. Xem `pm2 monit`, thêm swap (A8). |
| App tự tắt, log không có lỗi, `dmesg` có `Killed process ... node` | Bị OOM killer giết. Bật swap (A8). |
