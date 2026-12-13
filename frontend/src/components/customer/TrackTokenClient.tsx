"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  History,
  Loader2,
  Lock,
  MonitorCheck,
  Pause,
  Phone,
  Play,
  RefreshCw,
  Search,
  SkipForward,
  Ticket,
  Tv,
  XCircle,
} from "lucide-react";
import PublicShell from "@/components/layout/PublicShell";
import { StatTile, StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import { ApiError, IS_BACKEND_CONFIGURED } from "@/lib/api";
import {
  BUSINESS_TYPE_LABELS,
  mapBackendTokenStatus,
  type BackendCounterQueueDto,
  type BackendTokenDto,
  type BackendTokenHistoryEventDto,
} from "@/lib/backend-types";
import {
  cancelCustomerToken,
  cancelTokenOnServer,
  fetchTrackedTokenDetails,
  refreshLiveQueue,
  stepSimulatedQueue,
  toggleSimulation,
  useLiveQueueSnapshot,
} from "@/lib/live-queue-service";
import { findTokenById, normalizeTokenId, type TokenStatus } from "@/lib/queue-mock";
import { isValidClerkPublishableKey } from "@/lib/clerk-config";

const HAS_CLERK_KEY = isValidClerkPublishableKey(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);
const LIVE_POLL_INTERVAL_MS = 7000;
const INDIAN_PHONE_REGEX = /^(?:\+91|91|0)?[6-9]\d{9}$/;

const SAMPLE_IDS = [
  { id: "A-104", hint: "Waiting" },
  { id: "A-103", hint: "Called" },
  { id: "A-102", hint: "Serving" },
  { id: "A-101", hint: "Completed" },
  { id: "C-300", hint: "Skipped" },
];

const PROGRESS_STAGES: { key: string; label: string }[] = [
  { key: "joined", label: "Booked" },
  { key: "waiting", label: "Waiting" },
  { key: "called", label: "Called" },
  { key: "completed", label: "Completed" },
];

function getStageIndex(status: TokenStatus): number {
  switch (status) {
    case "waiting":
    case "next":
      return 1;
    case "called":
    case "serving":
      return 2;
    case "completed":
      return 3;
    default:
      return -1;
  }
}

export default function TrackTokenClient() {
  const params = useParams<{ tokenId?: string }>();
  const rawTokenId = params?.tokenId ?? "";

  if (!HAS_CLERK_KEY) {
    return (
      <TrackTokenDispatcher
        key={rawTokenId}
        rawTokenId={rawTokenId}
        isAuthLoaded
        isSignedIn={false}
        getToken={async () => null}
      />
    );
  }

  return <ClerkAwareTrackToken key={rawTokenId} rawTokenId={rawTokenId} />;
}

function ClerkAwareTrackToken({ rawTokenId }: { rawTokenId: string }) {
  const { isLoaded, userId, getToken } = useAuth();
  return (
    <TrackTokenDispatcher
      rawTokenId={rawTokenId}
      isAuthLoaded={isLoaded}
      isSignedIn={Boolean(userId)}
      getToken={getToken}
    />
  );
}

function TrackTokenDispatcher({
  rawTokenId,
  isAuthLoaded,
  isSignedIn,
  getToken,
}: {
  rawTokenId: string;
  isAuthLoaded: boolean;
  isSignedIn: boolean;
  getToken: () => Promise<string | null>;
}) {
  if (IS_BACKEND_CONFIGURED) {
    return (
      <ApiTrackTokenView
        rawTokenId={rawTokenId}
        isAuthLoaded={isAuthLoaded}
        isSignedIn={isSignedIn}
        getToken={getToken}
      />
    );
  }

  return <MockTrackTokenView rawTokenId={rawTokenId} />;
}

function ApiTrackTokenView({
  rawTokenId,
  isAuthLoaded,
  isSignedIn,
  getToken,
}: {
  rawTokenId: string;
  isAuthLoaded: boolean;
  isSignedIn: boolean;
  getToken: () => Promise<string | null>;
}) {
  const router = useRouter();
  const decodedInput = rawTokenId ? decodeURIComponent(rawTokenId).trim() : "";

  const [lookupInput, setLookupInput] = useState(decodedInput);
  const [token, setToken] = useState<BackendTokenDto | null>(null);
  const [counterQueue, setCounterQueue] = useState<BackendCounterQueueDto | null>(null);
  const [history, setHistory] = useState<BackendTokenHistoryEventDto[]>([]);
  const [historyAccess, setHistoryAccess] = useState<
    "unauthenticated" | "forbidden" | "granted"
  >("unauthenticated");
  const [isLoading, setIsLoading] = useState(Boolean(decodedInput));
  const [error, setError] = useState<{ message: string; status?: number } | null>(null);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState("—");
  const [manualTick, setManualTick] = useState(0);
  const [copiedId, setCopiedId] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelPhone, setCancelPhone] = useState("");
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelSuccess, setCancelSuccess] = useState<string | null>(null);

  const loadToken = useCallback(
    async (signal?: AbortSignal) => {
      if (!decodedInput) return;

      try {
        let authToken: string | null = null;
        if (isAuthLoaded && isSignedIn) {
          authToken = await getToken();
        }

        const result = await fetchTrackedTokenDetails(decodedInput, authToken, signal);
        if (signal?.aborted) return;

        setToken(result.token);
        setCounterQueue(result.counterQueue);
        setHistory(result.history);
        setHistoryAccess(result.historyAccess);
        setError(null);
        setLastUpdatedLabel(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setToken(null);
        setCounterQueue(null);
        setHistory([]);
        setError(
          err instanceof ApiError
            ? { message: err.message, status: err.status }
            : { message: "Unable to load live token tracking details." }
        );
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
        }
      }
    },
    [decodedInput, isAuthLoaded, isSignedIn, getToken]
  );

  // Initial load + manual refresh
  useEffect(() => {
    if (!decodedInput) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void loadToken(controller.signal);
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [decodedInput, manualTick, loadToken]);

  // Poll ONLY while token is WAITING or CALLED; stop automatically when COMPLETED or SKIPPED
  const shouldPoll = Boolean(
    decodedInput &&
      token &&
      (token.status === "WAITING" || token.status === "CALLED")
  );

  useEffect(() => {
    if (!shouldPoll) return;
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      void loadToken(controller.signal);
    }, LIVE_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(timer);
      controller.abort();
    };
  }, [shouldPoll, loadToken]);

  function handleLookup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = lookupInput.trim().replace(/^#/, "");
    if (!cleaned) return;
    router.push(`/track/${encodeURIComponent(cleaned)}`);
  }

  function handleManualRefresh() {
    setIsLoading(true);
    setError(null);
    setManualTick((t) => t + 1);
  }

  async function handleCopyUuid() {
    if (!token) return;
    try {
      await navigator.clipboard.writeText(token.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(false);
    }
  }

  async function handleConfirmCancel(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!token || isCancelling) return;

    setCancelError(null);
    const requiresPhoneVerification = historyAccess !== "granted";
    const normalizedPhone = cancelPhone.trim().replace(/[\s-]/g, "");

    if (requiresPhoneVerification && !INDIAN_PHONE_REGEX.test(normalizedPhone)) {
      setCancelError("Enter the valid 10-digit Indian mobile number used during booking.");
      return;
    }

    setIsCancelling(true);
    try {
      let authToken: string | null = null;
      if (isAuthLoaded && isSignedIn) {
        authToken = await getToken();
      }

      const updated = await cancelTokenOnServer(token.id, {
        ...(requiresPhoneVerification ? { customerPhone: normalizedPhone } : {}),
        authToken,
      });

      setToken(updated);
      if (updated.updatedQueue && counterQueue) {
        setCounterQueue({
          ...counterQueue,
          calledToken: updated.updatedQueue.calledToken,
          totalWaiting: updated.updatedQueue.totalWaiting,
          waitingTokens: updated.updatedQueue.waitingTokens,
        });
      }
      setShowCancelConfirm(false);
      setCancelPhone("");
      setCancelSuccess(
        `Token #${updated.displayToken} has been cancelled. Remaining queue positions and wait times are updated automatically.`
      );
      setLastUpdatedLabel(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );

      if (historyAccess === "granted") {
        void loadToken();
      }
    } catch (err: unknown) {
      setCancelError(
        err instanceof ApiError
          ? err.message
          : "Unable to cancel token right now. Please try again."
      );
    } finally {
      setIsCancelling(false);
    }
  }

  const uiStatus: TokenStatus = token ? mapBackendTokenStatus(token.status) : "waiting";
  const stageIndex = token ? getStageIndex(uiStatus) : -1;
  const isSkipped = token?.status === "SKIPPED";
  const isCancelled = token?.status === "CANCELLED";
  const isTerminal =
    token?.status === "COMPLETED" || isSkipped || isCancelled;
  const canCancel = Boolean(
    token &&
      (token.status === "WAITING" ||
        (token.status === "CALLED" && historyAccess === "granted"))
  );

  const progressPercent = !token
    ? 0
    : token.status === "COMPLETED"
      ? 100
      : token.status === "CALLED"
        ? 72
        : isSkipped || isCancelled
          ? 0
          : Math.max(22, 65 - (token.queuePosition ?? 1) * 12);

  return (
    <PublicShell active="track">
      <div className="space-y-6">
        <SurfaceCard>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  <Ticket size={14} /> Customer Token Tracking
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                    shouldPoll
                      ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                      : "border-white/15 bg-white/[0.06] text-white/70"
                  }`}
                >
                  {shouldPoll
                    ? "Live Polling Active"
                    : isTerminal
                      ? "Final Status · Polling Stopped"
                      : "Live Server Lookup"}
                </span>
              </div>
              <h1 className="mt-1.5 text-xl font-semibold text-white sm:text-2xl">
                Track Your Live Queue Position
              </h1>
              <p className="mt-1 text-xs text-white/60 sm:text-sm">
                Enter your Token UUID (or active counter token like C1-001) · Last updated{" "}
                {lastUpdatedLabel}
              </p>
            </div>

            <form onSubmit={handleLookup} className="flex w-full max-w-md items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Enter Token UUID or active code (e.g. C1-001)"
                  aria-label="Token UUID or active display token"
                  className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] pl-9 pr-3 font-mono text-xs text-white placeholder:font-sans placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="h-10 shrink-0 rounded-xl bg-white px-4 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
              >
                Track
              </button>
            </form>
          </div>
        </SurfaceCard>

        {!decodedInput ? (
          <StateNotice
            kind="empty"
            title="Enter a token reference to track"
            message="Paste the Token UUID from your booking confirmation (or an active display code like C1-001) to view real-time queue position and estimated wait time."
            action={
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/book"
                  className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
                >
                  Book a Token
                </Link>
                <Link
                  href="/queue"
                  className="rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  View Public Queue
                </Link>
              </div>
            }
          />
        ) : isLoading ? (
          <StateNotice
            kind="loading"
            title="Fetching live token status"
            message="Checking current counter progress, queue position, and estimated wait time..."
          />
        ) : error ? (
          <StateNotice
            kind="error"
            title={
              error.status === 404
                ? "Token not found"
                : error.status === 400
                  ? "Invalid token reference"
                  : "Unable to load token tracking"
            }
            message={error.message}
            action={
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleManualRefresh}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-400/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
                >
                  <RefreshCw size={13} /> Retry
                </button>
                <Link
                  href="/book"
                  className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
                >
                  Generate New Token
                </Link>
              </div>
            }
          />
        ) : token ? (
          <div className="space-y-6">
            <SurfaceCard>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-2xl border border-indigo-400/35 bg-indigo-500/15 px-4 py-2 font-mono text-2xl font-bold text-white">
                    #{token.displayToken}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-white">{token.customerName}</h2>
                      <StatusBadge variant={uiStatus} label={token.status} />
                    </div>
                    <p className="mt-1 text-xs text-white/60">
                      {token.organization
                        ? `${token.organization.name} (${BUSINESS_TYPE_LABELS[token.organization.businessType]}) · `
                        : ""}
                      {token.service.name} · {token.counter.name} (#{token.counter.counterNumber}
                      ) · Queue Date {token.queueDate}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyUuid()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    {copiedId ? (
                      <>
                        <Check size={13} className="text-emerald-300" /> UUID Copied
                      </>
                    ) : (
                      <>
                        <Copy size={13} /> Copy UUID
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    <RefreshCw size={13} /> Refresh
                  </button>
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelError(null);
                        setCancelSuccess(null);
                        setShowCancelConfirm((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/25"
                    >
                      <XCircle size={13} /> Cancel Token
                    </button>
                  )}
                </div>
              </div>

              {cancelSuccess && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-3 text-xs font-medium text-emerald-100"
                >
                  {cancelSuccess}
                </div>
              )}

              {showCancelConfirm && canCancel && (
                <form
                  onSubmit={handleConfirmCancel}
                  className="mt-4 space-y-3 rounded-xl border border-rose-400/35 bg-rose-500/10 p-4"
                >
                  <div className="flex flex-col gap-1">
                    <div className="text-xs font-semibold text-rose-100">
                      Confirm cancellation for Token #{token.displayToken}
                    </div>
                    <p className="text-xs text-rose-100/75">
                      {historyAccess === "granted"
                        ? "This will immediately remove the token from the active queue and update waiting positions for all remaining visitors."
                        : "Enter the mobile number used when booking this token to verify ownership and leave the queue."}
                    </p>
                  </div>

                  {historyAccess !== "granted" && (
                    <div className="max-w-xs">
                      <label htmlFor="cancel-token-phone" className="sr-only">
                        Booking mobile number
                      </label>
                      <div className="relative">
                        <Phone
                          size={13}
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/45"
                        />
                        <input
                          id="cancel-token-phone"
                          type="tel"
                          required
                          value={cancelPhone}
                          onChange={(e) => {
                            setCancelPhone(e.target.value);
                            if (cancelError) setCancelError(null);
                          }}
                          placeholder="Registered 10-digit mobile"
                          className="h-9 w-full rounded-xl border border-white/15 bg-[#0e0e12] pl-8 pr-3 text-xs text-white placeholder:text-white/40 focus:border-rose-300 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {cancelError && (
                    <p role="alert" className="text-xs font-medium text-rose-200">
                      {cancelError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      disabled={isCancelling}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-rose-400 disabled:opacity-60"
                    >
                      {isCancelling ? (
                        <>
                          <Loader2 size={13} className="animate-spin" /> Cancelling...
                        </>
                      ) : (
                        <>
                          <XCircle size={13} /> Confirm Cancellation
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isCancelling}
                      onClick={() => {
                        setShowCancelConfirm(false);
                        setCancelError(null);
                      }}
                      className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white/80 hover:bg-white/10"
                    >
                      Keep Token
                    </button>
                  </div>
                </form>
              )}

              {token.status === "CALLED" && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-3 text-xs font-medium text-sky-100"
                >
                  Your token <strong className="font-mono">#{token.displayToken}</strong> has been{" "}
                  <strong>CALLED</strong>. Please proceed to{" "}
                  <strong>{token.counter.name}</strong> (#{token.counter.counterNumber}).
                </div>
              )}

              <div className="mt-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/65">
                  <span className="font-medium text-white/85">Queue Progress</span>
                  <span>
                    {token.status === "CALLED"
                      ? `Called to ${token.counter.name}`
                      : token.status === "COMPLETED"
                        ? "Visit completed"
                        : isSkipped
                          ? "Token skipped"
                          : isCancelled
                            ? "Token cancelled"
                            : token.queuePosition !== null
                              ? `Queue position #${token.queuePosition}`
                              : "Waiting in queue"}
                  </span>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isSkipped || isCancelled
                        ? "bg-rose-400/60"
                        : "bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400"
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {!isSkipped && !isCancelled && (
                  <div className="grid grid-cols-4 gap-1.5 pt-1">
                    {PROGRESS_STAGES.map((stage, idx) => {
                      const reached = stageIndex >= idx;
                      const current = stageIndex === idx;
                      return (
                        <div key={stage.key} className="flex flex-col items-center gap-1 text-center">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold ${
                              current
                                ? "bg-white text-[#050505]"
                                : reached
                                  ? "bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40"
                                  : "border border-white/10 bg-[#15151b] text-white/40"
                            }`}
                          >
                            {reached && !current ? <Check size={11} /> : idx + 1}
                          </span>
                          <span
                            className={`text-[10px] sm:text-[11px] ${
                              current
                                ? "font-semibold text-white"
                                : reached
                                  ? "text-white/75"
                                  : "text-white/40"
                            }`}
                          >
                            {stage.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </SurfaceCard>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile
                label="Current Token Called"
                value={
                  counterQueue?.calledToken
                    ? `#${counterQueue.calledToken.displayToken}`
                    : token.status === "CALLED"
                      ? `#${token.displayToken}`
                      : "Standby"
                }
                hint={`${token.counter.name} (#${token.counter.counterNumber})`}
                icon={<Tv size={15} />}
              />
              <StatTile
                label="Your Queue Position"
                value={
                  token.status === "CALLED"
                    ? "Called Now"
                    : token.status === "COMPLETED"
                      ? "Completed"
                      : isSkipped
                        ? "Skipped"
                        : isCancelled
                          ? "Cancelled"
                          : token.queuePosition != null
                            ? `#${token.queuePosition}`
                            : "—"
                }
                hint={
                  token.status === "WAITING" && token.queuePosition != null
                    ? `${Math.max(0, token.queuePosition - 1)} waiting ahead`
                    : `Status: ${token.status}`
                }
                icon={<Ticket size={15} />}
              />
              <StatTile
                label="Estimated Waiting Time"
                value={
                  token.estimatedWaitMinutes != null
                    ? `${token.estimatedWaitMinutes} min`
                    : "—"
                }
                hint="Calculated by backend queue engine"
                icon={<Clock size={15} />}
              />
              <StatTile
                label="Service & Counter"
                value={token.counter.name}
                hint={token.service.name}
                icon={<MonitorCheck size={15} />}
              />
            </div>

            {isCancelled && (
              <StateNotice
                kind="empty"
                title="This token has been CANCELLED"
                message="You have left the waiting queue. Remaining tokens have been moved up automatically."
                action={
                  <Link
                    href="/book"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
                  >
                    Book Another Token <ArrowRight size={13} />
                  </Link>
                }
              />
            )}

            {isSkipped && (
              <StateNotice
                kind="empty"
                title="This token was marked as SKIPPED"
                message="You can generate a new digital token if you still need service today."
                action={
                  <Link
                    href="/book"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
                  >
                    Generate New Token <ArrowRight size={13} />
                  </Link>
                }
              />
            )}

            {/* Token History Section (GET /api/tokens/:id/history) */}
            <SurfaceCard>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                    <History size={14} /> Token Event Timeline
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-white">
                    Status Transition History
                  </h3>
                  <p className="mt-0.5 text-xs text-white/60">
                    Chronological audit trail for token #{token.displayToken}.
                  </p>
                </div>
                <Link
                  href={
                    token.organization?.slug
                      ? `/queue?org=${encodeURIComponent(token.organization.slug)}`
                      : "/queue"
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
                >
                  Open Public Queue Board <ArrowRight size={13} />
                </Link>
              </div>

              {historyAccess !== "granted" ? (
                <div className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-[#15151b] p-4 text-xs text-white/70">
                  <Lock size={16} className="mt-0.5 shrink-0 text-indigo-300" />
                  <div>
                    <div className="font-semibold text-white">Staff authorization required</div>
                    <p className="mt-1 text-white/60">
                      Detailed token event history is restricted to authorized staff accounts.
                      Your live token status above remains up to date.
                    </p>
                  </div>
                </div>
              ) : history.length === 0 ? (
                <div className="mt-4">
                  <StateNotice
                    kind="empty"
                    title="No token events recorded yet"
                    message="Status transitions for this token will appear here once logged."
                  />
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-xl border border-white/10 bg-[#15151b]">
                  <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-white/50">
                        <th className="px-4 py-3">Timestamp</th>
                        <th className="px-4 py-3">Transition</th>
                        <th className="px-4 py-3 text-right">Updated By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {history.map((ev) => (
                        <tr key={ev.id}>
                          <td className="px-4 py-3 font-mono text-white/75">
                            {new Date(ev.createdAt).toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-white">
                            {ev.previousStatus ? `${ev.previousStatus} → ` : ""}
                            <strong>{ev.newStatus}</strong>
                          </td>
                          <td className="px-4 py-3 text-right text-white/65">
                            {ev.staffName ?? "System / Customer"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SurfaceCard>
          </div>
        ) : null}
      </div>
    </PublicShell>
  );
}

/**
 * Local demo/mock tracking view used ONLY when NEXT_PUBLIC_API_URL is unset.
 */
function MockTrackTokenView({ rawTokenId }: { rawTokenId: string }) {
  const normalizedId = rawTokenId ? normalizeTokenId(rawTokenId) : "";
  const router = useRouter();
  const snapshot = useLiveQueueSnapshot();
  const [lookupInput, setLookupInput] = useState(normalizedId);
  const [actionError, setActionError] = useState<string | null>(null);

  const token = normalizedId ? findTokenById(rawTokenId, snapshot.tokens) : null;
  const counter = token
    ? snapshot.counters.find((c) => c.id === token.counterId) ?? null
    : null;

  function handleLookup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = normalizeTokenId(lookupInput);
    if (!cleaned) return;
    router.push(`/track/${encodeURIComponent(cleaned)}`);
  }

  async function handleCancel() {
    if (!token) return;
    setActionError(null);
    try {
      await cancelCustomerToken(token.tokenId);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Could not cancel token.");
    }
  }

  const stageIndex = token ? getStageIndex(token.status) : -1;
  const isSkippedOrCancelled =
    token?.status === "skipped" || token?.status === "cancelled";

  const progressPercent = !token
    ? 0
    : token.status === "completed"
      ? 100
      : token.status === "serving" || token.status === "called"
        ? 72
        : isSkippedOrCancelled
          ? 0
          : Math.max(20, 60 - token.position * 12);

  return (
    <PublicShell active="track">
      <div className="space-y-6">
        <SurfaceCard>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  <Ticket size={14} /> Customer Token Tracking
                </span>
                <span className="rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-indigo-200">
                  Demo Simulation {snapshot.simulationActive ? "Active" : "Paused"}
                </span>
              </div>
              <h1 className="mt-1.5 text-xl font-semibold text-white sm:text-2xl">
                Track Your Live Queue Position
              </h1>
              <p className="mt-1 text-xs text-white/60 sm:text-sm">
                View currently serving tokens, your place in line, and updated waiting time · Last
                updated {snapshot.lastUpdatedLabel}
              </p>
            </div>

            <form onSubmit={handleLookup} className="flex w-full max-w-sm items-center gap-2">
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                />
                <input
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="Enter token (e.g. A-104)"
                  aria-label="Token ID"
                  className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] pl-9 pr-3 font-mono text-xs uppercase text-white placeholder:normal-case placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="h-10 shrink-0 rounded-xl bg-white px-4 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
              >
                Track
              </button>
            </form>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-white/55">
              <span>Sample tokens:</span>
              {SAMPLE_IDS.map((sample) => (
                <Link
                  key={sample.id}
                  href={`/track/${sample.id}`}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                    normalizedId === sample.id
                      ? "border-indigo-400 bg-indigo-500/20 text-white"
                      : "border-white/10 bg-[#15151b] text-white/75 hover:border-white/25"
                  }`}
                >
                  #{sample.id} <span className="font-sans text-white/45">({sample.hint})</span>
                </Link>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleSimulation}
                className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#15151b] px-2.5 py-1 text-[11px] font-medium text-white/80 hover:border-white/25"
              >
                {snapshot.simulationActive ? (
                  <>
                    <Pause size={11} /> Pause Demo Tick
                  </>
                ) : (
                  <>
                    <Play size={11} /> Resume Demo Tick
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={stepSimulatedQueue}
                className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#15151b] px-2.5 py-1 text-[11px] font-medium text-white/80 hover:border-white/25"
              >
                <SkipForward size={11} /> Advance Turn
              </button>
            </div>
          </div>
        </SurfaceCard>

        {actionError && (
          <StateNotice kind="error" title="Could not update token" message={actionError} />
        )}

        {!normalizedId ? (
          <StateNotice
            kind="empty"
            title="Select or enter a sample token"
            message="Choose one of the sample tokens above or enter a token ID to preview live tracking."
          />
        ) : !token ? (
          <StateNotice
            kind="error"
            title={`Token #${normalizedId} not found`}
            message="We could not find an active or recent digital token matching that ID."
            action={
              <Link
                href="/book"
                className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
              >
                Get New Token
              </Link>
            }
          />
        ) : (
          <div className="space-y-6">
            <SurfaceCard>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-2xl border border-indigo-400/35 bg-indigo-500/15 px-4 py-2 font-mono text-2xl font-bold text-white">
                    #{token.tokenId}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-white">{token.visitorName}</h2>
                      <StatusBadge variant={token.status} />
                      <StatusBadge variant={token.lane} />
                    </div>
                    <p className="mt-1 text-xs text-white/60">
                      {token.serviceName} · {token.counterName} · Issued {token.issuedAt}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void refreshLiveQueue()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    <RefreshCw size={13} /> Refresh
                  </button>
                  {(token.status === "waiting" ||
                    token.status === "next" ||
                    token.status === "called") && (
                    <button
                      type="button"
                      onClick={() => void handleCancel()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                    >
                      <XCircle size={13} /> Leave Queue
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-6 space-y-3">
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isSkippedOrCancelled
                        ? "bg-rose-400/60"
                        : "bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400"
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                {!isSkippedOrCancelled && (
                  <div className="grid grid-cols-4 gap-1.5 pt-1">
                    {PROGRESS_STAGES.map((stage, idx) => {
                      const reached = stageIndex >= idx;
                      const current = stageIndex === idx;
                      return (
                        <div key={stage.key} className="flex flex-col items-center gap-1 text-center">
                          <span
                            className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold ${
                              current
                                ? "bg-white text-[#050505]"
                                : reached
                                  ? "bg-emerald-500/25 text-emerald-200 ring-1 ring-emerald-400/40"
                                  : "border border-white/10 bg-[#15151b] text-white/40"
                            }`}
                          >
                            {reached && !current ? <Check size={11} /> : idx + 1}
                          </span>
                          <span
                            className={`text-[10px] sm:text-[11px] ${
                              current ? "font-semibold text-white" : "text-white/55"
                            }`}
                          >
                            {stage.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </SurfaceCard>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile
                label="Current Token Served"
                value={counter?.currentTokenId ? `#${counter.currentTokenId}` : "Standby"}
                hint={token.counterName}
                icon={<Tv size={15} />}
              />
              <StatTile
                label="Your Queue Position"
                value={isSkippedOrCancelled ? "—" : `#${token.position} in line`}
                hint="Demo queue position"
                icon={<Ticket size={15} />}
              />
              <StatTile
                label="Estimated Waiting Time"
                value={`~${token.estimatedWaitMins} min`}
                hint="Demo estimate"
                icon={<Clock size={15} />}
              />
              <StatTile
                label="Service & Counter"
                value={token.counterName}
                hint={token.serviceName}
                icon={<MonitorCheck size={15} />}
              />
            </div>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
