"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  Headphones,
  HelpCircle,
  Loader2,
  MonitorCheck,
  Phone,
  RefreshCw,
  Ticket,
  Tv,
  User,
} from "lucide-react";
import PublicShell from "@/components/layout/PublicShell";
import { StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import {
  fetchBookingOptions,
  fetchServiceCounters,
  submitBooking,
  type AppointmentPreference,
  type BookingConfirmation,
  type BookingOptionsData,
} from "@/lib/booking-service";
import { ORGANIZATION_INFO, type ServiceCounter } from "@/lib/queue-mock";

type BookingStep = 1 | 2 | 3 | 4;

interface FieldErrors {
  fullName?: string;
  mobileNumber?: string;
  preferredSlotTime?: string;
}

const STEP_LABELS: { step: BookingStep; title: string }[] = [
  { step: 1, title: "Select Service" },
  { step: 2, title: "Select Counter" },
  { step: 3, title: "Customer Details" },
  { step: 4, title: "Digital Token" },
];

function getServiceIcon(serviceId: string) {
  switch (serviceId) {
    case "banking":
      return Building2;
    case "support":
      return Headphones;
    case "verification":
      return FileCheck2;
    default:
      return HelpCircle;
  }
}

export default function BookTokenClient() {
  const [options, setOptions] = useState<BookingOptionsData | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [step, setStep] = useState<BookingStep>(1);
  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [selectedCounterId, setSelectedCounterId] = useState<string>("");

  const [fullName, setFullName] = useState("");
  const [mobileNumber, setMobileNumber] = useState("");
  const [appointmentPreference, setAppointmentPreference] =
    useState<AppointmentPreference>("walk-in");
  const [preferredSlotTime, setPreferredSlotTime] = useState("");
  const [isPriority, setIsPriority] = useState(false);
  const [notes, setNotes] = useState("");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<BookingConfirmation | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [serviceCounters, setServiceCounters] = useState<ServiceCounter[] | null>(null);
  const [countersLoading, setCountersLoading] = useState(false);
  const [countersError, setCountersError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setOptionsLoading(true);
      setOptionsError(null);
      try {
        const data = await fetchBookingOptions();
        if (cancelled) return;
        setOptions(data);

        const defaultService = data.services[0]?.id ?? "";
        setSelectedServiceId((prev) => prev || defaultService);

        const firstActiveCounter =
          data.counters.find((c) => c.status === "active" && c.serviceId === defaultService) ??
          data.counters.find((c) => c.status === "active");
        setSelectedCounterId((prev) => prev || firstActiveCounter?.id || "");

        const firstOpenSlot = data.slots.find((s) => s.remaining > 0);
        setPreferredSlotTime((prev) => prev || firstOpenSlot?.time || "");
      } catch (err: unknown) {
        if (cancelled) return;
        setOptionsError(
          err instanceof Error
            ? err.message
            : "Could not load available services and counters."
        );
      } finally {
        if (!cancelled) setOptionsLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const services = useMemo(() => options?.services ?? [], [options]);
  const counters = useMemo(
    () => serviceCounters ?? options?.counters ?? [],
    [serviceCounters, options]
  );
  const slots = useMemo(() => options?.slots ?? [], [options]);

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) ?? services[0] ?? null,
    [services, selectedServiceId]
  );

  const selectedCounter = useMemo(
    () => counters.find((c) => c.id === selectedCounterId) ?? null,
    [counters, selectedCounterId]
  );

  useEffect(() => {
    if (!selectedServiceId || options?.dataSource !== "api") {
      return;
    }

    let cancelled = false;
    async function loadCountersForService() {
      try {
        const result = await fetchServiceCounters(selectedServiceId);
        if (cancelled) return;
        setServiceCounters(result.counters);
        setCountersError(null);
        const firstActive = result.counters.find((c) => c.status === "active");
        setSelectedCounterId((prev) =>
          result.counters.some((c) => c.id === prev && c.status === "active")
            ? prev
            : firstActive?.id ?? ""
        );
      } catch (err: unknown) {
        if (cancelled) return;
        setServiceCounters([]);
        setCountersError(
          err instanceof Error
            ? err.message
            : "Could not load counters for the selected service."
        );
      } finally {
        if (!cancelled) setCountersLoading(false);
      }
    }

    void loadCountersForService();
    return () => {
      cancelled = true;
    };
  }, [selectedServiceId, options?.dataSource]);

  const sortedCounters = useMemo(() => {
    if (!selectedService) return counters;
    const filtered =
      options?.dataSource === "api"
        ? counters.filter((c) => c.serviceId === selectedService.id)
        : counters;
    return [...filtered].sort((a, b) => {
      const aMatch =
        a.serviceId === selectedService.id || selectedService.activeCounters.includes(a.name);
      const bMatch =
        b.serviceId === selectedService.id || selectedService.activeCounters.includes(b.name);
      if (aMatch !== bMatch) return aMatch ? -1 : 1;
      if (a.status !== b.status) return a.status === "active" ? -1 : 1;
      return a.waitingCount - b.waitingCount;
    });
  }, [counters, selectedService, options?.dataSource]);

  function handleSelectService(serviceId: string) {
    setSelectedServiceId(serviceId);
    setSubmitError(null);
    if (options?.dataSource === "api" && serviceId !== selectedServiceId) {
      setCountersLoading(true);
      setCountersError(null);
    }
    const service = services.find((s) => s.id === serviceId);
    const matchingActive = counters.find(
      (c) =>
        c.status === "active" &&
        (c.serviceId === serviceId || service?.activeCounters.includes(c.name))
    );
    if (matchingActive) {
      setSelectedCounterId(matchingActive.id);
    }
  }

  function handleNextFromStep1() {
    if (!selectedService) {
      setSubmitError("Please select a service to continue.");
      return;
    }
    setSubmitError(null);
    setStep(2);
  }

  function handleNextFromStep2() {
    if (!selectedCounter || selectedCounter.status !== "active") {
      setSubmitError("Please select an active service counter to continue.");
      return;
    }
    setSubmitError(null);
    setStep(3);
  }

  function validateStep3(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedName = fullName.trim();
    const compactPhone = mobileNumber.trim().replace(/[\s-]/g, "");

    if (trimmedName.length < 2) {
      errors.fullName = "Please enter your full name (at least 2 characters).";
    } else if (!/^[a-zA-Z\s.'-]+$/.test(trimmedName)) {
      errors.fullName = "Name should only contain letters, spaces, or basic punctuation.";
    }

    if (!/^(?:\+91|91|0)?[6-9]\d{9}$/.test(compactPhone)) {
      errors.mobileNumber = "Enter a valid 10-digit Indian mobile number (e.g. 9876543210 or +91 9876543210).";
    }

    if (
      options?.supportsAppointments &&
      appointmentPreference === "appointment" &&
      !preferredSlotTime
    ) {
      errors.preferredSlotTime = "Please choose an available appointment time slot.";
    }

    return errors;
  }

  async function handleSubmitDetails(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSubmitting || confirmation) {
      return;
    }

    const errors = validateStep3();
    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      setSubmitError("Please fix the highlighted customer details before generating your token.");
      return;
    }

    if (!selectedService || !selectedCounter || selectedCounter.status !== "active") {
      setSubmitError("Please ensure both a service and an active counter are selected.");
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const result = await submitBooking({
        serviceId: selectedService.id,
        counterId: selectedCounter.id,
        fullName: fullName.trim(),
        mobileNumber: mobileNumber.trim(),
        appointmentPreference,
        preferredSlotTime:
          appointmentPreference === "appointment" ? preferredSlotTime : undefined,
        isPriority,
        notes: notes.trim() || undefined,
      });

      setConfirmation(result);
      setStep(4);
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Unable to generate your digital token right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCopyTrackingLink() {
    if (!confirmation) return;
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}${confirmation.trackingUrl}`
        : confirmation.trackingUrl;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setCopiedLink(false);
    }
  }

  function handleResetBooking() {
    setConfirmation(null);
    setStep(1);
    setFullName("");
    setMobileNumber("");
    setNotes("");
    setIsPriority(false);
    setFieldErrors({});
    setSubmitError(null);
    setCopiedLink(false);
  }

  return (
    <PublicShell active="book">
      <div className="space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
              <Ticket size={12} /> Digital Booking &amp; Token
            </span>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Book an Appointment or Generate Your Token
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-white/65">
              {ORGANIZATION_INFO.name} · {ORGANIZATION_INFO.branch}. Follow the steps below to pick
              your service, choose an available counter, and receive your live tracking token.
            </p>
          </div>
          <Link
            href="/queue"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10"
          >
            <Tv size={14} className="text-emerald-300" /> Live Queue Board
          </Link>
        </div>

        {/* 4-step indicator */}
        <nav aria-label="Booking progress" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {STEP_LABELS.map((item) => {
            const isCurrent = step === item.step;
            const isCompleted = step > item.step;
            return (
              <div
                key={item.step}
                aria-current={isCurrent ? "step" : undefined}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs transition ${
                  isCurrent
                    ? "border-indigo-400/60 bg-indigo-500/15 text-white"
                    : isCompleted
                      ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
                      : "border-white/10 bg-[#0e0e12] text-white/50"
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold ${
                    isCurrent
                      ? "bg-white text-[#050505]"
                      : isCompleted
                        ? "bg-emerald-400 text-[#050505]"
                        : "border border-white/15 bg-[#15151b] text-white/60"
                  }`}
                >
                  {isCompleted ? <Check size={12} /> : item.step}
                </span>
                <span className="truncate font-medium">{item.title}</span>
              </div>
            );
          })}
        </nav>

        {optionsLoading ? (
          <StateNotice
            kind="loading"
            title="Loading available services and counters"
            message="Checking live counter availability and appointment slots..."
          />
        ) : optionsError ? (
          <StateNotice
            kind="error"
            title="Could not load booking options"
            message={optionsError}
            action={
              <button
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-400/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
              >
                <RefreshCw size={13} /> Retry
              </button>
            }
          />
        ) : services.length === 0 ? (
          <StateNotice
            kind="empty"
            title="No services are currently accepting tokens"
            message="Please check back shortly or view the live queue board for branch updates."
            action={
              <Link
                href="/queue"
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505]"
              >
                View Live Queue
              </Link>
            }
          />
        ) : (
          <>
            {submitError && (
              <StateNotice
                kind="error"
                title="Please review your booking"
                message={submitError}
                action={
                  <button
                    type="button"
                    onClick={() => setSubmitError(null)}
                    className="rounded-lg border border-rose-300/35 bg-rose-400/15 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
                  >
                    Dismiss
                  </button>
                }
              />
            )}

            {/* Step 1: Select service */}
            {step === 1 && (
              <SurfaceCard>
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Step 1: Select Service</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Choose the service category you are visiting for today.
                    </p>
                  </div>
                  <span className="text-xs text-white/50">{services.length} services available</span>
                </div>

                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {services.map((service) => {
                    const Icon = getServiceIcon(service.id);
                    const isSelected = service.id === selectedServiceId;
                    return (
                      <button
                        key={service.id}
                        type="button"
                        onClick={() => handleSelectService(service.id)}
                        className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition ${
                          isSelected
                            ? "border-indigo-400 bg-indigo-500/15 shadow-[0_0_0_1px_rgba(129,140,248,0.25)]"
                            : "border-white/10 bg-[#15151b] hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                                isSelected
                                  ? "border-indigo-400/40 bg-indigo-500/20 text-indigo-200"
                                  : "border-white/10 bg-[#0e0e12] text-white/75"
                              }`}
                            >
                              <Icon size={18} />
                            </span>
                            <div>
                              <h3 className="text-sm font-semibold text-white">{service.name}</h3>
                              <div className="mt-0.5 text-[11px] text-white/55">
                                {service.activeCounters.join(" · ")}
                              </div>
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-0.5 font-mono text-[11px] text-white/80">
                            ~{service.avgMinutes} min
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-white/65">
                          {service.description}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <div className="text-xs text-white/60">
                    Selected:{" "}
                    <strong className="text-white">{selectedService?.name ?? "None"}</strong>
                  </div>
                  <button
                    type="button"
                    onClick={handleNextFromStep1}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
                  >
                    Continue to Counter Selection <ArrowRight size={14} />
                  </button>
                </div>
              </SurfaceCard>
            )}

            {/* Step 2: Select counter */}
            {step === 2 && (
              <SurfaceCard>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-semibold text-white">
                      Step 2: Select Available Counter
                    </h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Choose an active counter for{" "}
                      <strong className="text-white">{selectedService?.name}</strong>.
                    </p>
                  </div>
                  <StatusBadge variant="appointment" label={selectedService?.name ?? "Service"} />
                </div>

                {countersLoading ? (
                  <div className="mt-5">
                    <StateNotice
                      kind="loading"
                      title="Loading counters for selected service"
                      message="Checking active service counters and live queue wait times..."
                    />
                  </div>
                ) : countersError ? (
                  <div className="mt-5">
                    <StateNotice
                      kind="error"
                      title="Could not load counters"
                      message={countersError}
                      action={
                        <button
                          type="button"
                          onClick={() => setReloadKey((k) => k + 1)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-400/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
                        >
                          <RefreshCw size={13} /> Retry
                        </button>
                      }
                    />
                  </div>
                ) : sortedCounters.length === 0 ? (
                  <div className="mt-5">
                    <StateNotice
                      kind="empty"
                      title="No counters available"
                      message="All service counters are currently offline. Please try again later."
                    />
                  </div>
                ) : (
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {sortedCounters.map((counter) => {
                      const isActive = counter.status === "active";
                      const isSelected = counter.id === selectedCounterId && isActive;
                      const isRecommended =
                        selectedService &&
                        (counter.serviceId === selectedService.id ||
                          selectedService.activeCounters.includes(counter.name));
                      const estCounterWait =
                        Math.max(1, counter.waitingCount + 1) * counter.avgServiceMins;

                      return (
                        <button
                          key={counter.id}
                          type="button"
                          disabled={!isActive}
                          onClick={() => {
                            setSelectedCounterId(counter.id);
                            setSubmitError(null);
                          }}
                          className={`flex flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition ${
                            !isActive
                              ? "cursor-not-allowed border-white/10 bg-[#15151b]/60 opacity-65"
                              : isSelected
                                ? "border-indigo-400 bg-indigo-500/15 shadow-[0_0_0_1px_rgba(129,140,248,0.25)]"
                                : "border-white/10 bg-[#15151b] hover:border-white/25"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                                  <MonitorCheck size={15} className="text-indigo-300" />
                                  {counter.name}
                                </span>
                                <StatusBadge variant={counter.status} />
                                {isRecommended && isActive && (
                                  <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-200">
                                    Recommended
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 text-xs text-white/60">
                                {counter.desk} · {counter.staffName}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-[10px] uppercase tracking-wider text-white/45">
                                Serving
                              </div>
                              <div className="font-mono text-xs font-semibold text-emerald-300">
                                {counter.currentTokenId ? `#${counter.currentTokenId}` : "Idle"}
                              </div>
                            </div>
                          </div>

                          {counter.pauseNote && !isActive ? (
                            <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                              {counter.pauseNote}
                            </div>
                          ) : (
                            <div className="flex items-center justify-between border-t border-white/10 pt-2.5 text-xs text-white/65">
                              <span>{counter.waitingCount} waiting ahead</span>
                              <span className="font-medium text-white">
                                Est. wait: ~{estCounterWait} min
                              </span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setSubmitError(null);
                      setStep(1);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    <ArrowLeft size={14} /> Back to Services
                  </button>
                  <button
                    type="button"
                    onClick={handleNextFromStep2}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
                  >
                    Continue to Details <ArrowRight size={14} />
                  </button>
                </div>
              </SurfaceCard>
            )}

            {/* Step 3: Customer details */}
            {step === 3 && (
              <div className="grid gap-6 lg:grid-cols-3">
                <SurfaceCard className="lg:col-span-2">
                  <h2 className="text-lg font-semibold text-white">Step 3: Customer Details</h2>
                  <p className="mt-0.5 text-xs text-white/60">
                    Enter your contact information and preferred check-in option.
                  </p>

                  <form onSubmit={handleSubmitDetails} noValidate className="mt-5 space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="booking-full-name"
                          className="mb-1.5 block text-xs font-medium text-white/80"
                        >
                          Full name *
                        </label>
                        <div className="relative">
                          <User
                            size={14}
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                          />
                          <input
                            id="booking-full-name"
                            type="text"
                            required
                            value={fullName}
                            onChange={(e) => {
                              setFullName(e.target.value);
                              if (fieldErrors.fullName) {
                                setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                              }
                            }}
                            placeholder="Ananya Verma"
                            aria-invalid={Boolean(fieldErrors.fullName)}
                            className={`h-10 w-full rounded-xl border bg-[#15151b] pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus:outline-none ${
                              fieldErrors.fullName
                                ? "border-rose-400/70 focus:border-rose-400"
                                : "border-white/12 focus:border-indigo-400"
                            }`}
                          />
                        </div>
                        {fieldErrors.fullName && (
                          <p className="mt-1 text-xs text-rose-300">{fieldErrors.fullName}</p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor="booking-mobile"
                          className="mb-1.5 block text-xs font-medium text-white/80"
                        >
                          Mobile number *
                        </label>
                        <div className="relative">
                          <Phone
                            size={14}
                            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                          />
                          <input
                            id="booking-mobile"
                            type="tel"
                            required
                            value={mobileNumber}
                            onChange={(e) => {
                              setMobileNumber(e.target.value);
                              if (fieldErrors.mobileNumber) {
                                setFieldErrors((prev) => ({ ...prev, mobileNumber: undefined }));
                              }
                            }}
                            placeholder="+91 98765 43210"
                            aria-invalid={Boolean(fieldErrors.mobileNumber)}
                            className={`h-10 w-full rounded-xl border bg-[#15151b] pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus:outline-none ${
                              fieldErrors.mobileNumber
                                ? "border-rose-400/70 focus:border-rose-400"
                                : "border-white/12 focus:border-indigo-400"
                            }`}
                          />
                        </div>
                        {fieldErrors.mobileNumber && (
                          <p className="mt-1 text-xs text-rose-300">{fieldErrors.mobileNumber}</p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="booking-service-select"
                        className="mb-1.5 block text-xs font-medium text-white/80"
                      >
                        Selected service
                      </label>
                      <select
                        id="booking-service-select"
                        value={selectedServiceId}
                        onChange={(e) => handleSelectService(e.target.value)}
                        className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] px-3 text-sm text-white focus:border-indigo-400 focus:outline-none"
                      >
                        {services.map((service) => (
                          <option key={service.id} value={service.id}>
                            {service.name} (~{service.avgMinutes} min avg.)
                          </option>
                        ))}
                      </select>
                    </div>

                    {options?.supportsAppointments && (
                      <div className="space-y-3">
                        <span className="block text-xs font-medium text-white/80">
                          Preferred appointment option
                        </span>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                          <button
                            type="button"
                            onClick={() => {
                              setAppointmentPreference("walk-in");
                              setFieldErrors((prev) => ({
                                ...prev,
                                preferredSlotTime: undefined,
                              }));
                            }}
                            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                              appointmentPreference === "walk-in"
                                ? "border-indigo-400 bg-indigo-500/15 text-white"
                                : "border-white/10 bg-[#15151b] text-white/70 hover:border-white/25"
                            }`}
                          >
                            <Ticket size={15} className="shrink-0 text-indigo-300" />
                            <div>
                              <div className="font-semibold">Instant Walk-In Queue</div>
                              <div className="text-[11px] text-white/55">
                                Join the next available spot now
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAppointmentPreference("appointment")}
                            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs transition ${
                              appointmentPreference === "appointment"
                                ? "border-indigo-400 bg-indigo-500/15 text-white"
                                : "border-white/10 bg-[#15151b] text-white/70 hover:border-white/25"
                            }`}
                          >
                            <CalendarClock size={15} className="shrink-0 text-emerald-300" />
                            <div>
                              <div className="font-semibold">Scheduled Time Slot</div>
                              <div className="text-[11px] text-white/55">
                                Pick a preferred slot today
                              </div>
                            </div>
                          </button>
                        </div>

                        {appointmentPreference === "appointment" && (
                          <div>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                              {slots.map((slot) => {
                                const isFull = slot.remaining === 0;
                                const isSlotSelected =
                                  preferredSlotTime === slot.time && !isFull;
                                return (
                                  <button
                                    key={slot.id}
                                    type="button"
                                    disabled={isFull}
                                    onClick={() => {
                                      setPreferredSlotTime(slot.time);
                                      setFieldErrors((prev) => ({
                                        ...prev,
                                        preferredSlotTime: undefined,
                                      }));
                                    }}
                                    className={`rounded-xl border px-3 py-2 text-left transition ${
                                      isFull
                                        ? "cursor-not-allowed border-white/5 bg-white/[0.02] opacity-45"
                                        : isSlotSelected
                                          ? "border-indigo-400 bg-indigo-500/15"
                                          : "border-white/10 bg-[#15151b] hover:border-white/25"
                                    }`}
                                  >
                                    <div className="font-mono text-xs font-semibold text-white">
                                      {slot.time}
                                    </div>
                                    <div className="mt-0.5 text-[11px] text-white/55">
                                      {isFull ? "Slot full" : `${slot.remaining} left`}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                            {fieldErrors.preferredSlotTime && (
                              <p className="mt-1.5 text-xs text-rose-300">
                                {fieldErrors.preferredSlotTime}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {options?.dataSource !== "api" && (
                      <>
                        <div>
                          <label
                            htmlFor="booking-notes"
                            className="mb-1.5 block text-xs font-medium text-white/80"
                          >
                            Visit note (optional)
                          </label>
                          <input
                            id="booking-notes"
                            type="text"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="e.g. KYC renewal or account passbook update"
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
                          Request priority assistance (senior citizen, accessibility, or urgent case)
                        </label>
                      </>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          setSubmitError(null);
                          setStep(2);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white/85 hover:bg-white/10"
                      >
                        <ArrowLeft size={14} /> Back to Counters
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#050505] transition hover:bg-white/90 disabled:opacity-60"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 size={14} className="animate-spin" /> Generating Token...
                          </>
                        ) : (
                          <>
                            Generate Digital Token <ArrowRight size={14} />
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                </SurfaceCard>

                <SurfaceCard className="h-fit space-y-4">
                  <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                    Booking Summary
                  </div>
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-white/55">Service</span>
                      <span className="font-semibold text-white">{selectedService?.name}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-white/55">Counter</span>
                      <span className="font-semibold text-white">{selectedCounter?.name}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-white/55">Desk</span>
                      <span className="text-white/85">{selectedCounter?.desk}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-white/55">Option</span>
                      <StatusBadge
                        variant={
                          isPriority
                            ? "priority"
                            : appointmentPreference === "appointment"
                              ? "appointment"
                              : "walk-in"
                        }
                      />
                    </div>
                    {appointmentPreference === "appointment" && preferredSlotTime && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-white/55">Preferred Slot</span>
                        <span className="font-mono font-semibold text-indigo-200">
                          {preferredSlotTime}
                        </span>
                      </div>
                    )}
                  </div>
                </SurfaceCard>
              </div>
            )}

            {/* Step 4: Token confirmation */}
            {step === 4 && confirmation && (
              <SurfaceCard className="border-emerald-400/30">
                <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      <CheckCircle2 size={16} /> Step 4: Digital Token Confirmed
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="rounded-2xl border border-emerald-400/35 bg-emerald-500/15 px-5 py-2.5 font-mono text-3xl font-bold tracking-tight text-white">
                        #{confirmation.tokenNumber}
                      </span>
                      <StatusBadge variant="serving" label={confirmation.bookingStatus} />
                    </div>
                    <p className="text-sm text-white/75">
                      Issued for <strong className="text-white">{confirmation.fullName}</strong> (
                      {confirmation.mobileNumber}) · {confirmation.counterName} ({confirmation.desk}
                      )
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-white/10 bg-[#15151b] p-3.5">
                      <div className="text-[11px] text-white/50">Service</div>
                      <div className="mt-1 text-sm font-semibold text-white">
                        {confirmation.serviceName}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#15151b] p-3.5">
                      <div className="text-[11px] text-white/50">Queue Position</div>
                      <div className="mt-1 text-xl font-semibold text-white">
                        {confirmation.queuePosition !== null
                          ? `#${confirmation.queuePosition}`
                          : "—"}
                      </div>
                    </div>
                    <div className="col-span-2 rounded-xl border border-white/10 bg-[#15151b] p-3.5 sm:col-span-1">
                      <div className="text-[11px] text-white/50">Est. Waiting Time</div>
                      <div className="mt-1 flex items-center gap-1.5 text-xl font-semibold text-emerald-300">
                        <Clock size={16} />{" "}
                        {confirmation.estimatedWaitMins !== null
                          ? `~${confirmation.estimatedWaitMins} min`
                          : "—"}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 rounded-xl border border-white/10 bg-[#15151b] p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-white/60">Token Tracking Link</div>
                      <Link
                        href={confirmation.trackingUrl}
                        className="mt-0.5 block truncate font-mono text-xs text-indigo-300 underline-offset-4 hover:underline"
                      >
                        {confirmation.trackingUrl}
                      </Link>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyTrackingLink()}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10"
                    >
                      {copiedLink ? (
                        <>
                          <Check size={13} className="text-emerald-300" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy size={13} /> Copy Tracking Link
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-white/10 pt-5">
                  <Link
                    href={confirmation.trackingUrl}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
                  >
                    Open Live Token Tracker <ArrowRight size={14} />
                  </Link>
                  <Link
                    href="/queue"
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white/85 transition hover:bg-white/10"
                  >
                    View Public Queue Board
                  </Link>
                  <button
                    type="button"
                    onClick={handleResetBooking}
                    className="text-xs font-medium text-white/60 hover:text-white"
                  >
                    Book another appointment
                  </button>
                </div>
              </SurfaceCard>
            )}
          </>
        )}
      </div>
    </PublicShell>
  );
}
