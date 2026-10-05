"use client";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ExternalLink, ImageOff, Loader2, Save, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label, inputClass } from "@/components/ui/input";
import { api } from "@/lib/http";
import { cn } from "@/lib/cn";
import type { SeoSettingsInput } from "@/services/settings/seo.schema";
import type { SeoSettings } from "@/services/settings/seo.store";
import { PageHeader } from "./PageHeader";
import { queryKeys, useSeoSettings } from "./queries";

/** Roughly what Google shows before cutting the snippet off. */
const DESCRIPTION_HINT = 160;

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="space-y-4 rounded-lg border p-4 sm:p-5">
      <div>
        <h2 className="font-semibold">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint: string;
  disabled?: boolean;
}) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3", disabled && "cursor-not-allowed opacity-50")}>
      <input
        type="checkbox"
        className="mt-1 size-4 accent-primary"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="text-sm font-medium">{label}</span>
        <span className="block text-sm text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}

/** A rough Google result, so the admin sees how title and description read. */
function SearchPreview({ siteUrl, title, description }: { siteUrl: string; title: string; description: string }) {
  return (
    <div className="space-y-0.5 rounded-md bg-muted/50 p-3">
      <p className="truncate text-xs text-muted-foreground">{siteUrl.replace(/^https?:\/\//, "")}</p>
      <p className="truncate text-lg text-blue-700 dark:text-blue-400">{title || "—"}</p>
      <p className="line-clamp-2 text-sm text-muted-foreground">{description || "Chưa có mô tả."}</p>
    </div>
  );
}

/**
 * The share image as one clickable frame: click to upload (or replace), the
 * X in the corner to delete. Both save straight away.
 */
function OgImagePicker({
  image,
  busy,
  onPick,
  onRemove,
}: {
  image: string | null;
  busy: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  return (
    <div className="group relative w-full max-w-md">
      <button
        type="button"
        disabled={busy}
        onClick={() => fileInput.current?.click()}
        aria-label={image ? "Đổi ảnh chia sẻ" : "Tải ảnh chia sẻ lên"}
        className={cn(
          "relative block aspect-[1200/630] w-full cursor-pointer overflow-hidden rounded-md border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-wait",
          !image && "border-dashed bg-muted/30 transition-colors hover:bg-muted/60",
        )}
      >
        {image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded image of unknown size */}
            <img src={image} alt="Ảnh chia sẻ" className="size-full object-cover" />
            <span className="absolute inset-0 grid place-items-center bg-black/40 text-sm font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
              Bấm để đổi ảnh
            </span>
          </>
        ) : (
          <span className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
            <ImageOff className="size-10" strokeWidth={1.5} />
            <span className="text-sm">Chưa có ảnh · Bấm để tải lên</span>
          </span>
        )}
        {busy && (
          <span className="absolute inset-0 grid place-items-center bg-background/60">
            <Loader2 className="size-6 animate-spin" />
          </span>
        )}
      </button>
      {image && !busy && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Xoá ảnh"
          title="Xoá ảnh"
          className="absolute right-2 top-2 grid size-8 cursor-pointer place-items-center rounded-full bg-black/60 text-white opacity-0 transition-opacity hover:bg-black/80 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-hover:opacity-100 [@media(hover:none)]:opacity-100"
        >
          <X className="size-4" />
        </button>
      )}
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onPick(file);
        }}
      />
    </div>
  );
}

function Form({ initial, siteUrl }: { initial: SeoSettings; siteUrl: string }) {
  const client = useQueryClient();
  const [form, setForm] = useState<SeoSettingsInput>(initial);
  const [keywords, setKeywords] = useState(initial.keywords.join(", "));
  const [ogImage, setOgImage] = useState(initial.ogImage);
  const [imageBusy, setImageBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const set = <K extends keyof SeoSettingsInput>(key: K, value: SeoSettingsInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  /** Upload or delete the share image; the server saves it, so only the cache needs the result. */
  async function changeImage(request: () => Promise<SeoSettings>) {
    setImageBusy(true);
    setMessage(null);
    try {
      const saved = await request();
      setOgImage(saved.ogImage);
      client.setQueryData<SeoSettings>(queryKeys.seo, (old) => (old ? { ...old, ogImage: saved.ogImage } : saved));
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setImageBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    const body: SeoSettingsInput = {
      ...form,
      keywords: keywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean),
    };
    try {
      const saved = await api<SeoSettings>("/api/settings/seo", { method: "PUT", json: body });
      client.setQueryData(queryKeys.seo, saved);
      setMessage({ kind: "ok", text: "Đã lưu cài đặt SEO." });
    } catch (err) {
      setMessage({ kind: "error", text: err instanceof Error ? err.message : String(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="max-w-3xl space-y-4">
      {message && (
        <p className={cn("text-sm", message.kind === "error" ? "text-destructive" : "text-muted-foreground")}>
          {message.text}
        </p>
      )}

      <Section title="Thông tin chung" hint="Dùng cho thẻ title, meta description và khi chia sẻ link.">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="seo-site-name">Tên website</Label>
            <Input
              id="seo-site-name"
              value={form.siteName}
              onChange={(e) => set("siteName", e.target.value)}
              maxLength={80}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="seo-template">Mẫu tiêu đề trang</Label>
            <Input
              id="seo-template"
              value={form.titleTemplate}
              onChange={(e) => set("titleTemplate", e.target.value)}
              maxLength={120}
              required
            />
            <p className="text-xs text-muted-foreground">
              <code>%s</code> là tiêu đề của từng trang, vd <code>%s · {form.siteName || "MarkVault"}</code>.
            </p>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="seo-description">Mô tả</Label>
          <textarea
            id="seo-description"
            className={cn(inputClass, "h-auto min-h-20 resize-y")}
            rows={3}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            maxLength={300}
          />
          <p
            className={cn(
              "text-xs",
              form.description.length > DESCRIPTION_HINT ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground",
            )}
          >
            {form.description.length}/{DESCRIPTION_HINT} ký tự — dài hơn sẽ bị cắt trên kết quả tìm kiếm.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="seo-keywords">Từ khoá</Label>
            <Input
              id="seo-keywords"
              value={keywords}
              onChange={(e) => setKeywords(e.target.value)}
              placeholder="markdown, tài liệu, ghi chú"
            />
            <p className="text-xs text-muted-foreground">Cách nhau bằng dấu phẩy, tối đa 20.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="seo-twitter">Tài khoản X (Twitter)</Label>
            <Input
              id="seo-twitter"
              value={form.twitterHandle}
              onChange={(e) => set("twitterHandle", e.target.value)}
              placeholder="@markvault"
              maxLength={16}
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Xem trước trên Google</p>
          <SearchPreview siteUrl={siteUrl} title={form.siteName} description={form.description} />
        </div>
      </Section>

      <Section
        title="Ảnh chia sẻ"
        hint="Hiện khi gửi link qua Facebook, Zalo, X… Nên dùng ảnh 1200×630. Ảnh được lưu ngay khi tải lên hoặc xoá."
      >
        <OgImagePicker
          image={ogImage}
          busy={imageBusy}
          onPick={(file) => changeImage(() => {
            const body = new FormData();
            body.set("file", file);
            return api<SeoSettings>("/api/settings/seo/og-image", { method: "POST", body });
          })}
          onRemove={() => changeImage(() => api<SeoSettings>("/api/settings/seo/og-image", { method: "DELETE" }))}
        />
      </Section>

      <Section title="Lập chỉ mục" hint="Điều khiển robots.txt, sitemap.xml và thẻ noindex.">
        <Toggle
          checked={form.allowIndexing}
          onChange={(v) => set("allowIndexing", v)}
          label="Cho phép công cụ tìm kiếm index website"
          hint="Tắt khi site chưa sẵn sàng: mọi trang gắn noindex và robots.txt chặn toàn bộ. Nội dung riêng tư luôn bị chặn."
        />
        <Toggle
          checked={form.sitemapEnabled}
          onChange={(v) => set("sitemapEnabled", v)}
          disabled={!form.allowIndexing}
          label="Tạo sitemap.xml"
          hint="Liệt kê các thư mục và tài liệu công khai để Google tìm thấy nhanh hơn."
        />
        <div className="flex flex-wrap gap-2">
          {["/robots.txt", "/sitemap.xml"].map((href) => (
            <Button key={href} variant="link" size="sm" className="h-auto px-0" asChild>
              <a href={href} target="_blank" rel="noreferrer">
                {href} <ExternalLink />
              </a>
            </Button>
          ))}
        </div>
      </Section>

      <div className="flex justify-end">
        <Button type="submit" disabled={saving || imageBusy}>
          {saving ? <Loader2 className="animate-spin" /> : <Save />}
          Lưu
        </Button>
      </div>
    </form>
  );
}

export function SeoSettingsForm({ siteUrl }: { siteUrl: string }) {
  const settings = useSeoSettings();
  return (
    <>
      <PageHeader title="SEO" />
      {settings.isPending ? (
        <div className="grid place-items-center py-20 text-muted-foreground">
          <Loader2 className="size-6 animate-spin" />
        </div>
      ) : settings.isError ? (
        <p className="text-sm text-destructive">{settings.error.message}</p>
      ) : (
        <Form initial={settings.data} siteUrl={siteUrl} />
      )}
    </>
  );
}
