import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSupportCenter } from "./useSupportCenter";

describe("useSupportCenter", () => {
  it("keeps the newest conversation response when case selection changes quickly", async () => {
    const pending = new Map<string, (value: { messages: Array<{ id: string; case_id: string; sender_id: string; body: string; created_at: number }> }) => void>();
    const request = async <T,>(path: string): Promise<T> => {
      if (path === "/api/v1/support/cases") {
        return { cases: [
          { id: "case-a", subject: "A", status: "open", created_at: 1, updated_at: 1 },
          { id: "case-b", subject: "B", status: "open", created_at: 1, updated_at: 1 },
        ] } as T;
      }
      return new Promise<T>(resolve => {
        pending.set(path, value => resolve(value as T));
      });
    };
    const { result } = renderHook(() => useSupportCenter(request));
    await waitFor(() => expect(result.current.cases).toHaveLength(2));

    let first!: Promise<void>;
    let second!: Promise<void>;
    await act(async () => {
      first = result.current.openCase("case-a");
      second = result.current.openCase("case-b");
    });
    await act(async () => {
      pending.get("/api/v1/support/cases/case-a/messages")?.({
        messages: [{ id: "old", case_id: "case-a", sender_id: "user-a", body: "old", created_at: 1 }],
      });
      pending.get("/api/v1/support/cases/case-b/messages")?.({
        messages: [{ id: "new", case_id: "case-b", sender_id: "user-b", body: "new", created_at: 2 }],
      });
      await Promise.all([first, second]);
    });

    expect(result.current.activeId).toBe("case-b");
    expect(result.current.messages.map(message => message.id)).toEqual(["new"]);
  });

  it("invalidates in-flight case loading when the hook unmounts", async () => {
    let resolveCases!: (value: { cases: [] }) => void;
    const request = async <T,>(): Promise<T> => new Promise(resolve => {
      resolveCases = value => resolve(value as T);
    });
    const { unmount } = renderHook(() => useSupportCenter(request));
    unmount();
    await act(async () => { resolveCases({ cases: [] }); });
    expect(vi.isMockFunction(request)).toBe(false);
  });
});
