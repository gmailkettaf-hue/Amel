import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isStaleSessionRequest } from "@amal/ui";
import { useAdminArtisanManagement } from "./useAdminArtisanManagement";

vi.mock("@amal/ui", async importOriginal => {
  const actual = await importOriginal<typeof import("@amal/ui")>();
  return { ...actual, api: vi.fn(), isStaleSessionRequest: vi.fn(actual.isStaleSessionRequest) };
});

const artisan = {
  userId: "artisan-1", displayName: "حرفي", bio: "نجار", commune: "سطيف",
  yearsExperience: 5, approvalStatus: "pending" as const, createdAt: 1700000000000,
};

function setup() {
  const setBusy = vi.fn();
  const setError = vi.fn();
  const setNotice = vi.fn();
  const reload = vi.fn().mockResolvedValue(undefined);
  const hook = renderHook(() => useAdminArtisanManagement({ setBusy, setError, setNotice, reload }));
  return { ...hook, setBusy, setError, setNotice, reload };
}

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(isStaleSessionRequest).mockReturnValue(false);
});

describe("useAdminArtisanManagement", () => {
  it("loads the artisan review queue", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({ items: [artisan] } as never);
    await act(async () => state.result.current.loadAdminArtisans(() => true, vi.fn()));
    expect(state.result.current.artisanReviewQueue).toEqual([artisan]);
  });

  it("ignores obsolete and stale-session artisan loads", async () => {
    const state = setup();
    const partialError = vi.fn();
    vi.mocked(api).mockResolvedValue({ items: [artisan] } as never);
    await act(async () => state.result.current.loadAdminArtisans(() => false, partialError));
    expect(state.result.current.artisanReviewQueue).toEqual([]);
    vi.mocked(api).mockRejectedValue(new Error("expired"));
    vi.mocked(isStaleSessionRequest).mockReturnValue(true);
    await act(async () => state.result.current.loadAdminArtisans(() => true, partialError));
    expect(partialError).not.toHaveBeenCalled();
  });

  it("reports a partial error when the artisan queue cannot load", async () => {
    const state = setup();
    const partialError = vi.fn();
    vi.mocked(api).mockRejectedValue(new Error("queue unavailable"));
    await act(async () => state.result.current.loadAdminArtisans(() => true, partialError));
    expect(state.result.current.artisanReviewQueue).toEqual([]);
    expect(partialError).toHaveBeenCalledWith("مراجعة ملفات الحرفيين");
  });

  it("creates an artisan profile with an initial offering and refreshes", async () => {
    const state = setup();
    await act(async () => {
      state.result.current.setNewArtisanName("حرفي");
      state.result.current.setNewArtisanBio("نجار");
      state.result.current.setNewArtisanCommune("سطيف");
      state.result.current.setNewArtisanAddress("وسط المدينة");
      state.result.current.setNewArtisanYears("5");
      state.result.current.setNewArtisanCategory("cat-1");
      state.result.current.setNewArtisanService("أثاث");
      state.result.current.setNewArtisanDescription("تفصيل أثاث");
    });
    vi.mocked(api).mockResolvedValue({} as never);
    const event = { preventDefault: vi.fn() };
    await act(async () => state.result.current.createAdminArtisan(event));
    expect(api).toHaveBeenCalledWith("/api/v1/admin/artisans", {
      method: "POST",
      body: JSON.stringify({
        displayName: "حرفي", bio: "نجار", commune: "سطيف", addressText: "وسط المدينة",
        yearsExperience: 5,
        initialOffering: { categoryId: "cat-1", title: "أثاث", description: "تفصيل أثاث", priceType: "quote" },
      }),
    });
    expect(state.result.current.newArtisanName).toBe("");
    expect(state.setNotice).toHaveBeenCalledWith("تم إنشاء ملف الحرفي ومعرّفه الداخلي. الملف بانتظار الاعتماد.");
    expect(state.reload).toHaveBeenCalled();
  });

  it("creates an artisan profile with a Firebase login email but no legacy password", async () => {
    const state = setup();
    await act(async () => {
      state.result.current.setNewArtisanName("حرفي");
      state.result.current.setNewArtisanEmail("Artisan@Example.com");
      state.result.current.setNewArtisanCommune("سطيف");
    });
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.createAdminArtisan({ preventDefault: vi.fn() }));
    expect(api).toHaveBeenCalledWith("/api/v1/admin/artisans", {
      method: "POST",
      body: JSON.stringify({
        displayName: "حرفي",
        email: "artisan@example.com",
        bio: null,
        commune: "سطيف",
        addressText: null,
        yearsExperience: 0,
      }),
    });
  });

  it("links an existing directory artisan to a Firebase email after admin verification", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.setArtisanLoginEmail("directory-310-001", "Craft@Example.com"));
    await act(async () => state.result.current.linkArtisanLoginEmail("directory-310-001"));
    expect(api).toHaveBeenCalledWith("/api/v1/admin/artisans/directory-310-001/login-email", {
      method: "PATCH",
      body: JSON.stringify({ email: "craft@example.com" }),
    });
    expect(state.result.current.artisanLoginEmails["directory-310-001"]).toBe("");
    expect(state.setNotice).toHaveBeenCalledWith(expect.stringContaining("Firebase"));
  });

  it("creates a profile without optional offering and handles failures", async () => {
    const state = setup();
    vi.mocked(api).mockRejectedValue(new Error("create failed"));
    const event = { preventDefault: vi.fn() };
    await act(async () => state.result.current.createAdminArtisan(event));
    expect(state.setError).toHaveBeenCalledWith("create failed");
    expect(state.setBusy).toHaveBeenLastCalledWith(false);
  });

  it("deletes an artisan only after confirmation", async () => {
    const state = setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await act(async () => state.result.current.deleteAdminArtisan("artisan-1"));
    expect(api).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.deleteAdminArtisan("artisan-1"));
    expect(api).toHaveBeenCalledWith("/api/v1/admin/artisans/artisan-1", { method: "DELETE" });
    expect(state.setNotice).toHaveBeenCalledWith("تمت إزالة الحرفي من الدليل.");
    expect(state.reload).toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("reports artisan deletion failures", async () => {
    const state = setup();
    vi.spyOn(window, "confirm").mockReturnValue(true);
    vi.mocked(api).mockRejectedValue(new Error("delete failed"));
    await act(async () => state.result.current.deleteAdminArtisan("artisan-1"));
    expect(state.setError).toHaveBeenCalledWith("delete failed");
  });

  it("approves and rejects artisan profiles with the rejection reason", async () => {
    const state = setup();
    await act(async () => state.result.current.setArtisanReviewReason("استكمال الوثائق"));
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.reviewArtisan("artisan-1", "approve"));
    expect(api).toHaveBeenCalledWith("/api/v1/admin/artisans/artisan-1/review", {
      method: "PATCH", body: JSON.stringify({ decision: "approve", reason: undefined }),
    });
    await act(async () => state.result.current.setArtisanReviewReason("استكمال الوثائق"));
    await act(async () => state.result.current.reviewArtisan("artisan-1", "reject"));
    expect(api).toHaveBeenLastCalledWith("/api/v1/admin/artisans/artisan-1/review", {
      method: "PATCH", body: JSON.stringify({ decision: "reject", reason: "استكمال الوثائق" }),
    });
    expect(state.result.current.artisanReviewReason).toBe("");
    expect(state.reload).toHaveBeenCalledTimes(2);
  });

  it("handles artisan review failures and clears all artisan state", async () => {
    const state = setup();
    await act(async () => {
      state.result.current.setArtisanReviewReason("سبب");
      state.result.current.setNewArtisanName("اسم");
      state.result.current.setNewArtisanEmail("email@example.com");
      state.result.current.setArtisanLoginEmail("directory-310-001", "craft@example.com");
      state.result.current.setNewArtisanBio("نبذة");
      state.result.current.setNewArtisanCommune("بلدية");
      state.result.current.setNewArtisanAddress("عنوان");
      state.result.current.setNewArtisanYears("3");
      state.result.current.setNewArtisanCategory("cat");
      state.result.current.setNewArtisanService("خدمة");
      state.result.current.setNewArtisanDescription("وصف");
    });
    vi.mocked(api).mockRejectedValue("offline");
    await act(async () => state.result.current.reviewArtisan("artisan-1", "reject"));
    expect(state.setError).toHaveBeenCalledWith("تعذرت مراجعة ملف الحرفي");
    await act(async () => state.result.current.clearArtisanState());
    expect(state.result.current.artisanReviewQueue).toEqual([]);
    expect(state.result.current.artisanReviewReason).toBe("");
    expect(state.result.current.newArtisanName).toBe("");
    expect(state.result.current.newArtisanEmail).toBe("");
    expect(state.result.current.artisanLoginEmails).toEqual({});
    expect(state.result.current.newArtisanBio).toBe("");
    expect(state.result.current.newArtisanCommune).toBe("");
    expect(state.result.current.newArtisanAddress).toBe("");
    expect(state.result.current.newArtisanYears).toBe("0");
    expect(state.result.current.newArtisanCategory).toBe("");
    expect(state.result.current.newArtisanService).toBe("");
    expect(state.result.current.newArtisanDescription).toBe("");
  });
  it("does not start artisan review after unmount", async () => {
    const state = setup();
    state.unmount();
    await act(async () => state.result.current.reviewArtisan("artisan-1", "approve"));
    expect(api).not.toHaveBeenCalled();
  });

  it("ignores artisan mutation completion after artisan state is cleared", async () => {
    let resolveReview!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveReview = resolve; }) as never);
    const state = setup();
    let pending!: Promise<void>;
    act(() => { pending = state.result.current.reviewArtisan("artisan-1", "approve"); });
    act(() => { state.result.current.clearArtisanState(); });
    await act(async () => { resolveReview({}); await pending; });
    expect(state.setNotice).not.toHaveBeenCalled();
    expect(state.reload).not.toHaveBeenCalled();
  });

});
