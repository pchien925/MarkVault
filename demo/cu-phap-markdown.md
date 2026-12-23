---
title: Cú pháp Markdown
tags: [demo, markdown]
---

# Cú pháp Markdown

## Chữ và liên kết

**Đậm**, _nghiêng_, ~~gạch ngang~~, `code` và [liên kết](https://commonmark.org).

## Danh sách việc

- [x] Tải file lên
- [x] Đọc trên điện thoại
- [ ] Chia sẻ cho đồng nghiệp

## Bảng

| Thiết bị | Mục lục | Cỡ chữ |
|---|:---:|---:|
| Điện thoại | Có | 16 px |
| Máy tính | Có | 18 px |

## Code

```python
def fibonacci(n: int) -> list[int]:
    numbers = [0, 1]
    while len(numbers) < n:
        numbers.append(numbers[-1] + numbers[-2])
    return numbers[:n]
```

## Hộp ghi chú

> [!NOTE]
> Thông tin nên biết.

> [!CAUTION]
> Việc có thể gây mất dữ liệu.

## Trích dẫn

> Viết cho người đọc, không viết cho máy.
