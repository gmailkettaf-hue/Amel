import { useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Address, CustomerProfile } from "./types";

function isCustomerProfile(value: unknown): value is CustomerProfile {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const profile = value as Record<string, unknown>;
  return typeof profile.userId === "string" && profile.userId.length > 0 &&
    (profile.preferredLanguage === "ar" || profile.preferredLanguage === "fr") &&
    (typeof profile.bio === "string" || profile.bio === null);
}

type ProfileActions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
};

export function useCustomerProfile({ setBusy, setError, setNotice }: ProfileActions) {
  const profileLoadRef = useRef(0);
  const addressesLoadRef = useRef(0);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [preferredLanguage, setPreferredLanguage] = useState<"ar" | "fr">("ar");
  const [customerBio, setCustomerBio] = useState("");
  const [addressLabel, setAddressLabel] = useState("المنزل");
  const [addressCommune, setAddressCommune] = useState("");
  const [addressLine, setAddressLine] = useState("");

  async function loadProfile() {
    const requestId = ++profileLoadRef.current;
    try {
      const payload = await api<unknown>("/api/v1/customers/me");
      if (!isCustomerProfile(payload)) throw new Error("استجابة الملف الشخصي غير صالحة.");
      if (requestId !== profileLoadRef.current) return;
      const profile = payload;
      setPreferredLanguage(profile.preferredLanguage);
      setCustomerBio(profile.bio ?? "");
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (requestId === profileLoadRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل الملف الشخصي");
      }
    }
  }

  async function loadAddresses() {
    const requestId = ++addressesLoadRef.current;
    try {
      const result = await api<{ addresses: Address[] }>("/api/v1/customers/me/addresses");
      if (requestId === addressesLoadRef.current) setAddresses(result.addresses ?? []);
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (requestId === addressesLoadRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل العناوين");
      }
    }
  }

  async function saveCustomerProfile(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/customers/me", {
        method: "PATCH",
        body: JSON.stringify({ preferredLanguage, bio: customerBio.trim() || null }),
      });
      setNotice("تم حفظ تفضيلات حسابك.");
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر حفظ الملف الشخصي");
    } finally {
      setBusy(false);
    }
  }

  async function createAddress(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/v1/customers/me/addresses", {
        method: "POST",
        body: JSON.stringify({
          label: addressLabel,
          commune: addressCommune,
          addressLine,
          isDefault: addresses.length === 0,
        }),
      });
      setAddressLine("");
      await loadAddresses();
      setNotice("تم حفظ العنوان.");
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر حفظ العنوان");
    } finally {
      setBusy(false);
    }
  }

  async function setDefaultAddress(id: string) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/customers/me/addresses/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isDefault: true }),
      });
      await loadAddresses();
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر تعيين العنوان الافتراضي");
    } finally {
      setBusy(false);
    }
  }

  async function deleteAddress(id: string) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/customers/me/addresses/${id}`, { method: "DELETE" });
      await loadAddresses();
      setNotice("تم حذف العنوان.");
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      setError(cause instanceof Error ? cause.message : "تعذر حذف العنوان");
    } finally {
      setBusy(false);
    }
  }

  function invalidateRequests() {
    profileLoadRef.current += 1;
    addressesLoadRef.current += 1;
  }

  function reset() {
    invalidateRequests();
    setAddresses([]);
    setCustomerBio("");
    setPreferredLanguage("ar");
    setAddressLabel("المنزل");
    setAddressCommune("");
    setAddressLine("");
  }

  return {
    addresses, preferredLanguage, customerBio, addressLabel, addressCommune, addressLine,
    setAddresses, setPreferredLanguage, setCustomerBio, setAddressLabel, setAddressCommune,
    setAddressLine, loadProfile, loadAddresses, saveCustomerProfile, createAddress,
    setDefaultAddress, deleteAddress, invalidateRequests, reset,
  };
}
