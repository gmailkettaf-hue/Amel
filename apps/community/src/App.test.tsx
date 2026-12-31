import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { api, restoreSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", async () => ({
  ...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),
  api: vi.fn(),
  restoreSession: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

afterEach(() => cleanup());

describe("Community session recovery", () => {
  it("shows a clear sign-in recovery message when session restoration fails", async () => {
    vi.mocked(restoreSession).mockRejectedValue(new TypeError("private refresh details"));
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    render(<App />);
    expect(await screen.findByText("انتهت الجلسة. أعد تسجيل الدخول من بوابة أمال.")).toBeTruthy();
    expect(warning).toHaveBeenCalledWith("AMAL Community session restoration failed:", "TypeError");
    expect(warning).not.toHaveBeenCalledWith(expect.anything(), expect.stringContaining("private refresh details"));
    expect(api).not.toHaveBeenCalled();
  });
});
