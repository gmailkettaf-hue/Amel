import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, isStaleSessionRequest } from "@amal/ui";
import type { Conversation, Message } from "./types";

type MessagingOptions = {
  load: () => Promise<void>;
  setBusy: (busy: boolean) => void;
  setError: (message: string) => void;
};

export function useArtisanMessaging({ load, setBusy, setError }: MessagingOptions) {
  const requestVersionRef = useRef(0);
  const lifecycleVersionRef = useRef(0);
  const activeConversationRef = useRef("");
  const messageDraftVersionRef = useRef(0);
  const mountedRef = useRef(false);
  const pendingSendsRef = useRef(new Set<string>());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestVersionRef.current += 1;
      lifecycleVersionRef.current += 1;
      pendingSendsRef.current.clear();
    };
  }, []);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeConversation, setActiveConversation] = useState("");
  const [messageBody, setMessageBody] = useState("");

  async function openConversation(id: string) {
    if (!mountedRef.current) return;
    const requestVersion = ++requestVersionRef.current;
    if (activeConversationRef.current !== id) {
      messageDraftVersionRef.current += 1;
      setMessageBody("");
    }

    activeConversationRef.current = id;
    setActiveConversation(id);
    setMessages([]);

    try {
      const result = await api<{ messages: Message[] }>(
        `/api/v1/conversations/${id}/messages`,
      );
      if (
        mountedRef.current &&
        requestVersion === requestVersionRef.current &&
        activeConversationRef.current === id
      ) {
        setMessages(result.messages);
      }
    } catch (error) {
      if (!mountedRef.current || isStaleSessionRequest(error)) return;
      if (requestVersion === requestVersionRef.current) {
        setError(error instanceof Error ? error.message : "تعذر تحميل الرسائل");
      }
    }
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const targetConversationId = activeConversationRef.current;
    const messageToSend = messageBody.trim();
    const draftVersion = messageDraftVersionRef.current;
    const lifecycleVersion = lifecycleVersionRef.current;

    const pendingKey = `${lifecycleVersion}:${targetConversationId}`;
    if (!mountedRef.current || !targetConversationId || !messageToSend || pendingSendsRef.current.has(pendingKey)) return;
    pendingSendsRef.current.add(pendingKey);

    setBusy(true);
    setError("");
    try {
      await api(`/api/v1/conversations/${targetConversationId}/messages`, {
        method: "POST",
        body: JSON.stringify({ body: messageToSend }),
      });

      if (!mountedRef.current || lifecycleVersion !== lifecycleVersionRef.current) return;

      if (activeConversationRef.current === targetConversationId) {
        if (messageDraftVersionRef.current === draftVersion) {
          messageDraftVersionRef.current += 1;
          setMessageBody("");
        }
        await openConversation(targetConversationId);
      }
      if (mountedRef.current && lifecycleVersion === lifecycleVersionRef.current) await load();
    } catch (error) {
      if (!mountedRef.current || lifecycleVersion !== lifecycleVersionRef.current || isStaleSessionRequest(error)) return;
      setError(error instanceof Error ? error.message : "تعذر إرسال الرسالة");
    } finally {
      pendingSendsRef.current.delete(pendingKey);
      if (mountedRef.current && lifecycleVersion === lifecycleVersionRef.current) setBusy(false);
    }
  }

  function reset() {
    lifecycleVersionRef.current += 1;
    pendingSendsRef.current.clear();
    requestVersionRef.current += 1;
    activeConversationRef.current = "";
    messageDraftVersionRef.current += 1;
    setConversations([]);
    setMessages([]);
    setActiveConversation("");
    setMessageBody("");
  }

  return {
    conversations,
    messages,
    activeConversation,
    messageBody,
    setConversations,
    setMessages,
    setActiveConversation,
    setMessageBody,
    messageDraftVersionRef,
    openConversation,
    sendMessage,
    reset,
  };
}
