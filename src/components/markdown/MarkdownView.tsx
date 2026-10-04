import ReactMarkdown, { type Components } from "react-markdown";
import rehypeAutolinkHeadings from "rehype-autolink-headings";
import rehypeHighlight from "rehype-highlight";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/cn";

/**
 * Renders markdown to React — no hooks, so it works both as a Server
 * Component (the reading page) and inside the editor's live preview.
 *
 * Raw HTML in the markdown is not rendered (react-markdown's default), which
 * is what keeps an uploaded file from injecting script.
 */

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
};

export function MarkdownView({ content, className }: { content: string; className?: string }) {
  return (
    <div className={cn("markdown-body prose prose-base max-w-none sm:prose-lg dark:prose-invert", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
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
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
