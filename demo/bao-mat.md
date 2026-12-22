---
title: Bảo mật
tags: [kỹ thuật, bảo mật]
---

# Bảo mật

## Đăng nhập và phiên

- Mật khẩu thư mục được băm bằng scrypt kèm salt riêng.
- Cookie là `httpOnly`, chứa token ngẫu nhiên được đối chiếu ở server, nên có thể thu hồi.
- Đổi mật khẩu quản trị sẽ đăng xuất mọi phiên cũ.
- Sai mật khẩu 5 lần thì bị khóa 15 phút.

## Thư mục riêng tư

- Tài liệu bị khóa không xuất hiện trong danh sách, tìm kiếm hay sitemap.
- Ảnh trong tài liệu theo quyền của thư mục chứa tài liệu đó.
- Đổi mật khẩu thư mục sẽ khóa lại những ai đã mở bằng mật khẩu cũ.

## Nội dung tải lên

- HTML thô trong Markdown không được hiển thị, nên file tải lên không chèn được script.
- Ảnh SVG được làm sạch trước khi lưu.
- Frontmatter dạng JavaScript bị bỏ qua, vì thư viện đọc frontmatter vốn sẽ chạy nó.

## Link chia sẻ

- Token ngẫu nhiên 256 bit, có hạn dùng, có thể giới hạn lượt xem và thu hồi.
- Trang chia sẻ không gửi địa chỉ của nó sang trang khác và không cho công cụ tìm kiếm lập chỉ mục.

> [!NOTE]
> Bản demo cố ý cho mọi người vào trang quản trị. Bản thường không có lối vào này.
