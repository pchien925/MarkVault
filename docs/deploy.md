# Deploy MarkVault lên VPS (systemd + Nginx + HTTPS)

Build trên máy Windows bằng **Git Bash**, upload gói đã build lên VPS, **systemd** chạy app bằng user `deploy`,
**Nginx** đứng trước làm HTTPS. VPS không cần source code, không chạy `npm install`. App chạy cạnh LaTeX Studio trên cùng VPS.

```
Máy local (Git Bash)                        VPS (Ubuntu)
─────────────────────                       ──────────────────────────────────────────────
scripts/deploy/deploy.sh                    /var/www/markvault/
  ├─ build.sh → deploy-pkg.tar.gz ──scp──►    releases/<timestamp>/    mỗi lần deploy 1 bản
  └─ ssh: giải nén, đổi symlink, restart       current -> releases/<timestamp>
                                               shared/.env              PORT + bí mật (tạo tay)
                                               shared/data/             dữ liệu, giữ qua mọi lần deploy
                                            /etc/systemd/system/markvault.service
                                            /etc/sudoers.d/app-markvault
                                            /etc/nginx/sites-available/markvault
                                            log: journalctl -u markvault

Internet ──443──► Nginx ─┬─ markvault.pchiendev.id.vn ──► 127.0.0.1:3001  (markvault.service)
                         └─ latex.pchiendev.id.vn     ──► 127.0.0.1:3002  (latex-studio.service)
```

| | Giá trị |
|---|---|
| Thư mục / service | `/var/www/markvault`, `markvault.service` (tên service = tên thư mục, script tự suy ra) |
| Cổng / domain | `3001` / `markvault.pchiendev.id.vn` (sổ cổng: `/var/www/PORTS.md`) |
| User | `deploy`: chạy app và nhận deploy, không mật khẩu, không sudo. `<admin>`: admin có sudo, chỉ dùng để setup |
| Node | 26 của hệ thống (`/usr/bin/node`, NodeSource), dùng chung với LaTeX Studio |
| VPS | Ubuntu, 1 GB RAM + 2 GB swap |

## Scripts

| Script | Chạy ở | Khi nào |
|---|---|---|
| `scripts/deploy/deploy.env.example` → `deploy.env` | máy local | cấu hình 1 lần (gitignore) |
| `scripts/deploy/setup-server.sh` | máy local | setup 1 lần, và mỗi khi sửa `markvault.service` |
| `scripts/ops/setup-app-service.sh` | VPS (sudo) | `setup-server.sh` tự upload và chạy, không gọi tay |
| `scripts/deploy/markvault.service` | | unit systemd mẫu (nguồn duy nhất, không nằm trong gói deploy) |
| `scripts/deploy/deploy.sh` | máy local | mỗi lần có thay đổi |
| `scripts/deploy/build.sh` | máy local | `deploy.sh` gọi; chạy riêng khi chỉ muốn build |
| `scripts/deploy/rollback.sh` | máy local | quay về bản trước |
| `scripts/deploy/lib.sh` | | hàm chung, các script trên `source` |

`setup-server.sh` và `scripts/ops/setup-app-service.sh` giống hệt bản trong repo LaTeX Studio: sửa ở một repo thì chép sang repo kia.

---

## Phần 1 — Cần gì trên VPS (làm 1 lần cho cả máy, MarkVault và LaTeX Studio dùng chung)

VPS hiện tại đã có đủ phần này. Chỉ làm lại khi dựng máy mới. Chạy bằng `<admin>` (có sudo).

**1. SSH key, Nginx, firewall, certbot**
```bash
# Máy local: có key và vào được VPS bằng key
ls ~/.ssh/id_ed25519.pub || ssh-keygen -t ed25519 -C "vps-deploy"
ssh-copy-id <admin>@<VPS_HOST>
```
```bash
# VPS
sudo apt update && sudo apt install -y nginx ufw certbot
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
sudo rm -f /etc/nginx/sites-enabled/default
sudo mkdir -p /var/www/letsencrypt                      # webroot cho certbot
```
Không mở cổng 3001, 3002… ra ngoài: app chỉ nghe `127.0.0.1`.

**2. Node 26**
```bash
curl -fsSL https://deb.nodesource.com/setup_26.x | sudo -E bash -
sudo apt install -y nodejs
/usr/bin/node --version                                 # v26.x
```

**3. Nginx dùng chung** (TLS 1.2/1.3, ẩn phiên bản, rate limit, header proxy, chặn truy cập bằng IP)
```bash
sudo sed -i 's/^\(\s*\)ssl_protocols .*/\1ssl_protocols TLSv1.2 TLSv1.3;/' /etc/nginx/nginx.conf

sudo tee /etc/nginx/conf.d/00-hardening.conf > /dev/null <<'EOF'
server_tokens off;
map $http_upgrade $connection_upgrade { default upgrade; '' close; }
limit_req_zone $binary_remote_addr zone=auth:10m rate=10r/m;
limit_req_status 429;
client_header_timeout 15s;
client_body_timeout   30s;
EOF

sudo tee /etc/nginx/snippets/ssl-params.conf > /dev/null <<'EOF'
ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305;
ssl_prefer_server_ciphers off;
ssl_session_timeout 1d;
ssl_session_cache shared:SSL:10m;
ssl_session_tickets off;
EOF

# Ghi đè X-Forwarded-* bằng giá trị thật: MarkVault lấy IP client (khoá đăng nhập sai) từ X-Forwarded-For,
# nên header này phải do nginx ghi, không để client tự đặt
sudo tee /etc/nginx/snippets/proxy-app.conf > /dev/null <<'EOF'
proxy_http_version 1.1;
proxy_set_header Host              $host;
proxy_set_header X-Real-IP         $remote_addr;
proxy_set_header X-Forwarded-For   $remote_addr;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header X-Forwarded-Host  $host;
proxy_set_header Upgrade           $http_upgrade;
proxy_set_header Connection        $connection_upgrade;
proxy_hide_header X-Powered-By;
EOF

# Request bằng IP / domain lạ bị đóng (nginx >= 1.19.4; nginx 1.18 dùng `include snippets/snakeoil.conf; return 444;`)
sudo tee /etc/nginx/sites-available/00-default > /dev/null <<'EOF'
server { listen 80 default_server; listen [::]:80 default_server; server_name _; return 444; }
server { listen 443 ssl default_server; listen [::]:443 ssl default_server; server_name _; ssl_reject_handshake on; }
EOF
sudo ln -sf /etc/nginx/sites-available/00-default /etc/nginx/sites-enabled/00-default
sudo nginx -t && sudo systemctl reload nginx
```

**4. Swap 2 GB** (VPS 1 GB RAM: thiếu swap thì OOM killer giết app)
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```
`vm.swappiness`, giới hạn journald, user `deploy` do `setup-server.sh` (Phần 2, bước 4) làm.

**5. `/var/www` và sổ cổng**
```bash
sudo mkdir -p /var/www
[ -f /var/www/PORTS.md ] || printf '| App | Cổng | Domain |\n|---|---|---|\n' | sudo tee /var/www/PORTS.md
```

---

## Phần 2 — Setup MarkVault lần đầu

Đã làm xong trên VPS hiện tại; giữ lại để dựng máy mới. Lệnh "VPS" chạy bằng `<admin>`; lệnh "máy local" chạy trong
Git Bash ở thư mục repo.

### 1. DNS
Bản ghi **A** `markvault.pchiendev.id.vn` → IP VPS. Kiểm tra: `nslookup markvault.pchiendev.id.vn`.

### 2. `shared/.env` và sổ cổng
```bash
# VPS
sudo mkdir -p /var/www/markvault/{releases,shared/data}
sudo nano /var/www/markvault/shared/.env
echo '| markvault | 3001 | markvault.pchiendev.id.vn |' | sudo tee -a /var/www/PORTS.md
```
```ini
PORT=3001
SITE_URL=https://markvault.pchiendev.id.vn
# openssl rand -base64 24
ADMIN_PASSWORD=<mật khẩu>
DATA_DIR=/var/www/markvault/shared/data
MAX_UPLOAD_MB=10
```
`PORT` bắt buộc (`deploy.sh` dùng để kiểm tra app đã lên). `NODE_ENV`, `HOSTNAME=127.0.0.1` nằm trong file service.
Quyền file (`deploy:deploy`, `600`) do bước 4 sửa lại.

### 3. `deploy.env` trên máy local
```bash
cp scripts/deploy/deploy.env.example scripts/deploy/deploy.env
```
```ini
VPS_HOST=<IP VPS>
VPS_USER=deploy            # user nhận deploy (không phải <admin>)
VPS_PORT=22
ADMIN_USER=<admin>       # chỉ setup-server.sh dùng
APP_DIR=/var/www/markvault
HEALTH_URL=https://markvault.pchiendev.id.vn/
KEEP_RELEASES=5
```

### 4. Service systemd + user `deploy` + sudoers
```bash
# Máy local (hỏi mật khẩu sudo của <admin> 1 lần)
./scripts/deploy/setup-server.sh
```
Script upload `scripts/ops/setup-app-service.sh` + `scripts/deploy/markvault.service` và chạy với sudo. Nó:
- tạo user `deploy` (không mật khẩu, không sudo), chép SSH key của `<admin>`, cho vào nhóm `systemd-journal` (đọc log);
- cài `/etc/systemd/system/markvault.service`, `enable` khi khởi động;
- tạo `/etc/sudoers.d/app-markvault`: `deploy` chỉ được `systemctl restart|stop|start markvault`;
- giới hạn journald 500 MB / 14 ngày, `vm.swappiness=30`;
- `chown -R deploy:deploy /var/www/markvault`, `chmod 600 shared/.env`;
- dừng nếu cổng 3001 đang bị tiến trình khác chiếm; đã có release thì (re)start app và chờ nó trả lời.

Chạy lại bao nhiêu lần cũng được. `sshd_config` có `AllowUsers` thì phải thêm `deploy` (script cảnh báo).

### 5. HTTPS + Nginx site
```bash
# VPS: site HTTP tạm để Let's Encrypt xác minh (webroot: certbot không sửa file nginx)
sudo tee /etc/nginx/sites-available/markvault > /dev/null <<'EOF'
server {
    listen 80; listen [::]:80;
    server_name markvault.pchiendev.id.vn;
    location /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
    location / { return 404; }
}
EOF
sudo ln -sf /etc/nginx/sites-available/markvault /etc/nginx/sites-enabled/markvault
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/letsencrypt -d markvault.pchiendev.id.vn --deploy-hook "systemctl reload nginx"
```
Rồi ghi đè site bằng bản cuối (`sudo nano /etc/nginx/sites-available/markvault`):
```nginx
server {
    listen 80; listen [::]:80;
    server_name markvault.pchiendev.id.vn;
    location /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
    location / { return 301 https://$host$request_uri; }
}

server {
    listen 443 ssl http2; listen [::]:443 ssl http2;
    server_name markvault.pchiendev.id.vn;

    ssl_certificate     /etc/letsencrypt/live/markvault.pchiendev.id.vn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/markvault.pchiendev.id.vn/privkey.pem;
    include snippets/ssl-params.conf;

    # Lớn hơn MAX_UPLOAD_MB một chút
    client_max_body_size 12m;

    # Endpoint nhập mật khẩu (admin, mở khoá thư mục): thêm rate limit ở nginx
    location ~ ^/api/(auth/login|folders/[^/]+/unlock)$ {
        limit_req zone=auth burst=5 nodelay;
        proxy_pass http://127.0.0.1:3001;
        include snippets/proxy-app.conf;
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        include snippets/proxy-app.conf;
    }
}
```
```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot renew --dry-run
```
Header bảo mật (HSTS, X-Frame-Options…) app tự gửi (`next.config.ts`): **không** thêm lại ở nginx.
Trước lần deploy đầu, domain báo 502 là bình thường.

### 6. Deploy lần đầu và kiểm tra
```bash
# Máy local
ssh deploy@<VPS_HOST> whoami        # deploy
./scripts/deploy/deploy.sh --check
```
```bash
# VPS
systemctl status markvault --no-pager      # active (running)
journalctl -u markvault -n 30 --no-pager
```
Mở `https://markvault.pchiendev.id.vn/admin` → đăng nhập → upload một file `.md` → đọc ở trang chủ.
`sudo reboot` một lần, kiểm tra app tự chạy lại.

Kiểm tra bảo mật từ máy local:
```bash
curl -sI http://markvault.pchiendev.id.vn | head -1                          # 301
curl -sI https://markvault.pchiendev.id.vn | grep -i -E '^(server|x-powered-by)'   # server: nginx, không có x-powered-by
curl -sk https://<VPS_IP> -o /dev/null -w '%{http_code}\n'                   # 000 = bị chặn (đúng)
```

---

## Phần 3 — Deploy khi có thay đổi

```bash
./scripts/deploy/deploy.sh                # build + upload + restart
./scripts/deploy/deploy.sh --check        # chạy npm run check trước khi build (nên dùng)
./scripts/deploy/deploy.sh --skip-build   # upload lại deploy-pkg.tar.gz đã build
./scripts/deploy/build.sh                 # chỉ build, không deploy
```
`deploy.sh` làm lần lượt:
1. `build.sh`: `next build` → gom `.next/standalone`, `.next/static`, `public/` vào `deploy-pkg/` → nén `deploy-pkg.tar.gz`
   (bỏ `.env*`, `.data/` local).
2. `scp` gói lên `/var/www/markvault/.incoming-<timestamp>.tar.gz` (xoá sau khi giải nén, kể cả khi lỗi).
3. Kiểm tra `shared/.env` có `PORT` và service đã cài, giải nén vào `releases/<timestamp>`, trỏ `current` sang bản mới,
   `sudo -n systemctl restart markvault` (app tắt vài giây, LaTeX Studio không bị ảnh hưởng).
4. Chờ app trả lời ở `127.0.0.1:3001`; không lên thì in 40 dòng log cuối và báo lỗi. Rồi gọi `HEALTH_URL`.
5. Giữ `KEEP_RELEASES` bản gần nhất, xoá bản cũ hơn.

Dữ liệu (`shared/data`) không bị đụng tới khi deploy hay rollback.

**Rollback** về bản trước: `./scripts/deploy/rollback.sh`.

**Thay đổi không cần build lại:**

| Đổi gì | Làm thế nào |
|---|---|
| Biến trong `.env` (mật khẩu admin…) | VPS: `sudo -u deploy nano /var/www/markvault/shared/.env`, rồi `sudo systemctl restart markvault`. Không dùng `sudo nano` (file thành của root, app không đọc được) |
| `markvault.service` (RAM, Node…) | Sửa trong repo, chạy lại `./scripts/deploy/setup-server.sh` (cài lại unit, `daemon-reload`, restart) |
| `PORT` | Sửa `.env`, `proxy_pass` trong nginx site, `/var/www/PORTS.md`; `sudo systemctl reload nginx` và restart app |

Build trên Windows chạy được trên Linux vì app không dùng `next/image` (binary `sharp` trong gói là bản Windows nhưng không được load).

---

## Vận hành

```bash
# Máy local
ssh deploy@<VPS_HOST> systemctl status markvault --no-pager        # trạng thái, RAM, PID
ssh deploy@<VPS_HOST> journalctl -u markvault -n 100 --no-pager   # 100 dòng log cuối
ssh -t deploy@<VPS_HOST> journalctl -u markvault -f               # theo dõi log
ssh -t deploy@<VPS_HOST> systemd-cgtop -m                         # RAM/CPU từng service
```

**Giới hạn RAM** (trong `markvault.service`, cho VPS 1 GB + 2 GB swap dùng chung với LaTeX Studio): heap Node
`--max-old-space-size=192`, `MemoryHigh=250M` (vượt thì phần dư bị đẩy ra swap trước, chừa RAM cho LaTeX Studio compile),
`MemoryMax=400M` (trần cứng). Chỉ chạy **1 tiến trình**: dữ liệu là file JSON giữ trong RAM, hai tiến trình sẽ ghi đè nhau.

**Backup** (máy local):
```bash
ssh deploy@<VPS_HOST> "tar -czf - -C /var/www/markvault/shared data" > "markvault-data-$(date +%Y%m%d).tar.gz"
```
Khôi phục: scp file lên, `sudo systemctl stop markvault`, `sudo -u deploy tar -xzf <file> -C /var/www/markvault/shared`,
`sudo systemctl start markvault`. **Phải dừng app trước**: app giữ dữ liệu trong RAM và sẽ ghi đè bản vừa khôi phục.

**Gỡ app:** `sudo systemctl disable --now markvault`, `sudo rm /etc/systemd/system/markvault.service /etc/sudoers.d/app-markvault`,
`sudo systemctl daemon-reload`, xoá nginx site + `sudo certbot delete --cert-name markvault.pchiendev.id.vn`, xoá dòng trong `PORTS.md`.

---

## Xử lý sự cố

| Triệu chứng | Nguyên nhân / cách sửa |
|---|---|
| **502 Bad Gateway** | App chưa chạy hoặc crash: `journalctl -u markvault -n 50 --no-pager`. Hoặc `proxy_pass` khác `PORT`. Hay gặp: `ADMIN_PASSWORD` thiếu hoặc < 8 ký tự |
| `deploy.sh`: `shared/.env missing` / `add PORT=...` | Chưa làm Phần 2 bước 2, hoặc `APP_DIR` trong `deploy.env` sai |
| `deploy.sh`: `Permission denied` khi scp hoặc đọc `.env` | `VPS_USER` không phải `deploy`, hoặc file thuộc root: chạy lại `setup-server.sh` (nó `chown` lại) |
| `deploy.sh`: `markvault.service missing` | Chưa chạy `setup-server.sh` |
| `deploy.sh`: `sudo: a password is required` | Thiếu/sai `/etc/sudoers.d/app-markvault`: chạy lại `setup-server.sh` |
| `deploy.sh`: `$'\r': command not found` | `.sh` bị đổi sang CRLF: `sed -i 's/\r$//' scripts/deploy/*.sh` (repo có `.gitattributes` ép LF) |
| Log `status=203/EXEC` | Sai đường dẫn Node trong `ExecStart`: `which node` |
| Log `status=200/CHDIR` | Chưa có `current`: deploy lần đầu bằng `deploy.sh` |
| Đăng nhập admin xong vẫn bị đẩy về trang login | Vào bằng `http://` hoặc IP: cookie `secure` cần `https://domain` |
| Đăng nhập báo **429** khi gõ đúng | Vượt rate limit nginx (10 lần/phút/IP). Đợi 1 phút |
| `EADDRINUSE` | Trùng cổng: `/var/www/PORTS.md`, `sudo ss -ltnp` |
| **413** khi upload | Tăng `client_max_body_size` (và `MAX_UPLOAD_MB`) |
| App restart liên tục / `dmesg` có `Killed process ... node` | Thiếu RAM: tăng `MemoryMax` (rồi chạy lại `setup-server.sh`), kiểm tra swap `free -h` |
| `nginx -t`: `unknown directive "ssl_reject_handshake"` | Nginx 1.18: dùng biến thể snakeoil (Phần 1, bước 3) |
| Sau reboot app không tự chạy | `systemctl is-enabled markvault`; chạy lại `setup-server.sh` |
