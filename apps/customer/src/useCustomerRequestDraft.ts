import { useEffect, useState } from "react";

type RequestDraft = {
  categoryId: string;
  title: string;
  description: string;
  commune: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const emptyDraft: RequestDraft = {
  categoryId: "",
  title: "",
  description: "",
  commune: "",
};

function readDraft(userId: string): RequestDraft {
  try {
    const raw = localStorage.getItem(`amal.customer.request-draft.v1:${userId}`);
    if (!raw) return emptyDraft;

    const value: unknown = JSON.parse(raw);
    if (!isRecord(value)) return emptyDraft;
    return {
      categoryId: typeof value.categoryId === "string" ? value.categoryId : "",
      title: typeof value.title === "string" ? value.title : "",
      description: typeof value.description === "string" ? value.description : "",
      commune: typeof value.commune === "string" ? value.commune : "",
    };
  } catch {
    return emptyDraft;
  }
}

export function useCustomerRequestDraft(userId: string | undefined) {
  const [draftOwner, setDraftOwner] = useState("");
  const [draft, setDraft] = useState<RequestDraft>(emptyDraft);

  useEffect(() => {
    if (!userId) {
      setDraftOwner("");
      setDraft(emptyDraft);
      return;
    }

    setDraft(readDraft(userId));
    setDraftOwner(userId);
  }, [userId]);

  useEffect(() => {
    if (!userId || draftOwner !== userId) return;

    try {
      if (Object.values(draft).some(value => value.trim())) {
        localStorage.setItem(`amal.customer.request-draft.v1:${userId}`, JSON.stringify(draft));
      } else {
        localStorage.removeItem(`amal.customer.request-draft.v1:${userId}`);
      }
    } catch {
      // Draft storage is optional; request submission remains available.
    }
  }, [userId, draftOwner, draft]);

  const activeDraft = draftOwner === userId ? draft : emptyDraft;

  return {
    categoryId: activeDraft.categoryId,
    setCategoryId: (categoryId: string) => setDraft(current => ({ ...current, categoryId })),
    requestTitle: activeDraft.title,
    setRequestTitle: (title: string) => setDraft(current => ({ ...current, title })),
    requestDescription: activeDraft.description,
    setRequestDescription: (description: string) => setDraft(current => ({ ...current, description })),
    requestCommune: activeDraft.commune,
    setRequestCommune: (commune: string) => setDraft(current => ({ ...current, commune })),
    requestDraftOwner: draftOwner,
    setRequestDraftOwner: setDraftOwner,
  };
}
