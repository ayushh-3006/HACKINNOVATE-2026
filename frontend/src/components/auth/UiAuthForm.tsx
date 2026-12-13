"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Lock, Mail, User } from "lucide-react";

interface UiAuthFormProps {
  mode: "login" | "signup";
}

export default function UiAuthForm({ mode }: UiAuthFormProps) {
  const [orgName, setOrgName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const isSignup = mode === "signup";

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmittedMessage(
      isSignup
        ? `Organization workspace preview ready for ${orgName.trim() || "your organization"}. Backend authentication is not connected yet.`
        : "Staff sign-in UI preview verified. Backend authentication is not connected yet."
    );
  }

  return (
    <div className="rounded-xl border border-white/10 bg-[#0e0e12] p-5">
      <button
        type="button"
        onClick={() =>
          setSubmittedMessage(
            "Google sign-in UI preview clicked. Backend authentication is not connected yet."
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
          <>
            <div>
              <label
                htmlFor="auth-org"
                className="mb-1.5 block text-xs font-medium text-white/75"
              >
                Organization name
              </label>
              <div className="relative">
                <Building2
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                />
                <input
                  id="auth-org"
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  placeholder="City Care Center"
                  className="h-[42px] w-full rounded-[10px] border border-white/12 bg-[#15151b] pl-9 pr-3 text-sm text-[#f5f5f7] placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-name"
                className="mb-1.5 block text-xs font-medium text-white/75"
              >
                Admin full name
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
          </>
        )}

        <div>
          <label
            htmlFor="auth-email"
            className="mb-1.5 block text-xs font-medium text-white/75"
          >
            {isSignup ? "Organization email" : "Staff email address"}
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
              placeholder="staff@organization.com"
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
          {isSignup ? "Register organization" : "Sign in to staff console"}{" "}
          <ArrowRight size={15} />
        </button>
      </form>

      {submittedMessage && (
        <div
          role="status"
          className="mt-4 space-y-2.5 rounded-lg border border-indigo-400/30 bg-indigo-500/10 p-3 text-xs text-indigo-200"
        >
          <p>{submittedMessage}</p>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 font-semibold text-[#050505] transition hover:bg-white/90"
          >
            Open Staff Dashboard Preview <ArrowRight size={12} />
          </Link>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3 text-xs text-white/55">
        <Link href="/book" className="hover:text-white">
          Customer Booking →
        </Link>
        <Link href="/queue" className="hover:text-white">
          Public Live Queue →
        </Link>
      </div>
    </div>
  );
}
