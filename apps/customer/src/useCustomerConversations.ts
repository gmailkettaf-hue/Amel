import { useRef, useState } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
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
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [hiddenConversations, setHiddenConversations] = useState<Conversation[]>([]);
  const [showHiddenConversations, setShowHiddenConversations] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeConversation, setActiveConversation] = useState("");
  const [messageBody, setMessageBody] = useState("");

  async function loadConversations() {
    const requestId = ++conversationsLoadRef.current;
    try {
      const result = await api<{ conversations: Conversation[] }>("/api/v1/conversations");
      if (requestId === conversationsLoadRef.current) setConversations(result.conversations ?? []);
    } catch (error) {
      if (isStaleSessionRequest(error) || requestId !== conversationsLoadRef.current) return;
      onError(error instanceof Error ? error.message : "تعذر تحميل المحادثات");
    }
  }

  async function loadHiddenConversations() {
    const requestId = ++hiddenConversationsLoadRef.current;
    try {
      const result = await api<{ conversations: Conversation[] }>("/api/v1/conversations/hidden");
      if (requestId === hiddenConversationsLoadRef.current) setHiddenConversations(result.conversations ?? []);
    } catch (error) {
      if (isStaleSessionRequest(error) || requestId !== hiddenConversationsLoadRef.current) return;
      onError(error instanceof Error ? error.message : "تعذر تحميل المحادثات المخفية");
    }
  }

  async function hideConversation(id: string) {
    setBusy(true);
    onError("");
    try {
      await api("/api/v1/conversations/" + id + "/hide", { method: "POST", body: "{}" });
      if (activeConversationRef.current === id) {
        conversationRequestRef.current += 1;
        activeConversationRef.current = "";
        messageDraftVersionRef.current += 1;
        setActiveConversation("");
        setMessages([]);
        setMessageBody("");
      }
      await loadConversations();
    } catch (error) {
      if (!isStaleSessionRequest(error)) onError(error instanceof Error ? error.message : "تعذر إخفاء المحادثة");
    } finally {
      setBusy(false);
    }
  }

  async function restoreConversation(id: string) {
    setBusy(true);
    onError("");
    try {
      await api("/api/v1/conversations/" + id + "/hide", { method: "DELETE" });
      await loadHiddenConversations();
      await loadConversations();
    } catch (error) {
      if (!isStaleSessionRequest(error)) onError(error instanceof Error ? error.message : "تعذر استعادة المحادثة");
    } finally {
      setBusy(false);
    }
  }

  async function toggleHiddenConversationView() {
    if (!showHiddenConversations) await loadHiddenConversations();
    setShowHiddenConversations(value => !value);
  }

  async function startConversation(requestId: string) {
    setBusy(true);
    onError("");
    try {
      const result = await api<{ id: string }>("/api/v1/conversations", {
        method: "POST",
        body: JSON.stringify({ requestId }),
      });
      await loadConversations();
      await openConversation(result.id);
      setView("messages");
    } catch (error) {
      if (!isStaleSessionRequest(error)) onError(error instanceof Error ? error.message : "تعذر فتح المحادثة");
    } finally {
      setBusy(false);
    }
  }

  async function openConversation(id: string) {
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
      if (requestId === conversationRequestRef.current && activeConversationRef.current === id) {
        setMessages(result.messages ?? []);
      }
    } catch (error) {
      if (isStaleSessionRequest(error) || requestId !== conversationRequestRef.current) return;
      onError(error instanceof Error ? error.message : "تعذر تحميل الرسائل");
    }
  }

  async function sendMessage(event: React.FormEvent) {
    event.preventDefault();
    const targetConversationId = activeConversationRef.current;
    const messageToSend = messageBody.trim();
    const draftVersion = messageDraftVersionRef.current;
    if (!targetConversationId || !messageToSend) return;
    setBusy(true);
    onError("");
    try {
      await api(`/api/v1/conversations/${targetConversationId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: messageToSend }),
      });
      if (activeConversationRef.current === targetConversationId) {
        if (messageDraftVersionRef.current === draftVersion) {
          messageDraftVersionRef.current += 1;
          setMessageBody("");
        }
        await openConversation(targetConversationId);
      }
      await loadConversations();
    } catch (error) {
      if (!isStaleSessionRequest(error)) onError(error instanceof Error ? error.message : "تعذر إرسال الرسالة");
    } finally {
      setBusy(false);
    }
  }

  function invalidateConversationRequests() {
    conversationsLoadRef.current += 1;
    hiddenConversationsLoadRef.current += 1;
    conversationRequestRef.current += 1;
    activeConversationRef.current = "";
    messageDraftVersionRef.current += 1;
  }

  function clearConversationState() {
    invalidateConversationRequests();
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
