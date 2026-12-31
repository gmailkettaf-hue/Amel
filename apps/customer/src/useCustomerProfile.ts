import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest, runAction } from "@amal/ui";
import type { Address, CustomerProfile } from "./types";

function isCustomerProfile(value: unknown): value is CustomerProfile {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const profile = value as Record<string, unknown>;
  return typeof profile.userId === "string" && profile.userId.length > 0 &&
    (profile.preferredLanguage === "ar" || profile.preferredLanguage === "fr") &&
    (typeof profile.bio === "string" || profile.bio === null);
}

function isAddress(value: unknown): value is Address {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const address = value as Record<string, unknown>;
  const validCoordinate = (coordinate: unknown, min: number, max: number) =>
    coordinate === null || (typeof coordinate === "number" && Number.isFinite(coordinate) && coordinate >= min && coordinate <= max);
  return typeof address.id === "string" && address.id.length > 0 &&
    typeof address.label === "string" && typeof address.commune === "string" &&
    typeof address.addressLine === "string" &&
    validCoordinate(address.latitude, -90, 90) &&
    validCoordinate(address.longitude, -180, 180) &&
    typeof address.isDefault === "boolean";
}

function parseCustomerAddresses(value: unknown): Address[] {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("استجابة عناوين الحساب غير صالحة.");
  }
  const addresses = (value as Record<string, unknown>).addresses;
  if (!Array.isArray(addresses) || !addresses.every(isAddress)) {
    throw new Error("استجابة عناوين الحساب غير صالحة.");
  }
  return addresses;
}

type ProfileActions = {
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
  setNotice: (message: string) => void;
};

export function useCustomerProfile({ setBusy, setError, setNotice }: ProfileActions) {
  const profileLoadRef = useRef(0);
  const addressesLoadRef = useRef(0);
  const mountedRef = useRef(false);
  const actionGenerationRef = useRef(0);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      profileLoadRef.current += 1;
      addressesLoadRef.current += 1;
    };
  }, []);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [preferredLanguage, setPreferredLanguage] = useState<"ar" | "fr">("ar");
  const [customerBio, setCustomerBio] = useState("");
  const [addressLabel, setAddressLabel] = useState("المنزل");
  const [addressCommune, setAddressCommune] = useState("");
  const [addressLine, setAddressLine] = useState("");

  async function loadProfile() {
    if (!mountedRef.current) return;
    const requestId = ++profileLoadRef.current;
    try {
      const payload = await api<unknown>("/api/v1/customers/me");
      if (!isCustomerProfile(payload)) throw new Error("استجابة الملف الشخصي غير صالحة.");
      if (!mountedRef.current || requestId !== profileLoadRef.current) return;
      const profile = payload;
      setPreferredLanguage(profile.preferredLanguage);
      setCustomerBio(profile.bio ?? "");
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (mountedRef.current && requestId === profileLoadRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل الملف الشخصي");
      }
    }
  }

  async function loadAddresses() {
    if (!mountedRef.current) return;
    const requestId = ++addressesLoadRef.current;
    try {
      const payload = await api<unknown>("/api/v1/customers/me/addresses");
      const result = parseCustomerAddresses(payload);
      if (mountedRef.current && requestId === addressesLoadRef.current) setAddresses(result);
    } catch (cause) {
      if (isStaleSessionRequest(cause)) return;
      if (mountedRef.current && requestId === addressesLoadRef.current) {
        setError(cause instanceof Error ? cause.message : "تعذر تحميل العناوين");
      }
    }
  }

  async function saveCustomerProfile(event: FormEvent) {
    event.preventDefault();
    if (!mountedRef.current) return;
    const generation = actionGenerationRef.current;
    await runAction(() => api("/api/v1/customers/me", {
      method: "PATCH",
      body: JSON.stringify({ preferredLanguage, bio: customerBio.trim() || null }),
    }), {
      fallbackError: "تعذر حفظ الملف الشخصي", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === actionGenerationRef.current,
      onSuccess: () => setNotice("تم حفظ تفضيلات حسابك."),
    });
  }

  async function createAddress(event: FormEvent) {
    event.preventDefault();
    if (!mountedRef.current) return;
    const generation = actionGenerationRef.current;
    await runAction(() => api("/api/v1/customers/me/addresses", {
      method: "POST",
      body: JSON.stringify({
        label: addressLabel,
        commune: addressCommune,
        addressLine,
        isDefault: addresses.length === 0,
      }),
    }), {
      fallbackError: "تعذر حفظ العنوان", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === actionGenerationRef.current,
      onSuccess: async () => {
        setAddressLine("");
        await loadAddresses();
        if (mountedRef.current && generation === actionGenerationRef.current) setNotice("تم حفظ العنوان.");
      },
    });
  }

  async function setDefaultAddress(id: string) {
    if (!mountedRef.current) return;
    const generation = actionGenerationRef.current;
    await runAction(() => api(`/api/v1/customers/me/addresses/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ isDefault: true }),
    }), {
      fallbackError: "تعذر تعيين العنوان الافتراضي", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === actionGenerationRef.current,
      onSuccess: async () => { if (mountedRef.current && generation === actionGenerationRef.current) await loadAddresses(); },
    });
  }

  async function deleteAddress(id: string) {
    if (!mountedRef.current) return;
    const generation = actionGenerationRef.current;
    await runAction(() => api(`/api/v1/customers/me/addresses/${id}`, { method: "DELETE" }), {
      fallbackError: "تعذر حذف العنوان", setBusy, setError,
      shouldUpdate: () => mountedRef.current && generation === actionGenerationRef.current,
      onSuccess: async () => {
        await loadAddresses();
        if (mountedRef.current && generation === actionGenerationRef.current) setNotice("تم حذف العنوان.");
      },
    });
  }

  function invalidateRequests() {
    actionGenerationRef.current += 1;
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
