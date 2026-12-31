import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { CatalogCategory, CatalogItem } from "./types";

type AdminCatalogOptions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
  reload: () => Promise<void>;
};

/** Owns catalog state, loading, and catalog administration mutations. */
export function useAdminCatalog({ setBusy, setError, setNotice, reload }: AdminCatalogOptions) {
  const mountedRef = useRef(false);
  const generationRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);
  const [catalogCategories, setCatalogCategories] = useState<CatalogCategory[]>([]);
  const [catalogItems, setCatalogItems] = useState<CatalogItem[]>([]);
  const [categoryNameAr, setCategoryNameAr] = useState("");
  const [categoryNameFr, setCategoryNameFr] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [itemCategoryId, setItemCategoryId] = useState("");
  const [itemNameAr, setItemNameAr] = useState("");
  const [itemNameFr, setItemNameFr] = useState("");
  const [itemSlug, setItemSlug] = useState("");

  async function loadCatalog(isCurrent: () => boolean, onPartialError: (label: string) => void) {
    if (!mountedRef.current || !isCurrent()) return;
    try {
      const [categories, items] = await Promise.all([
        api<{ categories: CatalogCategory[] }>("/api/v1/catalog/admin/categories"),
        api<{ items: CatalogItem[] }>("/api/v1/catalog/admin/items"),
      ]);
      if (!mountedRef.current || !isCurrent()) return;
      setCatalogCategories(categories.categories ?? []);
      setCatalogItems(items.items ?? []);
      setItemCategoryId(current =>
        categories.categories?.some(item => item.id === current && item.isActive)
          ? current
          : categories.categories?.find(item => item.isActive)?.id || "",
      );
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || !isCurrent()) return;
      setCatalogCategories([]);
      setCatalogItems([]);
      onPartialError("الكتالوج");
    }
  }

  function clearCatalogState() {
    generationRef.current += 1;
    setCatalogCategories([]);
    setCatalogItems([]);
    setCategoryNameAr("");
    setCategoryNameFr("");
    setCategorySlug("");
    setItemCategoryId("");
    setItemNameAr("");
    setItemNameFr("");
    setItemSlug("");
  }

  async function createCategory(event: React.FormEvent) {
    event.preventDefault();
    if (!mountedRef.current || generation !== generationRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/catalog/categories", {
        method: "POST",
        body: JSON.stringify({ nameAr: categoryNameAr, nameFr: categoryNameFr, slug: categorySlug }),
      });
      if (!mountedRef.current) return;
      setCategoryNameAr("");
      setCategoryNameFr("");
      setCategorySlug("");
      setNotice("تمت إضافة التصنيف.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذرت إضافة التصنيف");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  async function toggleCatalogCategory(item: CatalogCategory) {
    if (!mountedRef.current || generation !== generationRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/catalog/categories/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      if (!mountedRef.current) return;
      setNotice(item.isActive ? "تم إيقاف التصنيف." : "تم تفعيل التصنيف.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث التصنيف");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  async function toggleCatalogItem(item: CatalogItem) {
    if (!mountedRef.current || generation !== generationRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/catalog/items/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      if (!mountedRef.current) return;
      setNotice(item.isActive ? "تم إيقاف الخدمة." : "تم تفعيل الخدمة.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر تحديث الخدمة");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  async function createCatalogItem(event: React.FormEvent) {
    event.preventDefault();
    if (!mountedRef.current || generation !== generationRef.current) return;
    const generation = generationRef.current;
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/catalog/items", {
        method: "POST",
        body: JSON.stringify({ categoryId: itemCategoryId, nameAr: itemNameAr, nameFr: itemNameFr, slug: itemSlug }),
      });
      if (!mountedRef.current) return;
      setItemNameAr("");
      setItemNameFr("");
      setItemSlug("");
      setNotice("تمت إضافة عنصر الكتالوج.");
      await reload();
    } catch (error) {
      if (!mountedRef.current || generation !== generationRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذرت إضافة العنصر");
    } finally {
      if (mountedRef.current && generation === generationRef.current) setBusy(false);
    }
  }

  return {
    catalogCategories, catalogItems,
    categoryNameAr, categoryNameFr, categorySlug, itemCategoryId, itemNameAr, itemNameFr, itemSlug,
    setCategoryNameAr, setCategoryNameFr, setCategorySlug, setItemCategoryId, setItemNameAr, setItemNameFr, setItemSlug,
    loadCatalog, clearCatalogState, createCategory, toggleCatalogCategory, toggleCatalogItem, createCatalogItem,
  };
}
