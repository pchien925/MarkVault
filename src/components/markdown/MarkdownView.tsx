import ReactMarkdown, { defaultUrlTransform, type Components } from "react-markdown";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeHighlight from "rehype-highlight";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { Info, Lightbulb, MessageSquareWarning, OctagonAlert, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { CodeBlock } from "./CodeBlock";
import { limitNesting, remarkLimits } from "./limits";
import { remarkCallouts, type CalloutType } from "./remark-callouts";

/**
 * Renders markdown to React — no hooks, so it works both as a Server
 * Component (the reading page) and inside the editor's live preview.
 * Interactive bits (`CodeBlock`) are small Client Components of their own.
 *
 * Raw HTML in the markdown is not rendered (react-markdown's default), which
 * is what keeps an uploaded file from injecting script.
 */

const CALLOUTS: Record<CalloutType, { icon: LucideIcon; label: string }> = {
  note: { icon: Info, label: "Ghi chú" },
  tip: { icon: Lightbulb, label: "Mẹo" },
  important: { icon: MessageSquareWarning, label: "Quan trọng" },
  warning: { icon: TriangleAlert, label: "Cảnh báo" },
  caution: { icon: OctagonAlert, label: "Thận trọng" },
};

type HastNode = { type: string; tagName?: string; properties?: Record<string, unknown>; children?: HastNode[] };

/** `ts` from the `<code class="hljs language-ts">` inside a `<pre>`. */
function langOf(pre: HastNode | undefined): string | undefined {
  const code = pre?.children?.find((c) => c.tagName === "code");
  const classes = code?.properties?.className;
  if (!Array.isArray(classes)) return undefined;
  const lang = classes.find((c): c is string => typeof c === "string" && c.startsWith("language-"));
  return lang?.slice("language-".length);
}

const components: Components = {
  // Wide tables scroll inside their own box instead of the whole page.
  table: ({ node, ...props }) => (
    <div className="table-wrap">
      <table {...props} />
    </div>
  ),
  a: ({ node, href, ...props }) => {
    const external = !!href && /^https?:\/\//.test(href);
    return <a href={href} {...(external && { target: "_blank", rel: "noopener noreferrer" })} {...props} />;
  },
  // eslint-disable-next-line @next/next/no-img-element -- arbitrary sizes from user markdown; next/image needs them known
  img: ({ node, alt, ...props }) => <img alt={alt ?? ""} loading="lazy" decoding="async" {...props} />,
  pre: ({ node, children }) => <CodeBlock lang={langOf(node as HastNode | undefined)}>{children}</CodeBlock>,
  blockquote: ({ node, ...props }) => {
    const type = node?.properties?.dataCallout as CalloutType | undefined;
    const callout = type && CALLOUTS[type];
    if (!callout) return <blockquote {...props} />;
    const Icon = callout.icon;
    return (
      <div className={`callout callout-${type}`} role="note">
        <p className="callout-title">
          <Icon aria-hidden />
          {callout.label}
        </p>
        {props.children}
      </div>
    );
  },
};

const MEDIA_PREFIX = "/api/media/";

/**
 * `mediaBase` re-points uploaded images (`/api/media/<name>`) at another
 * route — the share page serves them through the link's own token.
 */
export function MarkdownView({ content, className, mediaBase }: { content: string; className?: string; mediaBase?: string }) {
  const urlTransform = mediaBase
    ? (url: string) => defaultUrlTransform(url.startsWith(MEDIA_PREFIX) ? mediaBase + url.slice(MEDIA_PREFIX.length) : url)
    : undefined;
  return (
    <div className={cn("markdown-body prose prose-base max-w-none sm:prose-lg dark:prose-invert", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkLimits, remarkCallouts]}
        rehypePlugins={[
          rehypeSlug,
          [
            rehypeAutolinkHeadings,
            {
              behavior: "append",
              properties: { className: ["heading-anchor"], ariaHidden: "true", tabIndex: -1 },
              content: { type: "text", value: "#" },
            },
          ],
          [rehypeHighlight, { detect: false }],
        ]}
        components={components}
        urlTransform={urlTransform}
      >
        {limitNesting(content)}
      </ReactMarkdown>
    </div>
  );
}
