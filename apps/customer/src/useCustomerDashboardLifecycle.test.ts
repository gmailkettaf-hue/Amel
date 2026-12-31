import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useCustomerDashboardLifecycle } from "./useCustomerDashboardLifecycle";

describe("useCustomerDashboardLifecycle", () => {
  it("marks the dashboard unmounted and invalidates pending request generations", () => {
    const { result, unmount } = renderHook(() => useCustomerDashboardLifecycle());
    expect(result.current.mountedRef.current).toBe(true);
    result.current.requestsLoadRef.current = 4;

    unmount();

    expect(result.current.mountedRef.current).toBe(false);
    expect(result.current.requestsLoadRef.current).toBe(5);
  });
});
