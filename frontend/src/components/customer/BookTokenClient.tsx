"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  Ticket,
  Tv,
  User,
} from "lucide-react";
import PublicShell from "@/components/layout/PublicShell";
import { StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import {
  APPOINTMENT_SLOTS,
  ORGANIZATION_INFO,
  SERVICES,
  createMockToken,
  type LaneType,
  type QueueToken,
} from "@/lib/queue-mock";

export default function BookTokenClient() {
  const [mode, setMode] = useState<"appointment" | "walk-in">("appointment");
  const [serviceId, setServiceId] = useState(SERVICES[0].id);
  const [slotTime, setSlotTime] = useState(APPOINTMENT_SLOTS[0].time);
  const [isPriority, setIsPriority] = useState(false);
  const [visitorName, setVisitorName] = useState("");
  const [contact, setContact] = useState("");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [issuedToken, setIssuedToken] = useState<QueueToken | null>(null);

  const selectedService = SERVICES.find((s) => s.id === serviceId) ?? SERVICES[0];

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (visitorName.trim().length < 2) {
      setFormError("Please enter the visitor's full name (at least 2 characters).");
      return;
    }

    if (mode === "appointment" && !slotTime) {
      setFormError("Please select an available appointment time slot.");
      return;
    }

    setFormError(null);
    setIsSubmitting(true);

    window.setTimeout(() => {
      const lane: LaneType =
        isPriority || serviceId === "priority"
          ? "priority"
          : mode === "appointment"
            ? "appointment"
            : "walk-in";

      const created = createMockToken({
        visitorName,
        serviceId,
        lane,
        slotTime: mode === "appointment" ? slotTime : undefined,
        notes,
      });

      try {
        window.sessionStorage.setItem(
          `queueflow-preview-token-${created.tokenId}`,
          JSON.stringify(created)
        );
      } catch {
        // Ignore storage restrictions in private browsing
      }

      setIssuedToken(created);
      setIsSubmitting(false);
    }, 450);
  }

  return (
    <PublicShell active="book">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
              <Ticket size={12} /> Digital Check-In
            </span>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Book an Appointment or Generate a Digital Token
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-white/65">
              {ORGANIZATION_INFO.name} · {ORGANIZATION_INFO.branch}. Reserve a time slot or join
              the live walk-in queue and track your turn from your phone.
            </p>
          </div>
          <Link
            href="/queue"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10"
          >
            <Tv size={14} className="text-emerald-300" /> View Live Queue
          </Link>
        </div>

        {issuedToken ? (
          <SurfaceCard className="border-emerald-400/30">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <CheckCircle2 size={15} /> Digital Token Issued
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 font-mono text-2xl font-bold text-white">
                    #{issuedToken.tokenId}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge variant={issuedToken.status} />
                    <StatusBadge variant={issuedToken.lane} />
                  </div>
                </div>
                <p className="text-sm text-white/75">
                  Issued for <strong className="text-white">{issuedToken.visitorName}</strong> ·{" "}
                  {issuedToken.serviceName} ({issuedToken.counterName})
                  {issuedToken.slotTime ? ` · Slot ${issuedToken.slotTime}` : ""}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:w-auto">
                <div className="rounded-xl border border-white/10 bg-[#15151b] px-4 py-3">
                  <div className="text-[11px] text-white/50">People Ahead</div>
                  <div className="mt-1 text-xl font-semibold text-white">
                    {issuedToken.position}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#15151b] px-4 py-3">
                  <div className="text-[11px] text-white/50">Est. Wait Time</div>
                  <div className="mt-1 text-xl font-semibold text-emerald-300">
                    ~{issuedToken.estimatedWaitMins} min
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
              <Link
                href={`/track/${issuedToken.tokenId}`}
                className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
              >
                Track Live Queue Position <ArrowRight size={14} />
              </Link>
              <Link
                href="/queue"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white/85 transition hover:bg-white/10"
              >
                Open Public Queue Display
              </Link>
              <button
                type="button"
                onClick={() => {
                  setIssuedToken(null);
                  setVisitorName("");
                  setContact("");
                  setNotes("");
                }}
                className="text-xs font-medium text-white/60 hover:text-white"
              >
                Generate another token
              </button>
            </div>
          </SurfaceCard>
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <SurfaceCard className="lg:col-span-2">
              <div className="flex flex-wrap gap-2 rounded-xl border border-white/10 bg-[#15151b] p-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMode("appointment");
                    setFormError(null);
                  }}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    mode === "appointment"
                      ? "bg-white text-[#050505]"
                      : "text-white/70 hover:text-white"
                  }`}
                >
                  <CalendarClock size={14} /> Book Appointment Slot
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("walk-in");
                    setFormError(null);
                  }}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    mode === "walk-in"
                      ? "bg-white text-[#050505]"
                      : "text-white/70 hover:text-white"
                  }`}
                >
                  <Ticket size={14} /> Instant Walk-In Token
                </button>
              </div>

              {formError && (
                <div className="mt-4">
                  <StateNotice
                    kind="error"
                    title="Check booking details"
                    message={formError}
                  />
                </div>
              )}

              <form onSubmit={handleSubmit} className="mt-5 space-y-5">
                <div>
                  <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-white/60">
                    1. Select Service
                  </label>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {SERVICES.map((service) => {
                      const selected = service.id === serviceId;
                      return (
                        <button
                          key={service.id}
                          type="button"
                          onClick={() => setServiceId(service.id)}
                          className={`rounded-xl border p-3.5 text-left transition ${
                            selected
                              ? "border-indigo-400 bg-indigo-500/15"
                              : "border-white/10 bg-[#15151b] hover:border-white/25"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-white">
                              {service.name}
                            </span>
                            <span className="rounded-md border border-white/15 bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-white/80">
                              ~{service.avgMinutes}m
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-white/55">{service.description}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {mode === "appointment" && (
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-white/60">
                      2. Choose Time Slot (Today)
                    </label>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {APPOINTMENT_SLOTS.map((slot) => {
                        const isFull = slot.remaining === 0;
                        const selected = slotTime === slot.time && !isFull;
                        return (
                          <button
                            key={slot.id}
                            type="button"
                            disabled={isFull}
                            onClick={() => setSlotTime(slot.time)}
                            className={`rounded-xl border px-3 py-2.5 text-left transition ${
                              isFull
                                ? "cursor-not-allowed border-white/5 bg-white/[0.02] opacity-45"
                                : selected
                                  ? "border-indigo-400 bg-indigo-500/15"
                                  : "border-white/10 bg-[#15151b] hover:border-white/25"
                            }`}
                          >
                            <div className="font-mono text-xs font-semibold text-white">
                              {slot.time}
                            </div>
                            <div className="mt-0.5 text-[11px] text-white/55">
                              {isFull ? "Slot full" : `${slot.remaining} spots · ${slot.counterName}`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="visitor-name"
                      className="mb-1.5 block text-xs font-medium text-white/75"
                    >
                      Visitor full name *
                    </label>
                    <div className="relative">
                      <User
                        size={14}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                      />
                      <input
                        id="visitor-name"
                        type="text"
                        required
                        value={visitorName}
                        onChange={(e) => setVisitorName(e.target.value)}
                        placeholder="Ananya Verma"
                        className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="visitor-contact"
                      className="mb-1.5 block text-xs font-medium text-white/75"
                    >
                      Phone or email (optional)
                    </label>
                    <input
                      id="visitor-contact"
                      type="text"
                      value={contact}
                      onChange={(e) => setContact(e.target.value)}
                      placeholder="+91 98XXX XXXXX"
                      className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] px-3 text-sm text-white placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="visitor-notes"
                    className="mb-1.5 block text-xs font-medium text-white/75"
                  >
                    Visit note (optional)
                  </label>
                  <input
                    id="visitor-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Follow-up visit or document verification"
                    className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] px-3 text-sm text-white placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-[#15151b] px-3.5 py-2.5 text-xs text-white/80">
                  <input
                    type="checkbox"
                    checked={isPriority}
                    onChange={(e) => setIsPriority(e.target.checked)}
                    className="h-4 w-4 rounded border-white/25 bg-[#0e0e12]"
                  />
                  Request priority lane (senior citizen, accessibility, or urgent service)
                </label>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-semibold text-[#050505] transition hover:bg-white/90 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin" /> Generating Digital Token...
                    </>
                  ) : mode === "appointment" ? (
                    <>
                      Confirm Appointment &amp; Generate Token <ArrowRight size={15} />
                    </>
                  ) : (
                    <>
                      Generate Walk-In Token Now <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </form>
            </SurfaceCard>

            <div className="space-y-4">
              <SurfaceCard>
                <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Selected Summary
                </div>
                <h2 className="mt-2 text-base font-semibold text-white">{selectedService.name}</h2>
                <p className="mt-1 text-xs text-white/60">{selectedService.description}</p>

                <div className="mt-4 space-y-2.5 border-t border-white/10 pt-4 text-xs">
                  <div className="flex items-center justify-between text-white/75">
                    <span>Assigned Counters</span>
                    <span className="font-medium text-white">
                      {selectedService.activeCounters.join(", ")}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-white/75">
                    <span>Avg. Service Time</span>
                    <span className="font-medium text-white">
                      ~{selectedService.avgMinutes} mins / visitor
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-white/75">
                    <span>Check-In Type</span>
                    <StatusBadge
                      variant={
                        isPriority
                          ? "priority"
                          : mode === "appointment"
                            ? "appointment"
                            : "walk-in"
                      }
                    />
                  </div>
                  {mode === "appointment" && (
                    <div className="flex items-center justify-between text-white/75">
                      <span>Selected Slot</span>
                      <span className="font-mono font-semibold text-indigo-200">{slotTime}</span>
                    </div>
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard>
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Clock size={14} className="text-emerald-300" /> Already have a token?
                </div>
                <p className="mt-1.5 text-xs text-white/60">
                  Jump straight to live token tracking with sample token{" "}
                  <span className="font-mono text-white">#A-104</span>.
                </p>
                <Link
                  href="/track/A-104"
                  className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
                >
                  Track Sample Token #A-104 <ArrowRight size={13} />
                </Link>
              </SurfaceCard>
            </div>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
