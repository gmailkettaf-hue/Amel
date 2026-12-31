import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useCustomerRequestDraft } from "./useCustomerRequestDraft";

afterEach(() => {
  localStorage.clear();
});

describe("useCustomerRequestDraft", () => {
  it("restores and persists a draft for the active customer", () => {
    localStorage.setItem(
      "amal.customer.request-draft.v1:customer-1",
      JSON.stringify({
        categoryId: "plumbing",
        title: "Fix a leak",
        description: "Kitchen sink",
        commune: "El Eulma",
      }),
    );

    const { result } = renderHook(() => useCustomerRequestDraft("customer-1"));

    expect(result.current.categoryId).toBe("plumbing");
    expect(result.current.requestTitle).toBe("Fix a leak");
    expect(result.current.requestDescription).toBe("Kitchen sink");
    expect(result.current.requestCommune).toBe("El Eulma");

    act(() => result.current.setRequestTitle("Repair the tap"));

    expect(
      JSON.parse(localStorage.getItem("amal.customer.request-draft.v1:customer-1") ?? "{}").title,
    ).toBe("Repair the tap");
  });

  it("keeps drafts isolated when the active customer changes", () => {
    localStorage.setItem(
      "amal.customer.request-draft.v1:customer-1",
      JSON.stringify({ title: "First customer draft" }),
    );
    localStorage.setItem(
      "amal.customer.request-draft.v1:customer-2",
      JSON.stringify({ title: "Second customer draft" }),
    );

    const initialProps: { userId: string | undefined } = { userId: "customer-1" };
    const { result, rerender } = renderHook(
      ({ userId }) => useCustomerRequestDraft(userId),
      { initialProps },
    );

    expect(result.current.requestTitle).toBe("First customer draft");

    rerender({ userId: "customer-2" });

    expect(result.current.requestTitle).toBe("Second customer draft");
    expect(
      JSON.parse(localStorage.getItem("amal.customer.request-draft.v1:customer-1") ?? "{}").title,
    ).toBe("First customer draft");
  });

  it("clears in-memory draft state when there is no active customer", () => {
    const initialProps: { userId: string | undefined } = { userId: "customer-1" };
    const { result, rerender } = renderHook(
      ({ userId }) => useCustomerRequestDraft(userId),
      { initialProps },
    );

    act(() => result.current.setRequestTitle("Private draft"));
    rerender({ userId: undefined });

    expect(result.current.requestTitle).toBe("");
    expect(result.current.requestDraftOwner).toBe("");
  });
});
