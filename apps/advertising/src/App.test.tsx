import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { api, restoreSession } from "@amal/ui";
import App from "./App";

vi.mock("@amal/ui", () => ({
  getCoreAppUrl: vi.fn(() => "https://amal-core.pages.dev/"),
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
  logout: vi.fn(),
  restoreSession: vi.fn(),
}));

afterEach(() => cleanup());

describe("Advertising session recovery", () => {
  it("shows the session restoration error in the sign-in state", async () => {
    vi.mocked(restoreSession).mockRejectedValue(new Error("refresh unavailable"));
    vi.mocked(api).mockResolvedValue({ campaigns: [], reports: [] } as never);
    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("refresh unavailable");
  });
});
