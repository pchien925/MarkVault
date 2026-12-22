# Bản demo MarkVault — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use tllq-workflow:itz-subagent-driven-development (recommended) or tllq-workflow:itz-executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Nhà tuyển dụng mở `https://markvault-demo.pchiendev.id.vn`, bấm một nút và dùng được toàn bộ MarkVault, không đụng tới tài liệu thật.

**Architecture:** Cùng một gói build chạy thành service thứ hai (`markvault-demo`) với `.env`, dữ liệu và mật khẩu riêng. `DEMO_MODE=true` bật lối vào không mật khẩu, thanh thông báo, giới hạn dung lượng, và **xóa rồi tạo lại dữ liệu mẫu mỗi lần khởi động**. Nhờ vậy reset hằng đêm chỉ là một dòng cron `systemctl restart`.

**Tech Stack:** Next.js 16.4.6 (`instrumentation.ts`), React 19, zod, Vitest, systemd, Nginx, cron.

**Spec:** Thiết kế đã chốt trong chat ngày 2026-12-22, ghi lại ở mục "Quyết định thiết kế" bên dưới.

## Global Constraints

- `DEMO_MODE` mặc định `false`. Khi tắt, trang chính chạy y như trước: không banner, `/api/auth/demo` trả 404, không giới hạn.
- Demo không bao giờ được xóa thư mục dữ liệu mà nó không tạo ra (file đánh dấu `.markvault-demo`).
- Demo có `APP_DIR`, `DATA_DIR`, cổng và `ADMIN_PASSWORD` riêng. Không chép dữ liệu hay mật khẩu từ bản chính.
- Chữ trên giao diện bằng tiếng Việt; comment trong code bằng tiếng Anh.
- Chỉ `src/config/env.ts` đọc `process.env` (ngoại lệ: `NEXT_RUNTIME` trong `instrumentation.ts`, do Next đặt).
- Đọc `node_modules/next/dist/docs/01-app/02-guides/instrumentation.md` trước khi làm Task 3 (yêu cầu của `AGENTS.md`).

## Quyết định thiết kế

| Vấn đề | Quyết định | Lý do |
|---|---|---|
| Reset | Seed khi app khởi động, cron restart lúc 4:00 | Không cần script chép dữ liệu; dữ liệu mẫu luôn khớp phiên bản code |
| Trỏ nhầm `DATA_DIR` vào dữ liệu thật | Từ chối xóa, tiến trình thoát (trang trả 502) | Hỏng demo còn hơn mất tài liệu |
| Dữ liệu dùng chung giữa các khách | Chấp nhận, có cảnh báo ở đầu trang | Lượng khách từ CV thấp |
| SEO | Xem được, không sửa được; luôn chặn index | Người lạ không đổi được tên trang hay ảnh chia sẻ |
| Giới hạn | 100 bài / 2 MB (mỗi bài 20 KB), 60 ảnh / 50 MB (không nhận SVG), 40 thư mục, 100 link, 200 tag, 300 phiên | Không ai làm đầy ổ đĩa trước lần reset |

**Hệ quả cần biết:** deploy, crash hay reboot cũng làm demo reset, vì reset gắn với khởi động.

**Đã chạy thử** toàn bộ code Task 1–3 trên một bản sao tạm: test, typecheck, lint, `next build`, và chạy bản standalone (seed, vào nhanh, restart, từ chối xóa dữ liệu lạ). **Chưa thử:** giao diện bằng mắt, và mọi thứ trên VPS (Task 4–5).

## File Structure

| File | Vai trò |
|---|---|
| `src/lib/demo.ts` | Giới hạn của demo và chốt khóa route |
| `src/services/demo/seed.ts` | Xóa có kiểm tra và tạo dữ liệu mẫu |
| `src/instrumentation.ts` | Gọi seed khi khởi động |
| `demo/*.md` | Nội dung 5 bài mẫu |
| `src/app/api/auth/demo/route.ts` | Đăng nhập không mật khẩu |
| `src/components/demo/*` | Thanh thông báo và nút vào nhanh |
| `scripts/deploy/markvault-demo.service`, `deploy.demo.env.example` | Service và cấu hình deploy của demo |

---

### Task 0: Dọn working tree

Repo đang có thay đổi chưa commit ở `scripts/deploy/*`, `docs/`, `README.md`, `eslint.config.mjs`. Task 3–4 sửa đúng những file này, nên không tách thì hai việc sẽ lẫn vào nhau.

- [ ] **Step 1:** Chủ repo xem `git status` và `git diff`, rồi commit phần chuyển sang systemd.
- [ ] **Step 2:** Tạo nhánh: `git switch -c feat/public-demo`
- [ ] **Step 3:** Chạy `npm run check`. Expected: PASS, để có mốc so sánh.

---

### Task 1: `DEMO_MODE`, giới hạn và khóa SEO

**Files:**
- Create: `src/lib/demo.ts`
- Modify: `src/config/env.ts`, `src/lib/apiError.ts`, năm file `*.store.ts` và `seo.store.ts` bên dưới, hai route SEO, `.env.example`
- Test: `test/services/demo-mode.test.ts`

**Interfaces:**
- Consumes: không có
- Produces: `env.DEMO_MODE: boolean`; `DEMO_LIMITS`; `assertDemoRoom(kind: keyof typeof DEMO_LIMITS, next: number): void` (ném `CodedError("demo.limit", 409)`); `demoLocked(): Response | null` (403 `demo.disabled`)

- [ ] **Step 1: Viết test**

`test/services/demo-mode.test.ts`:

````ts
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { env, parseEnv } from "@/config/env";
import { DEMO_LIMITS } from "@/lib/demo";
import { createDoc, readDocContent, updateDoc } from "@/services/docs/docs.store";
import { createFolder } from "@/services/folders/folders.store";
import { getSeoSettings } from "@/services/settings/seo.store";
import { resetDataDir } from "../helpers";

beforeEach(async () => {
  await resetDataDir();
  env.DEMO_MODE = true;
});
afterEach(() => {
  env.DEMO_MODE = false;
});

describe("DEMO_MODE", () => {
  it("is off unless set to true", () => {
    const base = { ADMIN_PASSWORD: "long-enough" };
    expect(parseEnv(base).DEMO_MODE).toBe(false);
    expect(parseEnv({ ...base, DEMO_MODE: "false" }).DEMO_MODE).toBe(false);
    expect(parseEnv({ ...base, DEMO_MODE: "true" }).DEMO_MODE).toBe(true);
  });

  it("keeps search engines out", async () => {
    expect((await getSeoSettings()).allowIndexing).toBe(false);
  });
});

describe("demo limits", () => {
  it("caps folders in the demo only", async () => {
    const add = (i: number) => createFolder({ name: `Thư mục ${i}`, parentId: null, access: "public" });
    for (let i = 0; i < DEMO_LIMITS.folders; i++) await add(i);
    await expect(add(999)).rejects.toMatchObject({ code: "demo.limit", status: 409 });
    env.DEMO_MODE = false;
    await expect(add(999)).resolves.toBeTruthy();
  });

  it("caps the total size of docs, on create and on edit", async () => {
    const half = "x".repeat(DEMO_LIMITS.docBytes / 2);
    const first = await createDoc({ content: half, folderId: null });
    await createDoc({ content: half, folderId: null });
    await expect(createDoc({ content: "x", folderId: null })).rejects.toMatchObject({ code: "demo.limit" });
    await expect(updateDoc(first.id, { content: half + "x" })).rejects.toMatchObject({ code: "demo.limit" });
    expect(await readDocContent(first.id)).toHaveLength(half.length);
  });
});
````

- [ ] **Step 2: Chạy test để thấy nó fail**

Run: `npx vitest run test/services/demo-mode.test.ts`
Expected: FAIL, không tìm thấy `@/lib/demo`

- [ ] **Step 3: Thêm biến môi trường và mã lỗi**

````diff
--- a/src/config/env.ts
+++ b/src/config/env.ts
@@ -21,4 +21,12 @@
   /** Upload size cap for a single markdown file or image, in megabytes. */
   MAX_UPLOAD_MB: z.coerce.number().positive().default(10),
+  /**
+   * Public demo: anyone may enter the admin, and DATA_DIR is WIPED and
+   * re-seeded on every start (`services/demo/seed.ts`). Never on a real site.
+   */
+  DEMO_MODE: z
+    .enum(["true", "false"])
+    .default("false")
+    .transform((v) => v === "true"),
 });
 
````

````diff
--- a/src/lib/apiError.ts
+++ b/src/lib/apiError.ts
@@ -34,4 +34,6 @@
   "shares.unavailable": "Link đã hết hạn hoặc không còn hiệu lực.",
   "shares.publicTarget": "Nội dung này đã công khai — hãy gửi link thường, không cần link chia sẻ.",
+  "demo.limit": "Bản demo đã đầy. Hãy xoá bớt, hoặc thử lại sau 4:00 sáng khi dữ liệu được đặt lại.",
+  "demo.disabled": "Bản demo không cho sửa mục này.",
   "client.requestFailed": "Yêu cầu thất bại ({status}).",
 } as const;
````

- [ ] **Step 4: Tạo module demo**

`src/lib/demo.ts`:

````ts
import { env } from "@/config/env";
import { apiError, CodedError } from "./apiError";

const MB = 1024 * 1024;

/** Ceilings for the public demo, so strangers cannot fill the server's disk before the nightly reset. */
export const DEMO_LIMITS = {
  docs: 100,
  docBytes: 20 * MB,
  folders: 40,
  media: 60,
  mediaBytes: 50 * MB,
  shares: 100,
  tags: 200,
} as const;

/** Throws when the demo would hold `next` of `kind`. Does nothing on a normal site. */
export function assertDemoRoom(kind: keyof typeof DEMO_LIMITS, next: number): void {
  if (env.DEMO_MODE && next > DEMO_LIMITS[kind]) throw new CodedError("demo.limit", 409);
}

/** Guard for routes the demo keeps read-only: `null` means go ahead. */
export function demoLocked(): Response | null {
  return env.DEMO_MODE ? apiError("demo.disabled", 403) : null;
}
````

- [ ] **Step 5: Gọi giới hạn trong các store**

Luôn kiểm tra trước khi ghi file, để lần ghi bị từ chối không để lại gì.

````diff
--- a/src/services/docs/docs.store.ts
+++ b/src/services/docs/docs.store.ts
@@ -4,4 +4,5 @@
 import { CodedError } from "@/lib/apiError";
 import { dataPath } from "@/lib/data-dir";
+import { assertDemoRoom } from "@/lib/demo";
 import { readJson, serialised, writeFileAtomic, writeJson } from "@/lib/json-store";
 import { slugify, uniqueSlug } from "@/lib/slug";
@@ -49,4 +50,6 @@
 }
 
+const totalSize = (docs: DocRecord[]) => docs.reduce((sum, d) => sum + d.size, 0);
+
 export interface CreateDocInput {
   content: string;
@@ -60,4 +63,6 @@
 export function createDoc(input: CreateDocInput): Promise<DocRecord> {
   return mutate(async (docs) => {
+    assertDemoRoom("docs", docs.length + 1);
+    assertDemoRoom("docBytes", totalSize(docs) + Buffer.byteLength(input.content));
     const parsed = parseMarkdown(input.content);
     const title =
@@ -96,4 +101,5 @@
 
     if (patch.content !== undefined) {
+      assertDemoRoom("docBytes", totalSize(docs) - doc.size + Buffer.byteLength(patch.content));
       await writeFileAtomic(docFile(id), patch.content);
       doc.size = Buffer.byteLength(patch.content);
````

````diff
--- a/src/services/media/media.store.ts
+++ b/src/services/media/media.store.ts
@@ -5,4 +5,5 @@
 import { CodedError } from "@/lib/apiError";
 import { dataPath } from "@/lib/data-dir";
+import { assertDemoRoom } from "@/lib/demo";
 import { readJson, serialised, writeFileAtomic, writeJson } from "@/lib/json-store";
 import { sanitizeSvg } from "@/lib/svg-sanitize";
@@ -60,4 +61,7 @@
   const bytes =
     ext === "svg" ? Buffer.from(sanitizeSvg(await file.text()), "utf8") : Buffer.from(await file.arrayBuffer());
+  const existing = await listMedia();
+  assertDemoRoom("media", existing.length + 1);
+  assertDemoRoom("mediaBytes", existing.reduce((sum, m) => sum + m.size, 0) + bytes.length);
   const record: MediaRecord = {
     name: `${randomUUID()}.${ext}`,
````

````diff
--- a/src/services/folders/folders.store.ts
+++ b/src/services/folders/folders.store.ts
@@ -3,4 +3,5 @@
 import { dataPath } from "@/lib/data-dir";
 import { CodedError } from "@/lib/apiError";
+import { assertDemoRoom } from "@/lib/demo";
 import { readJson, serialised, writeJson } from "@/lib/json-store";
 import { slugify } from "@/lib/slug";
@@ -53,4 +54,5 @@
 export function createFolder(input: FolderInput): Promise<FolderRecord> {
   return mutate(async (folders) => {
+    assertDemoRoom("folders", folders.length + 1);
     if (input.parentId && !folders.some((f) => f.id === input.parentId)) {
       throw new CodedError("folders.notFound", 404);
````

````diff
--- a/src/services/tags/tags.store.ts
+++ b/src/services/tags/tags.store.ts
@@ -2,4 +2,5 @@
 import { CodedError } from "@/lib/apiError";
 import { dataPath } from "@/lib/data-dir";
+import { assertDemoRoom } from "@/lib/demo";
 import { readJson, serialised, writeJson } from "@/lib/json-store";
 import type { TagRecord } from "./types";
@@ -42,4 +43,5 @@
 export function createTag(input: string): Promise<TagRecord> {
   return mutate((tags) => {
+    assertDemoRoom("tags", tags.length + 1);
     const name = normaliseTagName(input);
     if (tags.some((t) => t.name === name)) throw new CodedError("tags.nameExists", 409, { name });
````

````diff
--- a/src/services/shares/shares.store.ts
+++ b/src/services/shares/shares.store.ts
@@ -3,4 +3,5 @@
 import { CodedError } from "@/lib/apiError";
 import { dataPath } from "@/lib/data-dir";
+import { assertDemoRoom } from "@/lib/demo";
 import { readJson, serialised, writeJson } from "@/lib/json-store";
 import { timingSafeEqualString } from "@/lib/timing-safe-equal";
@@ -95,4 +96,5 @@
   };
   return mutate((shares) => {
+    assertDemoRoom("shares", shares.length + 1);
     shares.push(share);
     return toShareView(share, now);
````

- [ ] **Step 6: Chặn index và khóa sửa SEO**

````diff
--- a/src/services/settings/seo.store.ts
+++ b/src/services/settings/seo.store.ts
@@ -1,4 +1,5 @@
 import "server-only";
 import { cache } from "react";
+import { env } from "@/config/env";
 import { dataPath } from "@/lib/data-dir";
 import { readJson, serialised, writeJson } from "@/lib/json-store";
@@ -30,5 +31,7 @@
 /** Saved values over the defaults, so a field added later still has one. */
 async function readSeoSettings(): Promise<SeoSettings> {
-  return { ...SEO_DEFAULTS, ...(await readJson<Partial<SeoSettings>>(seoFile(), {})) };
+  const settings = { ...SEO_DEFAULTS, ...(await readJson<Partial<SeoSettings>>(seoFile(), {})) };
+  // Strangers write the demo's content: keep it out of search engines.
+  return env.DEMO_MODE ? { ...settings, allowIndexing: false } : settings;
 }
 
````

````diff
--- a/src/app/api/settings/seo/route.ts
+++ b/src/app/api/settings/seo/route.ts
@@ -1,4 +1,5 @@
 import { NextResponse } from "next/server";
 import { requireAdmin } from "@/lib/auth";
+import { demoLocked } from "@/lib/demo";
 import { errorResponse } from "@/lib/apiError";
 import { parseJsonBody } from "@/lib/validation";
@@ -13,5 +14,5 @@
 
 export async function PUT(req: Request) {
-  const denied = await requireAdmin();
+  const denied = (await requireAdmin()) ?? demoLocked();
   if (denied) return denied;
   try {
````

````diff
--- a/src/app/api/settings/seo/og-image/route.ts
+++ b/src/app/api/settings/seo/og-image/route.ts
@@ -1,4 +1,5 @@
 import { NextResponse } from "next/server";
 import { requireAdmin } from "@/lib/auth";
+import { demoLocked } from "@/lib/demo";
 import { CodedError, errorResponse } from "@/lib/apiError";
 import { removeOgImage, setOgImage } from "@/services/settings/seo.store";
@@ -6,5 +7,5 @@
 /** Admin only: uploads (`file`) the share image, replacing the old one. */
 export async function POST(req: Request) {
-  const denied = await requireAdmin();
+  const denied = (await requireAdmin()) ?? demoLocked();
   if (denied) return denied;
   try {
@@ -19,5 +20,5 @@
 /** Admin only: removes the share image, file included. */
 export async function DELETE() {
-  const denied = await requireAdmin();
+  const denied = (await requireAdmin()) ?? demoLocked();
   if (denied) return denied;
   try {
````

- [ ] **Step 7: Ghi vào `.env.example`** (thêm cuối file)

```bash
# Public demo only: opens the admin to everyone and WIPES DATA_DIR on every start.
# Never set this on a site with real documents.
# DEMO_MODE=true
```

- [ ] **Step 8: Chạy test**

Run: `npx vitest run test/services/demo-mode.test.ts && npm run typecheck`
Expected: PASS

- [ ] **Step 9: Commit**

```bash
git add .env.example src/config src/lib src/services src/app/api/settings test/services/demo-mode.test.ts
git commit -m "feat: add DEMO_MODE with storage limits and locked SEO settings"
```

---

### Task 2: Vào nhanh và thanh thông báo

**Files:**
- Create: `src/app/api/auth/demo/route.ts`, `src/components/demo/DemoLoginButton.tsx`, `src/components/demo/DemoBanner.tsx`
- Modify: `src/app/(reader)/layout.tsx`, `src/app/admin/(panel)/layout.tsx`, `src/app/admin/login/page.tsx`
- Test: `test/api/demo.test.ts`

**Interfaces:**
- Consumes: `env.DEMO_MODE`, `demoLocked()` (Task 1)
- Produces: `POST /api/auth/demo`; `<DemoLoginButton next? size? />`; `<DemoBanner isAdmin />`

- [ ] **Step 1: Viết test**

`test/api/demo.test.ts`:

````ts
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "@/config/env";
import { resetDataDir } from "../helpers";

const browser = { cookies: new Map<string, string>(), headers: new Headers() };

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (browser.cookies.has(name) ? { name, value: browser.cookies.get(name)! } : undefined),
    set: (name: string, value: string) => void browser.cookies.set(name, value),
    delete: (name: string) => void browser.cookies.delete(name),
  }),
  headers: async () => browser.headers,
}));

const demo = await import("@/app/api/auth/demo/route");
const docs = await import("@/app/api/docs/route");
const seo = await import("@/app/api/settings/seo/route");
const ogImage = await import("@/app/api/settings/seo/og-image/route");

const json = (method: string, body: unknown) =>
  new Request("http://localhost/x", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

beforeEach(async () => {
  await resetDataDir();
  browser.cookies.clear();
  browser.headers = new Headers();
});
afterEach(() => {
  env.DEMO_MODE = false;
});

describe("demo login", () => {
  it("does not exist on a normal site", async () => {
    expect((await demo.POST()).status).toBe(404);
    expect(browser.cookies.size).toBe(0);
  });

  it("opens an admin session in the demo", async () => {
    env.DEMO_MODE = true;
    expect((await docs.POST(json("POST", { content: "# a" }))).status).toBe(401);
    expect((await demo.POST()).status).toBe(200);
    expect((await docs.POST(json("POST", { content: "# a" }))).status).toBe(201);
  });

  it("refuses requests started by another site", async () => {
    env.DEMO_MODE = true;
    browser.headers = new Headers({ "sec-fetch-site": "cross-site" });
    expect((await demo.POST()).status).toBe(403);
  });
});

describe("demo SEO settings", () => {
  it("can be read but not changed", async () => {
    env.DEMO_MODE = true;
    await demo.POST();
    expect((await seo.GET()).status).toBe(200);
    expect((await seo.PUT(json("PUT", {}))).status).toBe(403);
    expect((await ogImage.POST(new Request("http://localhost/x", { method: "POST" }))).status).toBe(403);
    expect((await ogImage.DELETE()).status).toBe(403);
  });
});
````

- [ ] **Step 2: Chạy test để thấy nó fail**

Run: `npx vitest run test/api/demo.test.ts`
Expected: FAIL, không tìm thấy `@/app/api/auth/demo/route`

- [ ] **Step 3: Tạo route**

`src/app/api/auth/demo/route.ts`:

````ts
import { NextResponse } from "next/server";
import { env } from "@/config/env";
import { apiError } from "@/lib/apiError";
import { createAdminSession, isCrossSiteRequest } from "@/lib/auth";

/** Demo only: opens an admin session without a password. Answers 404 on a normal site. */
export async function POST() {
  if (!env.DEMO_MODE) return apiError("request.notFound", 404);
  if (await isCrossSiteRequest()) return apiError("auth.forbidden", 403);
  await createAdminSession(env.ADMIN_PASSWORD);
  return NextResponse.json({ data: { ok: true } });
}
````

- [ ] **Step 4: Chạy lại test**

Run: `npx vitest run test/api/demo.test.ts`
Expected: PASS

- [ ] **Step 5: Tạo hai component**

`src/components/demo/DemoLoginButton.tsx`:

````tsx
"use client";
import { useState } from "react";
import { Loader2, LogIn } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/http";
import { notify } from "@/lib/toast";

export function DemoLoginButton({ next = "/admin", size }: { next?: string; size?: "sm" }) {
  const [pending, setPending] = useState(false);

  async function enter() {
    setPending(true);
    try {
      await api("/api/auth/demo", { method: "POST" });
      // A full navigation, so every server component re-reads the new cookie.
      window.location.assign(next);
    } catch (err) {
      notify.fromError(err);
      setPending(false);
    }
  }

  return (
    <Button type="button" size={size} onClick={enter} disabled={pending}>
      {pending ? <Loader2 className="animate-spin" /> : <LogIn />}
      Dùng thử với quyền quản trị
    </Button>
  );
}
````

`src/components/demo/DemoBanner.tsx`:

````tsx
import { env } from "@/config/env";
import { DemoLoginButton } from "./DemoLoginButton";

/** Top strip on every page of the public demo; renders nothing on a normal site. */
export function DemoBanner({ isAdmin }: { isAdmin: boolean }) {
  if (!env.DEMO_MODE) return null;
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b bg-accent px-4 py-2 text-center text-sm text-accent-foreground print:hidden"
    >
      <span>Bản demo dùng chung: đừng đăng thông tin riêng tư. Dữ liệu được đặt lại lúc 4:00 mỗi ngày.</span>
      {!isAdmin && <DemoLoginButton size="sm" />}
    </div>
  );
}
````

- [ ] **Step 6: Gắn vào layout và trang đăng nhập**

````diff
--- a/src/app/(reader)/layout.tsx
+++ b/src/app/(reader)/layout.tsx
@@ -1,3 +1,4 @@
 import { Suspense } from "react";
+import { DemoBanner } from "@/components/demo/DemoBanner";
 import { Header } from "@/components/layout/Header";
 import { SidebarNav, type SidebarData } from "@/components/layout/SidebarNav";
@@ -16,4 +17,5 @@
   return (
     <div className="min-h-dvh">
+      <DemoBanner isAdmin={ctx.isAdmin} />
       <Header sidebar={sidebar} isAdmin={ctx.isAdmin} />
       <div className="mx-auto flex max-w-[90rem]">
````

````diff
--- a/src/app/admin/(panel)/layout.tsx
+++ b/src/app/admin/(panel)/layout.tsx
@@ -2,4 +2,5 @@
 import { redirect } from "next/navigation";
 import { AdminSidebar } from "@/components/admin/AdminSidebar";
+import { DemoBanner } from "@/components/demo/DemoBanner";
 import { isAdmin } from "@/lib/auth";
 
@@ -15,8 +16,11 @@
   if (!(await isAdmin())) redirect("/admin/login");
   return (
-    <div className="min-h-dvh bg-muted/30 lg:flex">
-      <AdminSidebar />
-      <main className="mx-auto w-full min-w-0 max-w-(--breakpoint-2xl) flex-1 px-3 py-5 sm:px-6 lg:px-8">{children}</main>
-    </div>
+    <>
+      <DemoBanner isAdmin />
+      <div className="min-h-dvh bg-muted/30 lg:flex">
+        <AdminSidebar />
+        <main className="mx-auto w-full min-w-0 max-w-(--breakpoint-2xl) flex-1 px-3 py-5 sm:px-6 lg:px-8">{children}</main>
+      </div>
+    </>
   );
 }
````

````diff
--- a/src/app/admin/login/page.tsx
+++ b/src/app/admin/login/page.tsx
@@ -1,4 +1,6 @@
 import type { Metadata } from "next";
 import { LoginForm } from "@/components/admin/LoginForm";
+import { DemoLoginButton } from "@/components/demo/DemoLoginButton";
+import { env } from "@/config/env";
 import { safeNextPath } from "@/lib/safe-redirect";
 
@@ -13,5 +15,13 @@
   return (
     <div className="grid min-h-dvh place-items-center bg-muted/40 px-4">
-      <LoginForm next={target} />
+      {env.DEMO_MODE ? (
+        <div className="w-full max-w-sm space-y-3 rounded-xl border bg-card p-6 text-center shadow-sm">
+          <h1 className="text-lg font-semibold">Bản demo MarkVault</h1>
+          <p className="text-sm text-muted-foreground">Không cần tài khoản hay mật khẩu.</p>
+          <DemoLoginButton next={target} />
+        </div>
+      ) : (
+        <LoginForm next={target} />
+      )}
     </div>
   );
````

- [ ] **Step 7: Kiểm tra và commit**

Run: `npm run check`
Expected: PASS

```bash
git add src/app src/components/demo test/api/demo.test.ts
git commit -m "feat: one-click admin access and notice banner for the demo"
```

---

### Task 3: Dữ liệu mẫu và reset khi khởi động

**Files:**
- Create: `demo/*.md` (5 file), `src/services/demo/seed.ts`, `src/instrumentation.ts`
- Modify: `scripts/deploy/build.sh`, `README.md`
- Test: `test/services/demo-seed.test.ts`

**Interfaces:**
- Consumes: `env.DEMO_MODE` (Task 1); `createFolder`, `createDoc`, `createShare` có sẵn
- Produces: `resetDemoData(contentDir?: string): Promise<void>`; `DEMO_FOLDER_PASSWORD = "demo1234"`

- [ ] **Step 1: Viết test**

`test/services/demo-seed.test.ts`:

````ts
// @vitest-environment node
import { promises as fs } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { env } from "@/config/env";
import { DEMO_FOLDER_PASSWORD, resetDemoData } from "@/services/demo/seed";
import { createDoc, listDocs, readDocContent } from "@/services/docs/docs.store";
import { listFolders } from "@/services/folders/folders.store";
import { verifyPassword } from "@/services/folders/password";
import { listShares } from "@/services/shares/shares.store";
import { resetDataDir } from "../helpers";

beforeEach(async () => {
  await resetDataDir();
  env.DEMO_MODE = true;
});
afterEach(() => {
  env.DEMO_MODE = false;
});

describe("resetDemoData", () => {
  it("seeds folders, docs and a live share link", async () => {
    await resetDemoData();
    const docs = await listDocs();
    expect(docs.map((d) => d.slug).sort()).toEqual(["bao-mat", "bat-dau-tu-day", "cu-phap-markdown", "ghi-chu-rieng", "kien-truc"]);
    const locked = (await listFolders()).find((f) => f.access === "private");
    expect(await verifyPassword(DEMO_FOLDER_PASSWORD, locked!.password!)).toBe(true);
    expect((await listShares()).map((s) => s.status)).toEqual(["active"]);
  });

  it("only links to docs that exist, and shows the real folder password", async () => {
    await resetDemoData();
    const docs = await listDocs();
    const start = await readDocContent(docs.find((d) => d.slug === "bat-dau-tu-day")!.id);
    const linked = [...start.matchAll(/\(\/d\/([^)]+)\)/g)].map((m) => m[1]);
    expect(linked.length).toBeGreaterThan(0);
    for (const slug of linked) expect(docs.some((d) => d.slug === slug)).toBe(true);
    expect(start).toContain(DEMO_FOLDER_PASSWORD);
  });

  it("drops what visitors added", async () => {
    await resetDemoData();
    await createDoc({ content: "# Khách viết", folderId: null });
    await resetDemoData();
    expect((await listDocs()).some((d) => d.title === "Khách viết")).toBe(false);
    expect(await listDocs()).toHaveLength(5);
  });

  it("refuses to wipe data it did not create", async () => {
    await createDoc({ content: "# Tài liệu thật", folderId: null });
    await expect(resetDemoData()).rejects.toThrow(/refuses to wipe/);
    expect((await listDocs()).map((d) => d.title)).toEqual(["Tài liệu thật"]);
    await expect(fs.access(path.join(process.env.DATA_DIR!, ".markvault-demo"))).rejects.toThrow();
  });
});
````

- [ ] **Step 2: Chạy test để thấy nó fail**

Run: `npx vitest run test/services/demo-seed.test.ts`
Expected: FAIL, không tìm thấy `@/services/demo/seed`

- [ ] **Step 3: Viết nội dung mẫu**

`demo/bat-dau.md`:

````md
---
title: Bắt đầu từ đây
tags: [demo]
---

# Bắt đầu từ đây

MarkVault là kho tài liệu Markdown tự host: tải file lên, đọc trên mọi thiết bị, khóa thư mục bằng mật khẩu và chia sẻ bằng link có hạn.

Đây là **sản phẩm thật**, chạy với dữ liệu mẫu. Bạn có thể tạo, sửa và xóa thoải mái.

## Thử trong 3 phút

1. Bấm **Dùng thử với quyền quản trị** ở đầu trang.
2. Vào **Viết mới**, gõ vài dòng Markdown và xem bản xem trước cập nhật.
3. Vào **Tài liệu**, tải lên một file `.md` của bạn.
4. Vào **Thư mục**, tạo một thư mục riêng tư có mật khẩu.
5. Mở một tài liệu trong thư mục đó, tạo **link chia sẻ**, rồi mở link ở cửa sổ ẩn danh.

> [!TIP]
> Muốn xem phía người đọc trước? Mở thư mục **Riêng tư** khi chưa đăng nhập, mật khẩu là `demo1234`.

> [!WARNING]
> Mọi người dùng chung kho này. Đừng đăng thông tin riêng tư. Dữ liệu được đặt lại lúc 4:00 mỗi ngày.

## Đọc thêm

- [Kiến trúc](/d/kien-truc): cách ứng dụng được xây dựng.
- [Bảo mật](/d/bao-mat): những rủi ro đã xử lý.
- [Cú pháp Markdown](/d/cu-phap-markdown): những gì trình đọc hiển thị được.
````

`demo/kien-truc.md`:

````md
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
````

`demo/bao-mat.md`:

````md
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
````

`demo/cu-phap-markdown.md`:

````md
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
````

`demo/ghi-chu-rieng.md`:

````md
---
title: Ghi chú riêng
tags: [demo]
---

# Ghi chú riêng

Bạn đọc được trang này vì đã nhập đúng mật khẩu, đang là quản trị viên, hoặc mở từ một link chia sẻ.

Khi chưa mở khóa, tên tài liệu này không xuất hiện trong danh sách hay kết quả tìm kiếm.

> [!TIP]
> Vào **Quản lý → Chia sẻ** để xem link mẫu trỏ tới tài liệu này, số lượt xem và nút thu hồi.
````

- [ ] **Step 4: Viết phần seed**

`src/services/demo/seed.ts`:

````ts
import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { dataDir, dataPath } from "@/lib/data-dir";
import { createDoc } from "../docs/docs.store";
import { createFolder } from "../folders/folders.store";
import { createShare } from "../shares/shares.store";

/** Written into a data dir the demo created; only a dir holding it may be wiped. */
const MARKER = ".markvault-demo";

/** Printed in `demo/bat-dau.md`; not a secret. */
export const DEMO_FOLDER_PASSWORD = "demo1234";

const SHARE_DAYS = 7;

async function wipeDemoData(): Promise<void> {
  const dir = dataDir();
  const entries = await fs.readdir(dir).catch((err: NodeJS.ErrnoException) => {
    if (err.code === "ENOENT") return [] as string[];
    throw err;
  });
  if (entries.length > 0 && !entries.includes(MARKER)) {
    throw new Error(`DEMO_MODE refuses to wipe ${dir}: it holds data the demo did not create. Point DATA_DIR at an empty folder.`);
  }
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  // The marker goes in first and is never removed, so a crash half way cannot lock the demo out.
  await fs.writeFile(dataPath(MARKER), "");
  await Promise.all(entries.filter((e) => e !== MARKER).map((e) => fs.rm(path.join(dir, e), { recursive: true, force: true })));
}

/**
 * Replaces everything in DATA_DIR with the sample library. Runs before the server takes requests.
 * `turbopackIgnore`: without it the build copies the whole repo into the standalone package;
 * `build.sh` ships `demo/` itself.
 */
export async function resetDemoData(contentDir = path.join(/* turbopackIgnore: true */ process.cwd(), "demo")): Promise<void> {
  await wipeDemoData();
  const add = async (file: string, folderId: string | null) =>
    createDoc({ content: await fs.readFile(path.join(contentDir, file), "utf8"), filename: file, folderId });

  const guide = await createFolder({ name: "Hướng dẫn", parentId: null, access: "public" });
  const project = await createFolder({ name: "Về dự án", parentId: null, access: "public" });
  const locked = await createFolder({ name: "Riêng tư", parentId: null, access: "private", password: DEMO_FOLDER_PASSWORD });

  const secret = await add("ghi-chu-rieng.md", locked.id);
  await add("cu-phap-markdown.md", guide.id);
  await add("bao-mat.md", project.id);
  await add("kien-truc.md", project.id);
  // Last, so it tops the "recently updated" list.
  await add("bat-dau.md", null);

  await createShare({
    kind: "doc",
    targetId: secret.id,
    expiresAt: new Date(Date.now() + SHARE_DAYS * 86_400_000).toISOString(),
    maxViews: null,
    label: "Link mẫu",
  });
}
````

- [ ] **Step 5: Gọi seed khi khởi động**

`src/instrumentation.ts`:

````ts
/** Runs once per server start, before the first request. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { env } = await import("@/config/env");
  if (!env.DEMO_MODE) return;
  const { resetDemoData } = await import("@/services/demo/seed");
  await resetDemoData();
  console.info("[demo] sample data restored");
}
````

- [ ] **Step 6: Đưa `demo/` vào gói deploy**

Trong `scripts/deploy/build.sh`, ngay trước dòng `# Never ship local secrets or local data`:

```bash
# Sample docs, read at startup when DEMO_MODE=true (src/services/demo/seed.ts).
cp -R demo "$PKG/demo"
```

- [ ] **Step 7: Thêm vào `README.md`**, sau mục "Run it"

```markdown
## Public demo

`DEMO_MODE=true` opens the admin to everyone, caps storage, and **wipes `DATA_DIR` and restores the sample docs in `demo/` on every start**. It refuses to wipe a folder it did not create. Never set it on a site with real documents. Setup: [docs/deploy.md](docs/deploy.md).
```

- [ ] **Step 8: Chạy toàn bộ kiểm tra và build**

```bash
npm run check
./scripts/deploy/build.sh
ls deploy-pkg
```
Expected: PASS. `deploy-pkg` chỉ có `demo node_modules package.json public server.js` (và `.next`). Nếu thấy `src/` hay `scripts/`, chú thích `turbopackIgnore` đã bị mất.

- [ ] **Step 9: Thử bản đóng gói bằng trình duyệt**

```bash
cd deploy-pkg
DEMO_MODE=true ADMIN_PASSWORD=local-demo-password HOSTNAME=127.0.0.1 PORT=3911 DATA_DIR=../.next/demo-data node server.js
```
Mở `http://localhost:3911` và kiểm tra:
1. Trang chủ có thanh thông báo, bài "Bắt đầu từ đây" đứng đầu.
2. Bấm nút vào nhanh, tới được trang quản lý. Trình duyệt chặn cookie `secure` trên `http` thì kiểm tra bước này bằng `npm run dev` với `DEMO_MODE=true` và `DATA_DIR=.next/demo-dev`.
3. Thử ở bề ngang điện thoại (390 px), sáng và tối: thanh thông báo không che nút, sidebar quản lý không vỡ.
4. Thư mục "Riêng tư" mở bằng `demo1234`; link mẫu trong "Chia sẻ" mở được ở cửa sổ ẩn danh.
5. Lưu ở trang SEO thì báo "Bản demo không cho sửa mục này."
6. Tạo một bài, dừng rồi chạy lại server: bài đó biến mất.

- [ ] **Step 10: Commit**

```bash
git add demo src/services/demo src/instrumentation.ts test/services/demo-seed.test.ts scripts/deploy/build.sh README.md
git commit -m "feat: restore sample library on every start of the demo"
```

---

### Task 4: Công cụ deploy cho bản thứ hai

**Files:**
- Create: `scripts/deploy/markvault-demo.service`, `scripts/deploy/deploy.demo.env.example`
- Modify: `scripts/deploy/lib.sh`, `docs/deploy.md`

**Interfaces:**
- Consumes: `demo/` trong gói deploy (Task 3)
- Produces: `DEPLOY_TARGET=demo` dùng được với `deploy.sh`, `rollback.sh`, `setup-server.sh`

- [ ] **Step 1: Cho `lib.sh` chọn file cấu hình.** Thay dòng `DEPLOY_ENV="$ROOT/scripts/deploy/deploy.env"` bằng:

```bash
# DEPLOY_TARGET=demo reads deploy.demo.env instead of deploy.env.
DEPLOY_ENV="$ROOT/scripts/deploy/deploy${DEPLOY_TARGET:+.$DEPLOY_TARGET}.env"
```

- [ ] **Step 2: Kiểm tra `deploy.demo.env` đã được bỏ qua** (`.gitignore` có `scripts/deploy/*.env`)

Run: `git check-ignore scripts/deploy/deploy.demo.env`
Expected: in ra đúng đường dẫn đó

- [ ] **Step 3: Tạo `scripts/deploy/deploy.demo.env.example`**

```bash
# Copy to scripts/deploy/deploy.demo.env (gitignored). Used with DEPLOY_TARGET=demo.
VPS_HOST=203.0.113.10
VPS_USER=deploy
VPS_PORT=22
ADMIN_USER=
SSH_KEY=
APP_DIR=/var/www/markvault-demo
HEALTH_URL=https://markvault-demo.pchiendev.id.vn/
KEEP_RELEASES=2
```

- [ ] **Step 4: Tạo `scripts/deploy/markvault-demo.service`**

```ini
# systemd unit for the public demo (docs/deploy.md). Every start wipes and
# re-seeds its data, so the nightly reset is just a restart from cron.
[Unit]
Description=MarkVault demo
After=network.target

[Service]
Type=simple
User=deploy
Group=deploy
WorkingDirectory=/var/www/markvault-demo/current
ExecStart=/usr/bin/node --max-old-space-size=128 --env-file=/var/www/markvault-demo/shared/.env server.js
Environment=NODE_ENV=production
Environment=HOSTNAME=127.0.0.1
Restart=always
RestartSec=3
# Smaller than the real app: under memory pressure the demo should suffer first.
MemoryHigh=160M
MemoryMax=250M
OOMScoreAdjust=500
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

- [ ] **Step 5: Thêm mục "Bản demo" vào `docs/deploy.md`**, ngay trước "## Vận hành", gồm đúng các lệnh ở Task 5 và lệnh deploy hằng ngày:

```bash
./scripts/deploy/deploy.sh --check                          # bản chính
DEPLOY_TARGET=demo ./scripts/deploy/deploy.sh --skip-build  # demo, dùng lại gói vừa build
```

- [ ] **Step 6: Kiểm tra chọn đúng file**

```bash
bash -n scripts/deploy/lib.sh
for t in "" demo; do DEPLOY_TARGET=$t; echo "deploy${DEPLOY_TARGET:+.$DEPLOY_TARGET}.env"; done
```
Expected: `deploy.env` rồi `deploy.demo.env`

- [ ] **Step 7: Commit**

```bash
git add scripts/deploy docs/deploy.md
git commit -m "chore: deploy the public demo as a second service"
```

---

### Task 5: Đưa lên VPS

Chủ repo thực hiện hoặc duyệt từng bước, vì VPS đang chạy tài liệu thật.

- [ ] **Step 1: Kiểm tra RAM trước (điểm dừng)**

```bash
free -h
systemctl status markvault latex-studio --no-pager | grep -E 'service|Memory'
```
Demo dùng khoảng 170 MB khi đo trên Windows; Linux có thể khác. Nếu `available` dưới 200 MB lúc máy rảnh thì **dừng lại**: nâng VPS lên 2 GB hoặc đặt demo ở máy khác.

- [ ] **Step 2: Sao lưu bản chính** (máy local)

```bash
ssh deploy@<VPS_HOST> "tar -czf - -C /var/www/markvault/shared data" > "markvault-data-$(date +%Y%m%d).tar.gz"
tar -tzf markvault-data-*.tar.gz | head
```

- [ ] **Step 3: DNS.** Tạo bản ghi A `markvault-demo.pchiendev.id.vn` trỏ về IP của VPS. Kiểm tra: `nslookup markvault-demo.pchiendev.id.vn`

- [ ] **Step 4: Cổng và `.env`** (VPS, user `<admin>`)

```bash
cat /var/www/PORTS.md; sudo ss -Hltn 'sport = :3003'     # phải trống; bận thì chọn cổng khác và sửa cả nginx
sudo mkdir -p /var/www/markvault-demo/{releases,shared/data}
echo '| markvault-demo | 3003 | markvault-demo.pchiendev.id.vn |' | sudo tee -a /var/www/PORTS.md
sudo tee /var/www/markvault-demo/shared/.env > /dev/null <<EOF
PORT=3003
SITE_URL=https://markvault-demo.pchiendev.id.vn
ADMIN_PASSWORD=$(openssl rand -base64 24)
DATA_DIR=/var/www/markvault-demo/shared/data
MAX_UPLOAD_MB=2
DEMO_MODE=true
EOF
```

- [ ] **Step 5: Service** (máy local)

```bash
cp scripts/deploy/deploy.demo.env.example scripts/deploy/deploy.demo.env   # rồi điền VPS_HOST, ADMIN_USER
DEPLOY_TARGET=demo ./scripts/deploy/setup-server.sh
```

- [ ] **Step 6: Chứng chỉ và Nginx** (VPS)

```bash
sudo tee /etc/nginx/sites-available/markvault-demo > /dev/null <<'EOF'
server {
    listen 80; listen [::]:80;
    server_name markvault-demo.pchiendev.id.vn;
    location /.well-known/acme-challenge/ { root /var/www/letsencrypt; }
    location / { return 301 https://$host$request_uri; }
}
EOF
sudo ln -sf /etc/nginx/sites-available/markvault-demo /etc/nginx/sites-enabled/markvault-demo
sudo nginx -t && sudo systemctl reload nginx
sudo certbot certonly --webroot -w /var/www/letsencrypt -d markvault-demo.pchiendev.id.vn --deploy-hook "systemctl reload nginx"

sudo tee -a /etc/nginx/sites-available/markvault-demo > /dev/null <<'EOF'

server {
    listen 443 ssl http2; listen [::]:443 ssl http2;
    server_name markvault-demo.pchiendev.id.vn;

    ssl_certificate     /etc/letsencrypt/live/markvault-demo.pchiendev.id.vn/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/markvault-demo.pchiendev.id.vn/privkey.pem;
    include snippets/ssl-params.conf;

    client_max_body_size 3m;

    location ~ ^/api/(auth/(login|demo)|folders/[^/]+/unlock)$ {
        limit_req zone=auth burst=5 nodelay;
        proxy_pass http://127.0.0.1:3003;
        include snippets/proxy-app.conf;
    }

    location / {
        proxy_pass http://127.0.0.1:3003;
        include snippets/proxy-app.conf;
    }
}
EOF
sudo nginx -t && sudo systemctl reload nginx
```

- [ ] **Step 7: Deploy** (máy local)

```bash
./scripts/deploy/build.sh --check
DEPLOY_TARGET=demo ./scripts/deploy/deploy.sh --skip-build
```
Expected: `App is up.` và `HTTP 200`. Bản chính chưa đổi gì ở bước này.

- [ ] **Step 8: Reset lúc 4:00 giờ Việt Nam** (VPS)

```bash
timedatectl | grep 'Time zone'
```
Múi giờ là `Asia/Ho_Chi_Minh` thì dùng lệnh dưới; là UTC thì thay `0 4` bằng `0 21`.
```bash
echo '0 4 * * * root /usr/bin/systemctl restart markvault-demo' | sudo tee /etc/cron.d/markvault-demo
```

- [ ] **Step 9: Nghiệm thu**

```bash
D=https://markvault-demo.pchiendev.id.vn; M=https://markvault.pchiendev.id.vn
curl -s $D/robots.txt                                             # Disallow: /
curl -s -o /dev/null -w '%{http_code}\n' -X POST $D/api/auth/demo   # 200
curl -s -o /dev/null -w '%{http_code}\n' -X POST $M/api/auth/demo   # 404
ssh deploy@<VPS_HOST> 'sudo -n systemctl restart markvault-demo; sleep 5; journalctl -u markvault-demo -n 5 --no-pager; systemctl status markvault markvault-demo --no-pager | grep -E "service|Memory"'
```
Log phải có `[demo] sample data restored`. Mở bản chính và xác nhận tài liệu thật còn nguyên. Đi hết 5 bước trong bài "Bắt đầu từ đây" bằng điện thoại.

- [ ] **Step 10: Sáng hôm sau** xem `journalctl -u markvault-demo --since 03:55 --until 04:05` để chắc cron đã chạy.

**Gỡ demo nếu cần:** `sudo systemctl disable --now markvault-demo`, xóa file cron và site nginx. Bản chính không bị ảnh hưởng.
