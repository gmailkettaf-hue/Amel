import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, StaleSessionRequestError } from "@amal/ui";
import { useAdminCatalog } from "./useAdminCatalog";

vi.mock("@amal/ui", async importOriginal => {
  const actual = await importOriginal<typeof import("@amal/ui")>();
  return { ...actual, api: vi.fn() };
});

const categories = [
  { id: "cat-1", nameAr: "كهرباء", nameFr: "Electricite", slug: "electricite", isActive: true },
  { id: "cat-2", nameAr: "سباكة", nameFr: "Plomberie", slug: "plomberie", isActive: false },
];
const items = [
  { id: "item-1", categoryId: "cat-1", nameAr: "تركيب", nameFr: "Installation", slug: "installation", isActive: true },
];

function setup() {
  const setBusy = vi.fn();
  const setError = vi.fn();
  const setNotice = vi.fn();
  const reload = vi.fn().mockResolvedValue(undefined);
  const hook = renderHook(() => useAdminCatalog({ setBusy, setError, setNotice, reload }));
  return { ...hook, setBusy, setError, setNotice, reload };
}

beforeEach(() => {
  vi.mocked(api).mockReset();
});

describe("useAdminCatalog", () => {
  it("loads categories and items and preserves a valid active selection", async () => {
    const state = setup();
    vi.mocked(api).mockImplementation(async path => String(path).endsWith("/categories")
      ? { categories } as never
      : { items } as never);
    await act(async () => state.result.current.loadCatalog(() => true, vi.fn()));
    expect(state.result.current.catalogCategories).toEqual(categories);
    expect(state.result.current.catalogItems).toEqual(items);
    expect(state.result.current.itemCategoryId).toBe("cat-1");
    await act(async () => state.result.current.setItemCategoryId("cat-1"));
    await act(async () => state.result.current.loadCatalog(() => true, vi.fn()));
    expect(state.result.current.itemCategoryId).toBe("cat-1");
  });

  it("does not apply results from an obsolete dashboard load", async () => {
    const state = setup();
    vi.mocked(api).mockImplementation(async path => String(path).endsWith("/categories")
      ? { categories } as never
      : { items } as never);
    await act(async () => state.result.current.loadCatalog(() => false, vi.fn()));
    expect(state.result.current.catalogCategories).toEqual([]);
    expect(state.result.current.catalogItems).toEqual([]);
  });

  it("reports optional catalog failures and clears stale catalog data", async () => {
    const state = setup();
    const onPartialError = vi.fn();
    vi.mocked(api).mockRejectedValue(new Error("catalog unavailable"));
    await act(async () => state.result.current.loadCatalog(() => true, onPartialError));
    expect(onPartialError).toHaveBeenCalledWith("الكتالوج");
    expect(state.result.current.catalogCategories).toEqual([]);
    expect(state.result.current.catalogItems).toEqual([]);
  });

  it("ignores stale-session failures while loading the catalog", async () => {
    const state = setup();
    vi.mocked(api).mockRejectedValue(new Error("stale"));
    vi.mocked(api).mockRejectedValue(new StaleSessionRequestError());
    const onPartialError = vi.fn();
    await act(async () => state.result.current.loadCatalog(() => true, onPartialError));
    expect(onPartialError).not.toHaveBeenCalled();
  });

  it("creates a category and refreshes the dashboard", async () => {
    const state = setup();
    await act(async () => {
      state.result.current.setCategoryNameAr("سباكة");
      state.result.current.setCategoryNameFr("Plomberie");
      state.result.current.setCategorySlug("plomberie");
    });
    vi.mocked(api).mockResolvedValue({} as never);
    const event = { preventDefault: vi.fn() } as unknown as React.FormEvent;
    await act(async () => state.result.current.createCategory(event));
    expect(event.preventDefault).toHaveBeenCalled();
    expect(api).toHaveBeenCalledWith("/api/v1/catalog/categories", {
      method: "POST",
      body: JSON.stringify({ nameAr: "سباكة", nameFr: "Plomberie", slug: "plomberie" }),
    });
    expect(state.result.current.categoryNameAr).toBe("");
    expect(state.result.current.categoryNameFr).toBe("");
    expect(state.result.current.categorySlug).toBe("");
    expect(state.setNotice).toHaveBeenCalledWith("تمت إضافة التصنيف.");
    expect(state.reload).toHaveBeenCalled();
  });

  it("reports category creation failures", async () => {
    const state = setup();
    vi.mocked(api).mockRejectedValue(new Error("category failed"));
    const event = { preventDefault: vi.fn() } as unknown as React.FormEvent;
    await act(async () => state.result.current.createCategory(event));
    expect(state.setError).toHaveBeenCalledWith("category failed");
    expect(state.setBusy).toHaveBeenLastCalledWith(false);
  });

  it("toggles a category and an item", async () => {
    const state = setup();
    vi.mocked(api).mockResolvedValue({} as never);
    await act(async () => state.result.current.toggleCatalogCategory(categories[0]));
    expect(api).toHaveBeenCalledWith("/api/v1/catalog/categories/cat-1", {
      method: "PATCH", body: JSON.stringify({ isActive: false }),
    });
    await act(async () => state.result.current.toggleCatalogItem(items[0]));
    expect(api).toHaveBeenCalledWith("/api/v1/catalog/items/item-1", {
      method: "PATCH", body: JSON.stringify({ isActive: false }),
    });
    expect(state.reload).toHaveBeenCalledTimes(2);
  });

  it("reports category and item toggle failures", async () => {
    const state = setup();
    vi.mocked(api).mockRejectedValue(new Error("toggle failed"));
    await act(async () => state.result.current.toggleCatalogCategory(categories[0]));
    await act(async () => state.result.current.toggleCatalogItem(items[0]));
    expect(state.setError).toHaveBeenLastCalledWith("toggle failed");
    expect(state.setError).toHaveBeenCalledWith("toggle failed");
  });

  it("creates a catalog item and clears its form", async () => {
    const state = setup();
    await act(async () => {
      state.result.current.setItemCategoryId("cat-1");
      state.result.current.setItemNameAr("تركيب");
      state.result.current.setItemNameFr("Installation");
      state.result.current.setItemSlug("installation");
    });
    vi.mocked(api).mockResolvedValue({} as never);
    const event = { preventDefault: vi.fn() } as unknown as React.FormEvent;
    await act(async () => state.result.current.createCatalogItem(event));
    expect(api).toHaveBeenCalledWith("/api/v1/catalog/items", {
      method: "POST",
      body: JSON.stringify({ categoryId: "cat-1", nameAr: "تركيب", nameFr: "Installation", slug: "installation" }),
    });
    expect(state.result.current.itemNameAr).toBe("");
    expect(state.result.current.itemNameFr).toBe("");
    expect(state.result.current.itemSlug).toBe("");
    expect(state.setNotice).toHaveBeenCalledWith("تمت إضافة عنصر الكتالوج.");
    expect(state.reload).toHaveBeenCalled();
  });

  it("reports catalog item creation failures", async () => {
    const state = setup();
    vi.mocked(api).mockRejectedValue(new Error("item failed"));
    const event = { preventDefault: vi.fn() } as unknown as React.FormEvent;
    await act(async () => state.result.current.createCatalogItem(event));
    expect(state.setError).toHaveBeenCalledWith("item failed");
  });

  it("clears catalog records and every catalog form field", async () => {
    const state = setup();
    await act(async () => {
      state.result.current.setCategoryNameAr("أ");
      state.result.current.setCategoryNameFr("A");
      state.result.current.setCategorySlug("a");
      state.result.current.setItemCategoryId("cat-1");
      state.result.current.setItemNameAr("ب");
      state.result.current.setItemNameFr("B");
      state.result.current.setItemSlug("b");
    });
    await act(async () => state.result.current.clearCatalogState());
    expect(state.result.current.catalogCategories).toEqual([]);
    expect(state.result.current.catalogItems).toEqual([]);
    expect(state.result.current.categoryNameAr).toBe("");
    expect(state.result.current.categoryNameFr).toBe("");
    expect(state.result.current.categorySlug).toBe("");
    expect(state.result.current.itemCategoryId).toBe("");
    expect(state.result.current.itemNameAr).toBe("");
    expect(state.result.current.itemNameFr).toBe("");
    expect(state.result.current.itemSlug).toBe("");
  });
  it("does not start catalog mutations after unmount", async () => {
    const state = setup();
    state.unmount();
    await act(async () => state.result.current.createCategory({ preventDefault: vi.fn() } as never));
    expect(api).not.toHaveBeenCalled();
  });

  it("ignores catalog mutation completion after the catalog is cleared", async () => {
    let resolveToggle!: (value: unknown) => void;
    vi.mocked(api).mockImplementation(() => new Promise(resolve => { resolveToggle = resolve; }) as never);
    const state = setup();
    let pending!: Promise<void>;
    act(() => { pending = state.result.current.toggleCatalogCategory(categories[0]); });
    act(() => { state.result.current.clearCatalogState(); });
    await act(async () => { resolveToggle({}); await pending; });
    expect(state.setNotice).not.toHaveBeenCalled();
    expect(state.reload).not.toHaveBeenCalled();
  });

});
