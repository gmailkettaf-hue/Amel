import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, isStaleSessionRequest } from "@amal/ui";
import { useAdminAdvertising } from "./useAdminAdvertising";

vi.mock("@amal/ui", async importOriginal => {
  const actual = await importOriginal<typeof import("@amal/ui")>();
  return { ...actual, api: vi.fn(), isStaleSessionRequest: vi.fn(actual.isStaleSessionRequest) };
});

const campaigns = [
  { id: "campaign-1", name: "حملة", status: "pending", budget_minor: 10000, starts_at: 1700000000000, ends_at: 1800000000000 },
];

function setup() {
  const setBusy = vi.fn();
  const setError = vi.fn();
  const setNotice = vi.fn();
  const reload = vi.fn().mockResolvedValue(undefined);
  const hook = renderHook(() => useAdminAdvertising({ setBusy, setError, setNotice, reload }));
  return { ...hook, setBusy, setError, setNotice, reload };
}

function formEvent(values: Record<string, string>) {
  const form = document.createElement("form");
  for (const [name, value] of Object.entries(values)) {
    const input = document.createElement("input");
    input.name = name;
    input.value = value;
    form.append(input);
  }
  return { form, event: { preventDefault: vi.fn(), currentTarget: form } as unknown as React.FormEvent<HTMLFormElement> };
}

beforeEach(() => {
  vi.mocked(api).mockReset();
  vi.mocked(isStaleSessionRequest).mockReturnValue(false);
});

describe("useAdminAdvertising", () => {
  it("loads pending and managed campaigns", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({ campaigns } as never);
    await act(async () => expect(await state.result.current.loadAdminCampaigns(() => true, vi.fn())).toBe(true));
    expect(state.result.current.pendingCampaigns).toEqual(campaigns);
    expect(state.result.current.managedCampaigns).toEqual(campaigns);
  });

  it("reports partial campaign load errors and continues", async () => {
    const state = setup();
    const partialError = vi.fn();
    vi.mocked(api).mockImplementation(async path => String(path).endsWith("/pending")
      ? Promise.reject(new Error("pending unavailable"))
      : { campaigns } as never);
    await act(async () => expect(await state.result.current.loadAdminCampaigns(() => true, partialError)).toBe(true));
    expect(partialError).toHaveBeenCalledWith("مراجعة الإعلانات");
    expect(state.result.current.pendingCampaigns).toEqual([]);
    expect(state.result.current.managedCampaigns).toEqual(campaigns);
  });

  it("stops stale and obsolete campaign loads", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({ campaigns } as never);
    await act(async () => expect(await state.result.current.loadAdminCampaigns(() => false, vi.fn())).toBe(false));
    expect(api).toHaveBeenCalledTimes(1);
    vi.mocked(api).mockRejectedValue(new Error("expired"));
    vi.mocked(isStaleSessionRequest).mockReturnValue(true);
    const partialError = vi.fn();
    await act(async () => expect(await state.result.current.loadAdminCampaigns(() => true, partialError)).toBe(false));
    expect(partialError).not.toHaveBeenCalled();
  });

  it("approves and rejects campaigns", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.reviewCampaign("campaign-1", "approve"));
    expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns/campaign-1/review", {
      method: "PATCH", body: JSON.stringify({ decision: "approve" }),
    });
    expect(state.setNotice).toHaveBeenLastCalledWith("تم اعتماد الحملة الإعلانية.");
    await act(async () => state.result.current.reviewCampaign("campaign-1", "reject"));
    expect(state.setNotice).toHaveBeenLastCalledWith("تم رفض الحملة الإعلانية.");
    expect(state.reload).toHaveBeenCalledTimes(2);
  });

  it("reports campaign review failures", async () => {
    const state = setup();
    vi.mocked(api).mockRejectedValue("offline");
    await act(async () => state.result.current.reviewCampaign("campaign-1", "approve"));
    expect(state.setError).toHaveBeenLastCalledWith("تعذرت مراجعة الحملة");
  });

  it("creates a campaign using the submitted form values", async () => {
    const state = setup();
    const { form, event } = formEvent({
      name: "حملة جديدة", objective: "awareness", budget: "125.50",
      startsAt: "2026-12-28T10:00", endsAt: "2026-12-30T10:00",
      title: "عنوان", assetId: "asset-1", destinationUrl: "https://example.com",
    });
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.createAdminCampaign(event));
    expect(event.preventDefault).toHaveBeenCalled();
    expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns", {
      method: "POST",
      body: JSON.stringify({
        name: "حملة جديدة", objective: "awareness", budgetMinor: 12550,
        startsAt: new Date("2026-12-28T10:00").getTime(),
        endsAt: new Date("2026-12-30T10:00").getTime(),
        title: "عنوان", assetId: "asset-1", destinationUrl: "https://example.com",
      }),
    });
    expect((form.querySelector("input[name=name]") as HTMLInputElement | null)?.value).toBe("");
    expect(state.setNotice).toHaveBeenCalledWith("تم إنشاء الإعلان واعتماده. لم يُنشر بعد؛ فعّله من قائمة الإعلانات.");
    expect(state.reload).toHaveBeenCalled();
  });

  it("updates a campaign schedule", async () => {
    const state = setup();
    const { event } = formEvent({ startsAt: "2026-12-29T11:00", endsAt: "2026-12-31T11:00" });
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.updateCampaignSchedule(event, "campaign-1"));
    expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns/campaign-1/schedule", {
      method: "PATCH",
      body: JSON.stringify({
        startsAt: new Date("2026-12-29T11:00").getTime(),
        endsAt: new Date("2026-12-31T11:00").getTime(),
      }),
    });
    expect(state.setNotice).toHaveBeenCalledWith("تم تحديث موعد الإعلان.");
  });

  it("activates and pauses campaigns", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.setCampaignActivation("campaign-1", true));
    expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns/campaign-1/activate", { method: "POST" });
    expect(state.setNotice).toHaveBeenLastCalledWith("تم تفعيل الإعلان.");
    await act(async () => state.result.current.setCampaignActivation("campaign-1", false));
    expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns/campaign-1/pause", { method: "POST" });
    expect(state.setNotice).toHaveBeenLastCalledWith("تم إيقاف الإعلان.");
  });

  it("deletes only after confirmation", async () => {
    const state = setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    await act(async () => state.result.current.deleteCampaign("campaign-1"));
    expect(api).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.deleteCampaign("campaign-1"));
    expect(api).toHaveBeenCalledWith("/api/v1/advertising/admin/campaigns/campaign-1", { method: "DELETE" });
    expect(state.setNotice).toHaveBeenCalledWith("تم حذف الإعلان.");
    confirm.mockRestore();
  });

  it("reports schedule, activation, and deletion failures", async () => {
    const state = setup();
    vi.mocked(api).mockRejectedValue(new Error("server error"));
    const { event } = formEvent({ startsAt: "2026-12-29T11:00", endsAt: "2026-12-31T11:00" });
    await act(async () => state.result.current.updateCampaignSchedule(event, "campaign-1"));
    expect(state.setError).toHaveBeenLastCalledWith("server error");
    await act(async () => state.result.current.setCampaignActivation("campaign-1", true));
    expect(state.setError).toHaveBeenLastCalledWith("server error");
    vi.spyOn(window, "confirm").mockReturnValue(true);
    await act(async () => state.result.current.deleteCampaign("campaign-1"));
    expect(state.setError).toHaveBeenLastCalledWith("server error");
  });

  it("clears pending and managed campaign state", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({ campaigns } as never);
    await act(async () => state.result.current.loadAdminCampaigns(() => true, vi.fn()));
    await act(async () => state.result.current.clearAdvertisingState());
    expect(state.result.current.pendingCampaigns).toEqual([]);
    expect(state.result.current.managedCampaigns).toEqual([]);
  });
  it("does not start campaign review after unmount", async () => {
    const state = setup();
    state.unmount();
    await act(async () => state.result.current.reviewCampaign("campaign-1", "approve"));
    expect(api).not.toHaveBeenCalled();
  });

  it("ignores campaign review completion after advertising state is cleared", async () => {
    let resolveReview!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveReview = resolve; }) as never);
    const state = setup();
    let pending!: Promise<void>;
    act(() => { pending = state.result.current.reviewCampaign("campaign-1", "approve"); });
    act(() => { state.result.current.clearAdvertisingState(); });
    await act(async () => { resolveReview({}); await pending; });
    expect(state.setNotice).not.toHaveBeenCalled();
    expect(state.reload).not.toHaveBeenCalled();
  });

});
