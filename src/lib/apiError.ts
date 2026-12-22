/**
 * Errors the API reports, as a stable `code` plus a Vietnamese `message`
 * the UI shows as-is.
 *
 *   { message, code, params? }
 */

export type ApiErrorParams = Record<string, string | number>;

export const API_ERROR_MESSAGES = {
  "auth.incorrectPassword": "Mật khẩu không đúng.",
  "auth.tooManyAttempts": "Thử sai quá nhiều lần. Vui lòng thử lại sau.",
  "auth.unauthorised": "Bạn cần đăng nhập.",
  "auth.forbidden": "Không được phép.",
  "request.invalidBody": "Dữ liệu gửi lên không hợp lệ: {detail}",
  "request.notFound": "Không tìm thấy.",
  "docs.notFound": "Không tìm thấy tài liệu.",
  "docs.unsupportedType": '"{name}" không phải file markdown (.md, .markdown, .txt).',
  "docs.tooLarge": '"{name}" lớn hơn {maxMb}MB.',
  "docs.noFile": "Chưa chọn file nào.",
  "folders.notFound": "Không tìm thấy thư mục.",
  "folders.nameExists": 'Đã có thư mục "{name}" ở cùng cấp.',
  "folders.cycle": "Không thể chuyển thư mục vào chính nó hoặc thư mục con của nó.",
  "folders.notEmpty": "Thư mục còn tài liệu hoặc thư mục con, hãy chuyển/xoá chúng trước.",
  "folders.passwordRequired": "Thư mục riêng tư cần có mật khẩu.",
  "folders.locked": "Thư mục này cần mật khẩu.",
  "tags.notFound": "Không tìm thấy tag.",
  "tags.nameExists": 'Đã có tag "{name}".',
  "media.noFile": "Chưa chọn ảnh.",
  "media.unsupportedType": '"{name}" không phải ảnh được hỗ trợ.',
  "media.tooLarge": '"{name}" lớn hơn {maxMb}MB.',
  "shares.notFound": "Không tìm thấy link chia sẻ.",
  "shares.invalidExpiry": "Hạn dùng phải ở tương lai và không quá {maxDays} ngày.",
  "shares.unavailable": "Link đã hết hạn hoặc không còn hiệu lực.",
  "shares.publicTarget": "Nội dung này đã công khai — hãy gửi link thường, không cần link chia sẻ.",
  "demo.limit": "Bản demo đã đầy. Hãy xoá bớt, hoặc thử lại sau 4:00 sáng khi dữ liệu được đặt lại.",
  "demo.docTooLarge": "Bản demo chỉ nhận bài tối đa {maxKb}KB.",
  "demo.docTooComplex": "Bản demo không nhận bài có đoạn chứa quá nhiều ký hiệu định dạng.",
  "demo.noSvg": "Bản demo không nhận ảnh SVG.",
  "demo.disabled": "Bản demo không cho sửa mục này.",
  "client.requestFailed": "Yêu cầu thất bại ({status}).",
} as const;

export type ApiErrorCode = keyof typeof API_ERROR_MESSAGES;

export function apiErrorMessage(code: ApiErrorCode, params?: ApiErrorParams): string {
  return API_ERROR_MESSAGES[code].replace(/\{(\w+)\}/g, (whole, name: string) =>
    params && name in params ? String(params[name]) : whole,
  );
}

export function apiErrorBody(code: ApiErrorCode, params?: ApiErrorParams) {
  return { message: apiErrorMessage(code, params), code, ...(params ? { params } : {}) };
}

/** A failure response — `apiError("docs.notFound", 404)`. */
export function apiError(
  code: ApiErrorCode,
  status: number,
  options: { params?: ApiErrorParams; headers?: HeadersInit } = {},
): Response {
  return Response.json(apiErrorBody(code, options.params), { status, headers: options.headers });
}

/** An error a service throws that a route turns into a coded response. */
export class CodedError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    readonly status: number = 400,
    readonly params?: ApiErrorParams,
  ) {
    super(apiErrorMessage(code, params));
    this.name = "CodedError";
  }
}

/** The response for something a route's `try` caught. */
export function errorResponse(error: unknown): Response {
  if (error instanceof CodedError) return apiError(error.code, error.status, { params: error.params });
  console.error(error);
  return Response.json({ message: "Lỗi máy chủ." }, { status: 500 });
}
