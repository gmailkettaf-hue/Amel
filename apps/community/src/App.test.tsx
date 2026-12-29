import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { api, isStaleSessionRequest, restoreSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  restoreSession: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
}));

afterEach(() => cleanup());

describe("Community session recovery", () => {
  it("shows a clear sign-in recovery message when session restoration fails", async () => {
    vi.mocked(restoreSession).mockRejectedValue(new Error("refresh unavailable"));
    render(<App />);
    expect(await screen.findByText("انتهت الجلسة. أعد تسجيل الدخول من بوابة أمال.")).toBeTruthy();
    expect(api).not.toHaveBeenCalled();
  });
});
