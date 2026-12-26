import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { api, restoreSession, type AmalSession } from "@amal/ui";
import ArtisanProfilePage from "./ArtisanProfilePage";

vi.mock("@amal/ui", () => ({
  api: vi.fn(),
  isStaleSessionRequest: vi.fn(() => false),
  restoreSession: vi.fn(),
}));

const session: AmalSession = {
  accessToken: "access",
  refreshToken: "refresh",
  tokenType: "Bearer",
  expiresIn: 900,
  user: { id: "customer-1", phone: "0550000000", displayName: "زبون", roles: ["customer"] },
};

function renderProfile() {
  return render(
    <MemoryRouter initialEntries={["/artisans/directory-310-001"]}>
      <Routes>
        <Route path="/artisans/:artisanId" element={<ArtisanProfilePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("public artisan profile page", () => {
  beforeEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.mocked(restoreSession).mockResolvedValue(null);
    vi.mocked(api).mockImplementation(async (path) => {
      if (String(path).endsWith("/profile")) {
        return {
          artisan: {
            user_id: "directory-310-001",
            display_name: "أحمد",
            bio: "أعمال الدهان",
            commune: "سطيف",
            years_experience: 8,
            is_available: 1,
            is_showcase: 0,
          },
          offerings: [{
            offering_id: "offering-1",
            title: "دهان المنازل",
            description: "دهان داخلي وخارجي",
            price_min: 1000,
            price_max: 2000,
            price_type: "fixed",
          }],
        } as never;
      }
      if (String(path) === "/api/v1/conversations/direct") return { id: "conversation-1" } as never;
      return {} as never;
    });
  });

  it("loads artisan details, services and the static portfolio gallery", async () => {
    renderProfile();
    expect(await screen.findByRole("heading", { name: "أحمد" })).toBeTruthy();
    expect(screen.getByText("دهان المنازل")).toBeTruthy();
    expect(screen.getByText("15 صورة · فيديو واحد")).toBeTruthy();
    expect(screen.getAllByRole("img", { name: /عمل للحرفي/ })).toHaveLength(15);
    expect(screen.getByText("فيديو من أعمال الحرفي")).toBeTruthy();
  });

  it("asks signed-out visitors to sign in before starting a conversation", async () => {
    renderProfile();
    await screen.findByRole("heading", { name: "أحمد" });
    fireEvent.click(screen.getByRole("button", { name: "تواصل مع الحرفي مباشرة" }));
    expect(await screen.findByText(/سجّل الدخول أولاً/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "الانتقال لتسجيل الدخول" }).getAttribute("href")).toBe("/#account");
  });

  it("creates a direct conversation for an authenticated customer", async () => {
    vi.mocked(restoreSession).mockResolvedValue(session);
    renderProfile();
    await screen.findByRole("heading", { name: "أحمد" });
    fireEvent.click(screen.getByRole("button", { name: "تواصل مع الحرفي مباشرة" }));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/conversations/direct", {
      method: "POST",
      body: JSON.stringify({ artisanId: "directory-310-001" }),
    }));
    expect(await screen.findByText(/تم إنشاء المحادثة/)).toBeTruthy();
  });
});
