"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { notify } from "@/lib/toast";

/** A fenced code block with its language label and a copy button in the corner. */
export function CodeBlock({ lang, children }: { lang?: string; children: React.ReactNode }) {
  const preRef = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(preRef.current?.textContent ?? "");
      setCopied(true);
    } catch {
      notify.error("Không sao chép được.");
    }
  };

  return (
    <div className="code-block">
      <div className="code-toolbar">
        {lang && <span className="code-lang">{lang}</span>}
        <button
          type="button"
          className="code-copy"
          onClick={copy}
          aria-label={copied ? "Đã sao chép" : "Sao chép code"}
          title={copied ? "Đã sao chép" : "Sao chép code"}
        >
          {copied ? <Check /> : <Copy />}
        </button>
      </div>
      <pre ref={preRef}>{children}</pre>
    </div>
  );
}
