import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@amal/ui";
import { useOrganizationWorkspace } from "./useOrganizationWorkspace";

vi.mock("@amal/ui", async () => ({
  ...(await vi.importActual<typeof import("@amal/ui")>("@amal/ui")),
  api: vi.fn(),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

afterEach(() => vi.clearAllMocks());

describe("useOrganizationWorkspace", () => {
  it("does not let an older organization load overwrite the selected workspace", async () => {
    const first = deferred<{ items: Array<{ id: string; name: string; slug: string; status: string; role: string }> }>();
    const orgA = [deferred<{ items: unknown[] }>(), deferred<{ items: unknown[] }>(), deferred<{ items: unknown[] }>()];
    const orgB = [deferred<{ items: unknown[] }>(), deferred<{ items: unknown[] }>(), deferred<{ items: unknown[] }>()];

    vi.mocked(api).mockImplementation(((path: string) => {
      if (path === "/api/v1/organizations") return first.promise as never;
      const target = String(path).includes("/org-a/") ? orgA : orgB;
      const index = String(path).endsWith("/members") ? 0 : String(path).endsWith("/work-orders") ? 1 : 2;
      return target[index].promise as never;
    }) as typeof api);

    const { result } = renderHook(() => useOrganizationWorkspace());
    first.resolve({ items: [
      { id: "org-a", name: "A", slug: "a", status: "active", role: "owner" },
      { id: "org-b", name: "B", slug: "b", status: "active", role: "owner" },
    ] });

    await waitFor(() => expect(vi.mocked(api).mock.calls.filter(([path]) => String(path).includes("/org-a/")).length).toBe(3));

    act(() => result.current.setSelectedId("org-b"));
    await waitFor(() => expect(vi.mocked(api).mock.calls.filter(([path]) => String(path).includes("/org-b/")).length).toBe(3));

    await act(async () => {
      orgB[0].resolve({ items: [{ user_id: "member-b" }] });
      orgB[1].resolve({ items: [{ id: "work-b" }] });
      orgB[2].resolve({ items: [{ id: "invoice-b" }] });
      await Promise.all(orgB.map(item => item.promise));
    });

    expect(result.current.workOrders).toEqual([{ id: "work-b" }]);

    await act(async () => {
      orgA[0].resolve({ items: [{ user_id: "member-a" }] });
      orgA[1].resolve({ items: [{ id: "work-a" }] });
      orgA[2].resolve({ items: [{ id: "invoice-a" }] });
      await Promise.all(orgA.map(item => item.promise));
    });

    expect(result.current.selectedId).toBe("org-b");
    expect(result.current.members).toEqual([{ user_id: "member-b" }]);
    expect(result.current.workOrders).toEqual([{ id: "work-b" }]);
    expect(result.current.invoices).toEqual([{ id: "invoice-b" }]);
  });
  it("does not let a stale organization creation replace the newly selected workspace or clear its draft", async () => {
    const create = deferred<{ id: string }>();
    vi.mocked(api).mockImplementation(((path: string, init?: RequestInit) => {
      if (path === "/api/v1/organizations" && init?.method === "POST") return create.promise as never;
      if (path === "/api/v1/organizations") return Promise.resolve({ items: [
        { id: "org-a", name: "A", slug: "a", status: "active", role: "owner" },
        { id: "org-b", name: "B", slug: "b", status: "active", role: "owner" },
      ] }) as never;
      return Promise.resolve({ items: [] }) as never;
    }) as typeof api);

    const { result } = renderHook(() => useOrganizationWorkspace());
    await waitFor(() => expect(result.current.loading).toBe(false));

    act(() => {
      result.current.setOrganizationName("Initial draft");
      result.current.setOrganizationSlug("initial-draft");
    });
    let pending!: Promise<void>;
    act(() => {
      pending = result.current.createOrganization({ preventDefault: vi.fn() } as never);
    });

    act(() => result.current.setSelectedId("org-b"));
    await waitFor(() => expect(api).toHaveBeenCalledWith("/api/v1/organizations/org-b/members"));
    act(() => {
      result.current.setOrganizationName("Draft for B");
      result.current.setOrganizationSlug("draft-for-b");
    });

    await act(async () => {
      create.resolve({ id: "org-new" });
      await pending;
    });

    expect(result.current.selectedId).toBe("org-b");
    expect(result.current.organizationName).toBe("Draft for B");
    expect(result.current.organizationSlug).toBe("draft-for-b");
    expect(vi.mocked(api).mock.calls.filter(([url, init]) =>
      url === "/api/v1/organizations" && init?.method !== "POST",
    )).toHaveLength(1);
  });

});
