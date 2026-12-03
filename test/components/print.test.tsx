import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PrintButton, preparePrint } from "@/components/markdown/ReaderControls";

const root = document.documentElement;

afterEach(() => {
  cleanup();
  document.title = "";
  root.className = "";
  delete root.dataset.theme;
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("preparePrint", () => {
  it("sets the doc title and a light theme, then undoes both", () => {
    document.title = "MarkVault";
    root.classList.add("dark");
    root.dataset.theme = "sepia";

    const undo = preparePrint("Ghi chú Next.js");
    expect(document.title).toBe("Ghi chú Next.js");
    expect(root.classList.contains("dark")).toBe(false);
    expect(root.dataset.theme).toBeUndefined();

    undo();
    expect(document.title).toBe("MarkVault");
    expect(root.classList.contains("dark")).toBe(true);
    expect(root.dataset.theme).toBe("sepia");
  });

  it("opens collapsed details for print and closes them after", () => {
    document.body.innerHTML = `<div class="markdown-body"><details id="a"></details><details id="b" open></details></div>`;
    const a = document.getElementById("a") as HTMLDetailsElement;
    const b = document.getElementById("b") as HTMLDetailsElement;
    const undo = preparePrint("x");
    expect(a.open).toBe(true);
    undo();
    expect(a.open).toBe(false);
    expect(b.open).toBe(true);
  });
});

describe("PrintButton", () => {
  it("opens the print dialog", async () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<PrintButton title="Doc" />);
    fireEvent.click(screen.getByRole("button", { name: "Xuất PDF" }));
    await waitFor(() => expect(print).toHaveBeenCalledOnce());
  });

  it("readies Ctrl+P too, through beforeprint / afterprint", () => {
    document.title = "MarkVault";
    render(<PrintButton title="Doc" />);
    window.dispatchEvent(new Event("beforeprint"));
    expect(document.title).toBe("Doc");
    window.dispatchEvent(new Event("afterprint"));
    expect(document.title).toBe("MarkVault");
  });
});
