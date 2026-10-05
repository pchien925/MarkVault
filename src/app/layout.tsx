import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro, JetBrains_Mono } from "next/font/google";
import { connection } from "next/server";
import { Toaster } from "@/components/ui/sonner";
import { env } from "@/config/env";
import { QueryProvider } from "@/providers/QueryProvider";
import { getSeoSettings } from "@/services/settings/seo.store";
import "@/styles/globals.css";

const sans = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sans-family",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin", "vietnamese"],
  variable: "--font-mono-family",
  display: "swap",
});

/** Site-wide SEO from the admin's settings; pages override title and robots. */
export async function generateMetadata(): Promise<Metadata> {
  // The settings live in a data file, not the build: never prerender them.
  await connection();
  const seo = await getSeoSettings();
  return {
    metadataBase: new URL(env.SITE_URL),
    applicationName: seo.siteName,
    title: { default: seo.siteName, template: seo.titleTemplate },
    description: seo.description || undefined,
    keywords: seo.keywords.length ? seo.keywords : undefined,
    openGraph: {
      type: "website",
      locale: "vi_VN",
      siteName: seo.siteName,
      description: seo.description || undefined,
      images: seo.ogImage ? [seo.ogImage] : undefined,
    },
    twitter: {
      card: seo.ogImage ? "summary_large_image" : "summary",
      site: seo.twitterHandle || undefined,
      images: seo.ogImage ? [seo.ogImage] : undefined,
    },
    robots: seo.allowIndexing ? undefined : { index: false, follow: false },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets content reach under the notch/home bar; `env(safe-area-inset-*)` keeps it clear.
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfcfb" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1c20" },
  ],
};

/**
 * Sets `.dark` / `data-theme="sepia"` and the reading size before first paint, from what
 * `stores/ui.store.ts` persisted — otherwise a dark-mode reader would see a
 * white flash on every load, and a large-text reader a size jump (CLS).
 */
const bootScript = `(function(){try{var s=JSON.parse(localStorage.getItem("mkv-ui")||"{}").state||{};var t=s.theme||"system";var d=t==="dark"||(t==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.classList.toggle("dark",d);if(t==="sepia")document.documentElement.dataset.theme="sepia";var f=s.fontStep;if(f===-1||f===1||f===2)document.documentElement.dataset.font=String(f);}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className="font-sans">
        <QueryProvider>
          {children}
          <Toaster />
        </QueryProvider>
      </body>
    </html>
  );
}
