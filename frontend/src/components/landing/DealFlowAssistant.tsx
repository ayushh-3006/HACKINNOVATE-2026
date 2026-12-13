"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Loader2, MessageSquare, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { ApiError } from "@/lib/api";
import {
  ASSISTANT_SUGGESTED_QUESTIONS,
  askDealFlowAssistant,
  type AssistantMessage,
} from "@/lib/assistant";

interface UiMessage extends AssistantMessage {
  id: string;
}

const WELCOME_MESSAGE: UiMessage = {
  id: "welcome",
  role: "assistant",
  content:
    "Hi! I am the QueueFlow AI Assistant. Ask me how matching works, why companies may be excluded, how connection requests work, or how to explore QueueFlow.",
};

export default function DealFlowAssistant() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const nextIdRef = useRef(0);

  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading, open]);

  useEffect(() => {
    if (!open) return;

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 50);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    function handlePointerDown(e: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [open]);

  async function submitQuestion(rawText: string) {
    const trimmed = rawText.trim();
    if (trimmed.length < 2 || loading) {
      if (trimmed.length > 0 && trimmed.length < 2) {
        setError("Please enter at least 2 characters.");
      }
      return;
    }

    nextIdRef.current += 1;
    const userMsg: UiMessage = {
      id: `user-${nextIdRef.current}`,
      role: "user",
      content: trimmed,
    };

    const historyToSend: AssistantMessage[] = messages
      .filter((m) => m.id !== "welcome")
      .map(({ role, content }) => ({ role, content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setError(null);
    setLoading(true);

    try {
      const res = await askDealFlowAssistant(trimmed, historyToSend);
      nextIdRef.current += 1;
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${nextIdRef.current}`,
          role: "assistant",
          content: res.reply,
        },
      ]);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Could not reach QueueFlow AI Assistant right now. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void submitQuestion(input);
  }

  function handleClearChat() {
    if (loading) return;
    setMessages([WELCOME_MESSAGE]);
    setError(null);
    setInput("");
  }

  const hasConversation = messages.length > 1;

  return (
    <div ref={containerRef} className="df-assistant-root">
      {open && (
        <section
          id="queueflow-assistant-dialog"
          role="dialog"
          aria-label="QueueFlow AI Assistant"
          className="df-assistant-popup"
        >
          <header className="df-assistant-header">
            <div className="df-assistant-title-wrap">
              <span className="df-assistant-badge" aria-hidden="true">
                <Sparkles size={14} />
              </span>
              <div className="min-w-0">
                <h2 className="df-assistant-title">QueueFlow AI Assistant</h2>
                <p className="df-assistant-subtitle">Product guide · No login required</p>
              </div>
            </div>
            <div className="df-assistant-head-actions">
              {hasConversation && (
                <button
                  type="button"
                  onClick={handleClearChat}
                  disabled={loading}
                  className="df-assistant-icon-btn"
                  aria-label="Clear chat"
                  title="Clear chat"
                >
                  <RotateCcw size={14} />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className="df-assistant-icon-btn"
                aria-label="Close assistant"
                title="Close"
              >
                <X size={16} />
              </button>
            </div>
          </header>

          <div className="df-assistant-messages">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`df-assistant-msg ${
                  msg.role === "user" ? "df-assistant-msg-user" : "df-assistant-msg-bot"
                }`}
              >
                {msg.content}
              </div>
            ))}

            {!hasConversation && !loading && (
              <div className="df-assistant-suggestions" aria-label="Suggested questions">
                <div className="df-assistant-suggestions-label">Common questions</div>
                <div className="df-assistant-suggestions-list">
                  {ASSISTANT_SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void submitQuestion(q)}
                      className="df-assistant-chip"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {loading && (
              <div className="df-assistant-msg df-assistant-msg-bot df-assistant-loading">
                <Loader2 size={14} className="animate-spin" />
                <span>Thinking...</span>
              </div>
            )}

            {error && (
              <div role="alert" className="df-assistant-error">
                {error}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleFormSubmit} className="df-assistant-form">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about matching, exclusions, or demo..."
              maxLength={1000}
              disabled={loading}
              aria-label="Ask QueueFlow AI a question"
              className="df-assistant-input"
            />
            <button
              type="submit"
              disabled={loading || input.trim().length < 2}
              aria-label="Send question"
              className="df-assistant-send"
            >
              <Send size={15} />
            </button>
          </form>
        </section>
      )}

      <div className={`df-assistant-launcher ${open ? "df-assistant-launcher-open" : ""}`}>
        {!open && <span className="df-assistant-tooltip">Ask QueueFlow AI</span>}
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-controls="queueflow-assistant-dialog"
          aria-label={open ? "Close QueueFlow AI Assistant" : "Ask QueueFlow AI"}
          className="df-assistant-fab"
        >
          {open ? <X size={20} /> : <MessageSquare size={20} />}
        </button>
      </div>
    </div>
  );
}
