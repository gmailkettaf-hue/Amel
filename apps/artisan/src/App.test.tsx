import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { api, restoreSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  authenticate: vi.fn(),
  logout: vi.fn(),
  restoreSession: vi.fn(),
}));

beforeEach(() => vi.mocked(restoreSession).mockResolvedValue(null));
afterEach(() => cleanup());

describe("artisan application DOM", () => {
  it("renders the sign-in form and switches to registration", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByRole("heading", { name: "مساحتك المهنية تبدأ هنا." })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "تسجيل حرفي" }));
    expect(screen.getByRole("textbox", { name: "الاسم الكامل" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "إنشاء حساب حرفي" })).toBeTruthy();
  });

  it("shows the registration verification challenge after a successful registration", async () => {
    const user = userEvent.setup();
    vi.mocked(api).mockResolvedValue({ challengeId: "challenge-1", debugCode: "000000" } as never);
    render(<App />);
    await user.click(screen.getByRole("button", { name: "تسجيل حرفي" }));
    await user.type(screen.getByRole("textbox", { name: "الاسم الكامل" }), "حرفي تجريبي");
    await user.type(screen.getByPlaceholderText("05xxxxxxxx"), "0550000000");
    await user.type(screen.getByLabelText("كلمة المرور"), "password12345");
    await user.click(screen.getByRole("button", { name: "إنشاء حساب حرفي" }));
    expect(await screen.findByText("أدخل رمز التحقق لإكمال التسجيل.")).toBeTruthy();
    expect(screen.getByText("رمز التجربة: 000000")).toBeTruthy();
  });
});
