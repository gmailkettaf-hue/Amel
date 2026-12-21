import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { authenticate, restoreSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  authenticate: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
}));

beforeEach(() => vi.mocked(restoreSession).mockResolvedValue(null));
afterEach(() => cleanup());

describe("admin application DOM", () => {
  it("renders the protected sign-in form", async () => {
    render(<App />);
    expect(await screen.findByRole("heading", { name: "دخول المشرفين." })).toBeTruthy();
    expect(screen.getByLabelText("رقم الهاتف")).toBeTruthy();
    expect(screen.getByLabelText("كلمة المرور")).toBeTruthy();
  });

  it("shows the authentication error after a rejected sign-in", async () => {
    const user = userEvent.setup();
    vi.mocked(authenticate).mockRejectedValue(new Error("بيانات الدخول غير صحيحة"));
    render(<App />);
    await user.type(screen.getByLabelText("رقم الهاتف"), "0550000000");
    await user.type(screen.getByLabelText("كلمة المرور"), "wrong-password");
    await user.click(screen.getByRole("button", { name: "تسجيل الدخول" }));
    expect(await screen.findByText("بيانات الدخول غير صحيحة")).toBeTruthy();
  });
});
