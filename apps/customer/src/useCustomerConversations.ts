import { useEffect, useRef, useState } from "react";
import { api, isStaleSessionRequest, runAction } from "@amal/ui";
import type { View, Conversation, Message } from "./types";

type CustomerConversationsOptions = {
  onError: (message: string) => void;
  setBusy: (busy: boolean) => void;
  setView: (view: View) => void;
};

/** Owns customer conversations, hidden threads, and message composition. */
export function useCustomerConversations({ onError, setBusy, setView }: CustomerConversationsOptions) {
  const conversationRequestRef = useRef(0);
  const activeConversationRef = useRef("");
  const messageDraftVersionRef = useRef(0);
  const conversationsLoadRef = useRef(0);
  const hiddenConversationsLoadRef = useRef(0);
  const lifecycleVersionRef = useRef(0);
  const mountedRef = useRef(false);
  const pendingSendsRef = useRef(new Set<string>());
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      conversationsLoadRef.current += 1;
      hiddenConversationsLoadRef.current += 1;
      conversationRequestRef.current += 1;
      lifecycleVersionRef.current += 1;
      pendingSendsRef.current.clear();
      activeConversationRef.current = "";
    };
  }, []);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [hiddenConversations, setHiddenConversations] = useState<Conversation[]>([]);
  const [showHiddenConversations, setShowHiddenConversations] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeConversation, setActiveConversation] = useState("");
  const [messageBody, setMessageBody] = useState("");

  async function loadConversations() {
    if (!mountedRef.current) return;
    const requestId = ++conversationsLoadRef.current;
    try {
      const result = await api<{ conversations: Conversation[] }>("/api/v1/conversations");
      if (mountedRef.current && requestId === conversationsLoadRef.current) setConversations(result.conversations ?? []);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || requestId !== conversationsLoadRef.current) return;
      onError(error instanceof Error ? error.message : "تعذر تحميل المحادثات");
    }
  }

  async function loadHiddenConversations() {
    if (!mountedRef.current) return;
    const requestId = ++hiddenConversationsLoadRef.current;
    try {
      const result = await api<{ conversations: Conversation[] }>("/api/v1/conversations/hidden");
      if (mountedRef.current && requestId === hiddenConversationsLoadRef.current) setHiddenConversations(result.conversations ?? []);
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || requestId !== hiddenConversationsLoadRef.current) return;
      onError(error instanceof Error ? error.message : "تعذر تحميل المحادثات المخفية");
    }
  }

  async function hideConversation(id: string) {
    if (!mountedRef.current) return;
    const lifecycleVersion = lifecycleVersionRef.current;
    await runAction(() => api("/api/v1/conversations/" + id + "/hide", { method: "POST", body: "{}" }), {
      fallbackError: "تعذر إخفاء المحادثة",
      setBusy,
      setError: onError,
      shouldUpdate: () => mountedRef.current && lifecycleVersion === lifecycleVersionRef.current,
      onSuccess: async () => {
        if (activeConversationRef.current === id) {
          conversationRequestRef.current += 1;
          activeConversationRef.current = "";
          messageDraftVersionRef.current += 1;
          setActiveConversation("");
          setMessages([]);
          setMessageBody("");
        }
        await loadConversations();
      },
    });
  }

  async function restoreConversation(id: string) {
    if (!mountedRef.current) return;
    const lifecycleVersion = lifecycleVersionRef.current;
    await runAction(() => api("/api/v1/conversations/" + id + "/hide", { method: "DELETE" }), {
      fallbackError: "تعذر استعادة المحادثة",
      setBusy,
      setError: onError,
      shouldUpdate: () => mountedRef.current && lifecycleVersion === lifecycleVersionRef.current,
      onSuccess: async () => {
        await loadHiddenConversations();
        if (mountedRef.current && lifecycleVersion === lifecycleVersionRef.current) await loadConversations();
      },
    });
  }

  async function toggleHiddenConversationView() {
    if (!mountedRef.current) return;
    if (!showHiddenConversations) await loadHiddenConversations();
    if (!mountedRef.current) return;
    setShowHiddenConversations(value => !value);
  }

  async function startConversation(requestId: string) {
    if (!mountedRef.current) return;
    const lifecycleVersion = lifecycleVersionRef.current;
    await runAction(() => api<{ id: string }>("/api/v1/conversations", {
      method: "POST",
      body: JSON.stringify({ requestId }),
    }), {
      fallbackError: "تعذر فتح المحادثة",
      setBusy,
      setError: onError,
      shouldUpdate: () => mountedRef.current && lifecycleVersion === lifecycleVersionRef.current,
      onSuccess: async result => {
        await loadConversations();
        if (!mountedRef.current || lifecycleVersion !== lifecycleVersionRef.current) return;
        await openConversation(result.id);
        if (mountedRef.current && lifecycleVersion === lifecycleVersionRef.current) setView("messages");
      },
    });
  }

  async function openConversation(id: string) {
    if (!mountedRef.current) return;
    const requestId = ++conversationRequestRef.current;
    if (activeConversationRef.current !== id) {
      messageDraftVersionRef.current += 1;
      setMessageBody("");
    }
    activeConversationRef.current = id;
    setActiveConversation(id);
    setMessages([]);
    try {
      const result = await api<{ messages: Message[] }>(`/api/v1/conversations/${id}/messages`);
      if (mountedRef.current && requestId === conversationRequestRef.current && activeConversationRef.current === id) {
        setMessages(result.messages ?? []);
      }
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error) || requestId !== conversationRequestRef.current) return;
      onError(error instanceof Error ? error.message : "تعذر تحميل الرسائل");
    }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    const targetConversationId = activeConversationRef.current;
    const messageToSend = messageBody.trim();
    const draftVersion = messageDraftVersionRef.current;
    const lifecycleVersion = lifecycleVersionRef.current;
    const pendingKey = `${lifecycleVersion}:${targetConversationId}`;
    if (!mountedRef.current || !targetConversationId || !messageToSend || pendingSendsRef.current.has(pendingKey)) return;
    pendingSendsRef.current.add(pendingKey);
    try {
      await runAction(() => api(`/api/v1/conversations/${targetConversationId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: messageToSend }),
      }), {
        fallbackError: "تعذر إرسال الرسالة",
        setBusy,
        setError: onError,
        shouldUpdate: () => mountedRef.current && lifecycleVersion === lifecycleVersionRef.current,
        onSuccess: async () => {
          if (activeConversationRef.current === targetConversationId) {
            if (messageDraftVersionRef.current === draftVersion) {
              messageDraftVersionRef.current += 1;
              setMessageBody("");
            }
            await openConversation(targetConversationId);
          }
          if (mountedRef.current && lifecycleVersion === lifecycleVersionRef.current) await loadConversations();
        },
      });
    } finally {
      pendingSendsRef.current.delete(pendingKey);
    }
  }

  function invalidateConversationRequests() {
    lifecycleVersionRef.current += 1;
    pendingSendsRef.current.clear();
    conversationsLoadRef.current += 1;
    hiddenConversationsLoadRef.current += 1;
    conversationRequestRef.current += 1;
    activeConversationRef.current = "";
    messageDraftVersionRef.current += 1;
  }

  function clearConversationState() {
    invalidateConversationRequests();
    setBusy(false);
    setConversations([]);
    setHiddenConversations([]);
    setShowHiddenConversations(false);
    setMessages([]);
    setActiveConversation("");
    setMessageBody("");
  }

  return {
    conversations, hiddenConversations, showHiddenConversations, messages, activeConversation, messageBody,
    setConversations, setHiddenConversations, setShowHiddenConversations, setMessages, setActiveConversation, setMessageBody,
    messageDraftVersionRef, loadConversations, loadHiddenConversations, hideConversation, restoreConversation,
    toggleHiddenConversationView, startConversation, openConversation, sendMessage,
    invalidateConversationRequests, clearConversationState,
  };
}
