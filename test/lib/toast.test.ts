import { beforeEach, describe, expect, it, vi } from "vitest";

const sonner = vi.hoisted(() => ({
  success: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
  promise: vi.fn(),
  dismiss: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: sonner }));

import { errorMessage, notify } from "@/lib/toast";

beforeEach(() => vi.clearAllMocks());

describe("errorMessage", () => {
  it("reads an Error's message", () => expect(errorMessage(new Error("hỏng"))).toBe("hỏng"));
  it("passes strings through", () => expect(errorMessage("hỏng")).toBe("hỏng"));
  it("stringifies anything else", () => {
    expect(errorMessage(42)).toBe("42");
    expect(errorMessage(undefined)).toBe("");
  });
});

describe("notify", () => {
  it("shows a caught error's message", () => {
    notify.fromError(new Error("Không lưu được."));
    expect(sonner.error).toHaveBeenCalledWith("Không lưu được.", expect.objectContaining({ duration: 6000 }));
  });

  it("falls back when the error has no message", () => {
    notify.fromError(new Error(""));
    expect(sonner.error).toHaveBeenCalledWith("Đã có lỗi xảy ra.", expect.anything());
  });

  it("lets callers override the error duration", () => {
    notify.error("x", { duration: 1000 });
    expect(sonner.error).toHaveBeenCalledWith("x", { duration: 1000 });
  });

  it("returns the original promise", async () => {
    const p = Promise.resolve(1);
    const result = notify.promise(p, { loading: "Đang lưu…", success: "Đã lưu." });
    expect(result).toBe(p);
    await expect(result).resolves.toBe(1);
    expect(sonner.promise).toHaveBeenCalledWith(p, expect.objectContaining({ loading: "Đang lưu…", success: "Đã lưu." }));
  });
});
