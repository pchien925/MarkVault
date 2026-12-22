import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DemoBanner } from "@/components/demo/DemoBanner";
import { env } from "@/config/env";
import { notify } from "@/lib/toast";

const enterButton = () => screen.queryByRole("button", { name: "Dùng thử với quyền quản trị" });

beforeEach(() => {
  env.DEMO_MODE = true;
});
afterEach(() => {
  cleanup();
  env.DEMO_MODE = false;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("DemoBanner", () => {
  it("renders nothing on a normal site", () => {
    env.DEMO_MODE = false;
    const { container } = render(<DemoBanner isAdmin={false} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the notice and the entry button to visitors", () => {
    render(<DemoBanner isAdmin={false} />);
    expect(screen.getByRole("note")).toHaveTextContent("đừng đăng thông tin riêng tư");
    expect(enterButton()).toBeEnabled();
  });

  it("shows only the notice to admins", () => {
    render(<DemoBanner isAdmin />);
    expect(screen.getByRole("note")).toHaveTextContent("đừng đăng thông tin riêng tư");
    expect(enterButton()).toBeNull();
  });
});

describe("DemoLoginButton", () => {
  it("reports a failed login and can be pressed again", async () => {
    const fetch = vi.fn(async () => Response.json({ message: "Không được phép." }, { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    const reported = vi.spyOn(notify, "fromError").mockImplementation(() => "");
    render(<DemoBanner isAdmin={false} />);
    fireEvent.click(enterButton()!);
    expect(enterButton()).toBeDisabled();
    await waitFor(() => expect(reported).toHaveBeenCalledOnce());
    expect(fetch).toHaveBeenCalledWith("/api/auth/demo", expect.objectContaining({ method: "POST" }));
    await waitFor(() => expect(enterButton()).toBeEnabled());
  });
});
