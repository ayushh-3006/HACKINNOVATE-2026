"use client";

import { useState, type FormEvent } from "react";
import { ArrowRight, Lock, Mail, User } from "lucide-react";

interface UiAuthFormProps {
  mode: "login" | "signup";
}

export default function UiAuthForm({ mode }: UiAuthFormProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const isSignup = mode === "signup";

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmittedMessage(
      isSignup
        ? "Account registration UI preview submitted. Authentication API integration is not enabled yet."
        : "Sign-in UI preview submitted. Authentication API integration is not enabled yet."
    );
  }

  return (
    <div className="rounded-xl border border-white/10 bg-[#0e0e12] p-5">
      <button
        type="button"
        onClick={() =>
          setSubmittedMessage(
            "Google sign-in UI preview clicked. Authentication API integration is not enabled yet."
          )
        }
        className="flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] border border-white/15 bg-white/[0.02] text-sm font-medium text-[#f5f5f7] transition hover:bg-white/[0.06]"
      >
        Continue with Google
      </button>

      <div className="my-4 flex items-center gap-3 text-xs text-white/40">
        <span className="h-px flex-1 bg-white/10" />
        <span>or</span>
        <span className="h-px flex-1 bg-white/10" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {isSignup && (
          <div>
            <label
              htmlFor="auth-name"
              className="mb-1.5 block text-xs font-medium text-white/75"
            >
              Full name
            </label>
            <div className="relative">
              <User
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
              />
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Alex Sharma"
                className="h-[42px] w-full rounded-[10px] border border-white/12 bg-[#15151b] pl-9 pr-3 text-sm text-[#f5f5f7] placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="mb-1.5 block text-xs font-medium text-white/75"
          >
            Work email
          </label>
          <div className="relative">
            <Mail
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
            />
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="h-[42px] w-full rounded-[10px] border border-white/12 bg-[#15151b] pl-9 pr-3 text-sm text-[#f5f5f7] placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="auth-password"
            className="mb-1.5 block text-xs font-medium text-white/75"
          >
            Password
          </label>
          <div className="relative">
            <Lock
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
            />
            <input
              id="auth-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="h-[42px] w-full rounded-[10px] border border-white/12 bg-[#15151b] pl-9 pr-3 text-sm text-[#f5f5f7] placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
            />
          </div>
        </div>

        <button
          type="submit"
          className="flex h-[42px] w-full items-center justify-center gap-2 rounded-[10px] bg-white text-sm font-semibold text-[#050505] transition hover:bg-white/90"
        >
          {isSignup ? "Create account" : "Sign in"} <ArrowRight size={15} />
        </button>
      </form>

      {submittedMessage && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-indigo-400/30 bg-indigo-500/10 p-3 text-xs text-indigo-200"
        >
          {submittedMessage}
        </div>
      )}
    </div>
  );
}
