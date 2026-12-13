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
  BUSINESS_TYPE_LABELS,
  type BackendOrganizationSummaryDto,
} from "@/lib/backend-types";
import {
  fetchBookingOptions,
  fetchServiceCounters,
  submitBooking,
  type AppointmentPreference,
  type BookingConfirmation,
  type BookingOptionsData,
} from "@/lib/booking-service";
import { ORGANIZATION_INFO, type ServiceCounter } from "@/lib/queue-mock";
import { INDIAN_MOBILE_ERROR, parseIndianMobile } from "@/lib/phone";

type BookingStep = 1 | 2 | 3 | 4;

interface FieldErrors {
  fullName?: string;
  mobileNumber?: string;
  preferredSlotTime?: string;
}

const INDIAN_PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;

function maskPhoneNumber(phone: string): string {
  const trimmed = phone.trim();
  if (trimmed.length <= 4) return "••••";
  return `${"•".repeat(Math.max(4, trimmed.length - 4))}${trimmed.slice(-4)}`;
}

const STEP_LABELS: { step: BookingStep; title: string }[] = [
  { step: 1, title: "Select Service" },
  { step: 2, title: "Select Counter" },
  { step: 3, title: "Customer Details" },
  { step: 4, title: "Digital Token" },
];

function getServiceIcon(serviceName: string) {
  const key = serviceName.toLowerCase();
  if (key.includes("bank")) return Building2;
  if (key.includes("support")) return Headphones;
  if (key.includes("verif") || key.includes("doc")) return FileCheck2;
  return HelpCircle;
}

export default function BookTokenClient() {
  const [options, setOptions] = useState<BookingOptionsData | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [orgSearch, setOrgSearch] = useState("");
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [step, setStep] = useState<BookingStep>(1);
  const [selectedServiceId, setSelectedServiceId] = useState<string>("");
  const [serviceCounters, setServiceCounters] = useState<ServiceCounter[]>([]);
  const [countersLoading, setCountersLoading] = useState(false);
  const [countersError, setCountersError] = useState<string | null>(null);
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

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const urlParams =
          !selectedOrgId && typeof window !== "undefined"
            ? new URLSearchParams(window.location.search)
            : null;
        const orgIdParam = urlParams?.get("organizationId")?.trim();
        const orgSlugParam = urlParams?.get("org")?.trim();

        const data = await fetchBookingOptions({
          organizationId: (selectedOrgId || orgIdParam) || undefined,
          orgSlug: !(selectedOrgId || orgIdParam) ? orgSlugParam : undefined,
        });
        if (cancelled) return;
        setOptions(data);
        if (data.selectedOrganization && data.selectedOrganization.id !== selectedOrgId) {
          setSelectedOrgId(data.selectedOrganization.id);
        }

        const defaultService = data.services[0]?.id ?? "";
        setSelectedServiceId(defaultService);

        const firstActiveCounter =
          data.counters.find((c) => c.status === "active" && c.serviceId === defaultService) ??
          data.counters.find((c) => c.status === "active");
        setSelectedCounterId(firstActiveCounter?.id || "");
        setServiceCounters(
          data.counters.filter((c) => !defaultService || c.serviceId === defaultService)
        );

        const firstOpenSlot = data.slots.find((s) => s.remaining > 0);
        setPreferredSlotTime((prev) => prev || firstOpenSlot?.time || "");
        setOptionsError(null);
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
  }, [reloadKey, selectedOrgId]);

  const organizations: BackendOrganizationSummaryDto[] = useMemo(
    () => options?.organizations ?? [],
    [options]
  );
  const selectedOrganization = options?.selectedOrganization ?? null;
  const filteredOrganizations = useMemo(() => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return organizations;
    return organizations.filter(
      (org) =>
        org.name.toLowerCase().includes(q) ||
        org.slug.toLowerCase().includes(q) ||
        BUSINESS_TYPE_LABELS[org.businessType].toLowerCase().includes(q) ||
        (org.address ?? "").toLowerCase().includes(q)
    );
  }, [organizations, orgSearch]);

  const services = useMemo(() => options?.services ?? [], [options]);
  const counters = useMemo(
    () => (serviceCounters.length > 0 ? serviceCounters : options?.counters ?? []),
    [serviceCounters, options]
  );
  const slots = useMemo(() => options?.slots ?? [], [options]);
  const isLiveApi = options?.dataSource === "api";

  const selectedService = useMemo(
    () => services.find((s) => s.id === selectedServiceId) ?? services[0] ?? null,
    [services, selectedServiceId]
  );

  const selectedCounter = useMemo(
    () => counters.find((c) => c.id === selectedCounterId) ?? null,
    [counters, selectedCounterId]
  );

  const sortedCounters = useMemo(() => {
    const base = serviceCounters.length > 0 || isLiveApi ? serviceCounters : counters;
    if (!selectedService) return base;
    return [...base].sort((a, b) => {
      if (a.status !== b.status) return a.status === "active" ? -1 : 1;
      return a.waitingCount - b.waitingCount;
    });
  }, [serviceCounters, counters, selectedService, isLiveApi]);

  async function loadCountersForSelectedService(serviceId: string) {
    setCountersLoading(true);
    setCountersError(null);
    try {
      const result = await fetchServiceCounters(serviceId, selectedOrganization?.id);
      setServiceCounters(result.counters);
      const firstActive = result.counters.find((c) => c.status === "active");
      setSelectedCounterId(firstActive?.id ?? "");
    } catch (err: unknown) {
      setCountersError(
        err instanceof Error
          ? err.message
          : "Unable to load counters for the selected service."
      );
      setServiceCounters([]);
      setSelectedCounterId("");
    } finally {
      setCountersLoading(false);
    }
  }

  function handleSelectService(serviceId: string) {
    setSelectedServiceId(serviceId);
    setSubmitError(null);
  }

  async function handleNextFromStep1() {
    if (!selectedService) {
      setSubmitError("Please select a service to continue.");
      return;
    }
    setSubmitError(null);
    setStep(2);
    await loadCountersForSelectedService(selectedService.id);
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

    if (trimmedName.length < 1) {
      errors.fullName = "Customer name is required.";
    } else if (trimmedName.length > 120) {
      errors.fullName = "Customer name cannot exceed 120 characters.";
    }

    if (!parseIndianMobile(mobileNumber)) {
      errors.mobileNumber = INDIAN_MOBILE_ERROR;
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
    if (isSubmitting) return;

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
        organizationId: selectedOrganization?.id,
        serviceId: selectedService.id,
        counterId: selectedCounter.id,
        fullName: fullName.trim(),
        mobileNumber: mobileNumber.trim(),
        appointmentPreference: isLiveApi ? "walk-in" : appointmentPreference,
        preferredSlotTime:
          !isLiveApi && appointmentPreference === "appointment"
            ? preferredSlotTime
            : undefined,
        isPriority: isLiveApi ? undefined : isPriority,
        notes: isLiveApi ? undefined : notes.trim() || undefined,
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

  function handleSelectOrganization(orgId: string) {
    if (orgId === selectedOrgId) return;
    setOptionsLoading(true);
    setSubmitError(null);
    setStep(1);
    setSelectedServiceId("");
    setSelectedCounterId("");
    setServiceCounters([]);
    setSelectedOrgId(orgId);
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
              Generate Your Digital Queue Token
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-white/65">
              {selectedOrganization
                ? `${selectedOrganization.name} (${BUSINESS_TYPE_LABELS[selectedOrganization.businessType]})${selectedOrganization.address ? ` · ${selectedOrganization.address}` : ""}`
                : isLiveApi
                  ? "Select an organization, pick an active service and counter, and receive your live digital queue token."
                  : `${ORGANIZATION_INFO.name} · ${ORGANIZATION_INFO.branch}. Follow the steps below to pick your service, choose a counter, and receive your live tracking token.`}
            </p>
          </div>
          <Link
            href={
              selectedOrganization
                ? `/queue?org=${encodeURIComponent(selectedOrganization.slug)}`
                : "/queue"
            }
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10"
          >
            <Tv size={14} className="text-emerald-300" /> Live Queue Board
          </Link>
        </div>

        {/* Organization selector in live API mode */}
        {isLiveApi && organizations.length > 0 && step === 1 && (
          <SurfaceCard>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Choose Clinic, Hospital, or Service Center
                </h2>
                <p className="mt-0.5 text-xs text-white/55">
                  Booking is strictly isolated to the selected organization.
                </p>
              </div>
              {organizations.length > 3 && (
                <input
                  type="text"
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  placeholder="Search organizations..."
                  aria-label="Search organizations"
                  className="h-9 w-full rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white placeholder:text-white/35 sm:w-60 focus:border-indigo-400 focus:outline-none"
                />
              )}
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {filteredOrganizations.map((org) => {
                const active = org.id === selectedOrganization?.id;
                return (
                  <button
                    key={org.id}
                    type="button"
                    onClick={() => handleSelectOrganization(org.id)}
                    className={`rounded-xl border p-3 text-left transition ${
                      active
                        ? "border-indigo-400 bg-indigo-500/15"
                        : "border-white/10 bg-[#15151b] hover:border-white/25"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-white">{org.name}</span>
                      <span className="shrink-0 rounded-full border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-indigo-200">
                        {BUSINESS_TYPE_LABELS[org.businessType]}
                      </span>
                    </div>
                    <div className="mt-1 truncate text-[11px] text-white/55">
                      {org.address || `/${org.slug}`}
                    </div>
                    {org._count && (
                      <div className="mt-1.5 text-[10px] text-white/45">
                        {org._count.services} services · {org._count.counters} counters
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </SurfaceCard>
        )}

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
            message="Checking active service categories and counter availability..."
          />
        ) : optionsError ? (
          <StateNotice
            kind="error"
            title="Could not load booking options"
            message={optionsError}
            action={
              <button
                type="button"
                onClick={() => {
                  setOptionsLoading(true);
                  setOptionsError(null);
                  setReloadKey((k) => k + 1);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-400/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
              >
                <RefreshCw size={13} /> Retry
              </button>
            }
          />
        ) : isLiveApi && organizations.length === 0 ? (
          <StateNotice
            kind="empty"
            title="No organizations are registered yet"
            message="Business owners can register their clinic, hospital, salon, or service center to begin issuing digital tokens."
            action={
              <Link
                href="/register-organization"
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505]"
              >
                Register an Organization
              </Link>
            }
          />
        ) : services.length === 0 ? (
          <StateNotice
            kind="empty"
            title="No active services are available right now"
            message="The service center currently has no active services configured for digital tokens. Please check back later or contact staff."
            action={
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOptionsLoading(true);
                    setReloadKey((k) => k + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <RefreshCw size={13} /> Refresh Services
                </button>
                <Link
                  href="/queue"
                  className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505]"
                >
                  View Live Queue
                </Link>
              </div>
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
                    const Icon = getServiceIcon(service.name);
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
                                {service.activeCounters.length > 0
                                  ? service.activeCounters.join(" · ")
                                  : "Check counters in next step"}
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
                    onClick={() => void handleNextFromStep1()}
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
                      message="Fetching active counters and current queue depth..."
                    />
                  </div>
                ) : countersError ? (
                  <div className="mt-5">
                    <StateNotice
                      kind="error"
                      title="Failed to load counters"
                      message={countersError}
                      action={
                        selectedService && (
                          <button
                            type="button"
                            onClick={() => void loadCountersForSelectedService(selectedService.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-400/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
                          >
                            <RefreshCw size={13} /> Retry
                          </button>
                        )
                      }
                    />
                  </div>
                ) : sortedCounters.length === 0 ? (
                  <div className="mt-5">
                    <StateNotice
                      kind="empty"
                      title="No active counters for this service"
                      message="No counters are currently active for the selected service. Please choose another service or try again later."
                    />
                  </div>
                ) : (
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {sortedCounters.map((counter) => {
                      const isActive = counter.status === "active";
                      const isSelected = counter.id === selectedCounterId && isActive;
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
                    disabled={!selectedCounter || selectedCounter.status !== "active"}
                    onClick={handleNextFromStep2}
                    className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#050505] transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-45"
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
                    Enter your name and Indian mobile number to generate your digital token.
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
                            maxLength={120}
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
                            inputMode="tel"
                            autoComplete="tel"
                            required
                            value={mobileNumber}
                            onChange={(e) => {
                              const next = e.target.value;
                              setMobileNumber(next);
                              if (!next.trim()) {
                                setFieldErrors((prev) => ({ ...prev, mobileNumber: undefined }));
                              } else {
                                setFieldErrors((prev) => ({
                                  ...prev,
                                  mobileNumber: parseIndianMobile(next)
                                    ? undefined
                                    : INDIAN_MOBILE_ERROR,
                                }));
                              }
                            }}
                            placeholder="9876543210 or +91 98765 43210"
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
                      <input
                        id="booking-service-select"
                        type="text"
                        readOnly
                        value={`${selectedService?.name ?? ""} (${selectedCounter?.name ?? ""})`}
                        className="h-10 w-full rounded-xl border border-white/10 bg-[#15151b]/70 px-3 text-sm text-white/85 focus:outline-none"
                      />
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

                    {!isLiveApi && (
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
                    {selectedOrganization && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-white/55">Organization</span>
                        <span className="font-semibold text-white">
                          {selectedOrganization.name}
                        </span>
                      </div>
                    )}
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
                      <span className="text-white/55">Queue Mode</span>
                      <StatusBadge
                        variant={
                          !isLiveApi && isPriority
                            ? "priority"
                            : !isLiveApi && appointmentPreference === "appointment"
                              ? "appointment"
                              : "walk-in"
                        }
                      />
                    </div>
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
                      <StatusBadge variant="waiting" label={confirmation.bookingStatus} />
                    </div>
                    <p className="text-sm text-white/75">
                      {confirmation.organizationName ? `${confirmation.organizationName} · ` : ""}
                      Issued for <strong className="text-white">{confirmation.fullName}</strong> (
                      {maskPhoneNumber(confirmation.mobileNumber)}) · {confirmation.counterName} (
                      {confirmation.desk})
                    </p>
                    {confirmation.backendTokenId && (
                      <p className="font-mono text-[11px] text-white/55">
                        Token UUID: {confirmation.backendTokenId}
                      </p>
                    )}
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
                        <Clock size={16} />
                        {confirmation.estimatedWaitMins !== null
                          ? `~${confirmation.estimatedWaitMins} min`
                          : "Calculating"}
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
                    Track Token Now <ArrowRight size={14} />
                  </Link>
                  <Link
                    href={
                      confirmation.organizationSlug
                        ? `/queue?org=${encodeURIComponent(confirmation.organizationSlug)}`
                        : "/queue"
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white/85 transition hover:bg-white/10"
                  >
                    View Public Queue Board
                  </Link>
                  <button
                    type="button"
                    onClick={handleResetBooking}
                    className="text-xs font-medium text-white/60 hover:text-white"
                  >
                    Book another token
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
