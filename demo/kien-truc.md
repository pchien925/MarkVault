---
title: Kiến trúc
tags: [kỹ thuật]
---

# Kiến trúc

## Công nghệ

| Phần | Lựa chọn |
|---|---|
| Framework | Next.js 16 (App Router), React 19 |
| Giao diện | Tailwind CSS v4, Radix UI |
| Dữ liệu phía client | React Query, Zustand |
| Kiểm tra dữ liệu | zod |
| Lưu trữ | File JSON và Markdown trên đĩa |
| Test | Vitest, Testing Library |

## Vì sao không dùng database

Ứng dụng phục vụ một quản trị viên và chạy một tiến trình trên VPS 1 GB RAM. File trên đĩa giúp sao lưu chỉ là nén một thư mục, và không tốn RAM cho database.

Đổi lại, hai việc phải tự lo:

- **Ghi dở dang:** ghi ra file tạm rồi đổi tên, nên tắt máy giữa chừng không làm hỏng dữ liệu.
- **Ghi đồng thời:** các thao tác ghi trên cùng một file xếp hàng lần lượt.

```ts
export async function writeFileAtomic(file: string, data: string | Uint8Array) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, data, { mode: 0o600 });
  await fs.rename(tmp, file);
}
```

> [!IMPORTANT]
> Hàng đợi nằm trong bộ nhớ, nên cách này chỉ đúng khi chạy một tiến trình. Muốn chạy nhiều máy thì phải chuyển sang database.

## Các tầng

1. `app/`: trang và API, kiểm tra quyền rồi gọi service.
2. `services/`: nghiệp vụ và lưu trữ của tài liệu, thư mục, ảnh, tag, link chia sẻ.
3. `lib/`: phần dùng chung như phiên đăng nhập, giới hạn thử mật khẩu, ghi file.

## Triển khai

Build trên máy cá nhân, đưa gói đã build lên VPS, đổi symlink sang bản mới rồi khởi động lại bằng systemd. Quay về bản cũ chỉ là đổi lại symlink.
