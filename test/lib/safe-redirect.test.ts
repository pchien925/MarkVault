import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/lib/safe-redirect";

describe("safeNextPath", () => {
  it("keeps same-site paths with their query and hash", () => {
    expect(safeNextPath("/admin/edit/x?y=1#z")).toBe("/admin/edit/x?y=1#z");
    expect(safeNextPath("/")).toBe("/");
  });

  it.each([
    ["//evil.com"],
    ["/\\evil.com"],
    ["/\t/evil.com"],
    ["/\n/evil.com"],
    ["https://evil.com"],
    ["javascript:alert(1)"],
    ["admin"],
    [""],
    [undefined],
  ])("falls back for %j", (next) => {
    expect(safeNextPath(next)).toBe("/admin");
  });
});
