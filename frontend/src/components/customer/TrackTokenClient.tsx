"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import {
  ArrowRight,
  Check,
  Clock,
  History,
  Lock,
  MonitorCheck,
  RefreshCw,
  Search,
  Ticket,
  Tv,
} from "lucide-react";
import PublicShell from "@/components/layout/PublicShell";
import { StatTile, StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import { ApiError, IS_BACKEND_CONFIGURED } from "@/lib/api";
import {
  mapBackendTokenStatus,
  type BackendCounterQueueDto,
  type BackendTokenDto,
  type BackendTokenHistoryEventDto,
} from "@/lib/backend-types";
import {
  fetchTrackedTokenDetails,
  useLiveQueueSnapshot,
} from "@/lib/live-queue-service";
import { findTokenById, normalizeTokenId, type TokenStatus } from "@/lib/queue-mock";

const HAS_CLERK_KEY = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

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
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState("—");
  const [manualTick, setManualTick] = useState(0);

  const loadToken = useCallback(
    async (signal?: AbortSignal) => {
      if (!decodedInput) {
        setIsLoading(false);
        return;
      }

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
            ? err.message
            : "Unable to load live token tracking details."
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
    if (!decodedInput) {
      return;
    }

    const controller = new AbortController();
    async function runInitialLoad() {
      await loadToken(controller.signal);
    }
    void runInitialLoad();

    return () => {
      controller.abort();
    };
  }, [decodedInput, manualTick, loadToken]);

  // Poll only while token is WAITING or CALLED; stop automatically when COMPLETED or SKIPPED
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
    }, 7000);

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

  const uiStatus: TokenStatus = token ? mapBackendTokenStatus(token.status) : "waiting";
  const stageIndex = token ? getStageIndex(uiStatus) : -1;
  const isTerminal = token?.status === "COMPLETED" || token?.status === "SKIPPED";
  const isSkipped = token?.status === "SKIPPED";

  const progressPercent = !token
    ? 0
    : token.status === "COMPLETED"
      ? 100
      : token.status === "CALLED"
        ? 72
        : isSkipped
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
                Enter your Token ID (UUID) or display code from your booking · Last synced{" "}
                {lastUpdatedLabel}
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
                  placeholder="Token UUID or C1-001"
                  aria-label="Token ID"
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
            title="Enter a Token ID to track"
            message="Paste the tracking UUID from your booking confirmation, or pick an active token from the Live Queue Board."
            action={
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/queue"
                  className="rounded-xl border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  Open Live Queue Board
                </Link>
                <Link
                  href="/book"
                  className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
                >
                  Book &amp; Get Token
                </Link>
              </div>
            }
          />
        ) : isLoading ? (
          <StateNotice
            kind="loading"
            title="Syncing live token status"
            message={`Fetching current queue position and wait estimate for ${decodedInput}...`}
          />
        ) : error || !token ? (
          <StateNotice
            kind="error"
            title="Token could not be loaded"
            message={
              error ??
              "We could not find a token matching that ID. Check your booking confirmation or generate a new token."
            }
            action={
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsLoading(true);
                    setManualTick((t) => t + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-400/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
                >
                  <RefreshCw size={13} /> Retry
                </button>
                <Link
                  href="/book"
                  className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
                >
                  Get New Token
                </Link>
              </div>
            }
          />
        ) : (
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
                      <StatusBadge variant={uiStatus} />
                    </div>
                    <p className="mt-1 text-xs text-white/60">
                      {token.service.name} · {token.counter.name} (Counter #
                      {token.counter.counterNumber}) · Date {token.queueDate}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setIsLoading(true);
                    setManualTick((t) => t + 1);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/85 hover:bg-white/10"
                >
                  <RefreshCw size={13} /> Refresh
                </button>
              </div>

              {token.status === "CALLED" && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-3 text-xs font-medium text-sky-100"
                >
                  Your token <strong className="font-mono">#{token.displayToken}</strong> has been{" "}
                  <strong>Called</strong>. Please proceed to{" "}
                  <strong>{token.counter.name}</strong> (Counter #{token.counter.counterNumber}).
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
                        : token.status === "SKIPPED"
                          ? "Token skipped"
                          : token.queuePosition !== null && token.queuePosition !== undefined
                            ? `Position #${token.queuePosition} in queue`
                            : "Waiting"}
                  </span>
                </div>

                <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isSkipped
                        ? "bg-rose-400/60"
                        : "bg-gradient-to-r from-indigo-500 via-sky-400 to-emerald-400"
                    }`}
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                {!isSkipped && (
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
                label="Current Token Served"
                value={
                  counterQueue?.calledToken
                    ? `#${counterQueue.calledToken.displayToken}`
                    : "Idle"
                }
                hint={`${token.counter.name} · Counter #${token.counter.counterNumber}`}
                icon={<Tv size={15} />}
              />
              <StatTile
                label="Your Queue Position"
                value={
                  token.status === "CALLED"
                    ? "Called Now"
                    : token.queuePosition === null || token.queuePosition === undefined
                      ? "—"
                      : `#${token.queuePosition} in line`
                }
                hint={
                  token.status === "WAITING" && typeof token.queuePosition === "number"
                    ? `${Math.max(0, token.queuePosition - 1)} ahead of you`
                    : "Backend queue state"
                }
                icon={<Ticket size={15} />}
              />
              <StatTile
                label="Estimated Waiting Time"
                value={
                  token.status === "CALLED"
                    ? "0 min"
                    : token.estimatedWaitMinutes === null ||
                        token.estimatedWaitMinutes === undefined
                      ? "—"
                      : `~${token.estimatedWaitMinutes} min`
                }
                hint={`Avg. ${token.counter.averageServiceMinutes} min/visit`}
                icon={<Clock size={15} />}
              />
              <StatTile
                label="Service & Counter"
                value={token.counter.name}
                hint={token.service.name}
                icon={<MonitorCheck size={15} />}
              />
            </div>

            {isSkipped && (
              <StateNotice
                kind="empty"
                title="This token was marked as Skipped"
                message="Need to rejoin the queue? Generate a new digital token on the booking page."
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

            {/* Chronological TokenEvent history (GET /api/tokens/:id/history) */}
            <SurfaceCard>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                    <History size={14} /> Token Event History
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-white">
                    Status Transitions
                  </h3>
                  <p className="mt-0.5 text-xs text-white/60">
                    Chronological audit trail of status transitions from the backend.
                  </p>
                </div>
                <Link
                  href="/queue"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
                >
                  Open Reception Queue Display <ArrowRight size={13} />
                </Link>
              </div>

              {historyAccess !== "granted" ? (
                <div className="mt-4 flex items-center gap-3 rounded-xl border border-white/10 bg-[#15151b] p-4 text-xs text-white/65">
                  <Lock size={15} className="shrink-0 text-indigo-300" />
                  <span>
                    {historyAccess === "unauthenticated"
                      ? "Detailed staff transition logs are restricted to signed-in staff accounts. Public status, position, and wait estimate remain live above."
                      : "Your account does not have staff permissions to view internal token event logs."}
                  </span>
                </div>
              ) : history.length === 0 ? (
                <div className="mt-4">
                  <StateNotice
                    kind="empty"
                    title="No token events recorded yet"
                    message="Status transitions will appear here in chronological order."
                  />
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-xl border border-white/10 bg-[#15151b]">
                  <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-white/50">
                        <th className="px-4 py-3">Previous Status</th>
                        <th className="px-4 py-3">New Status</th>
                        <th className="px-4 py-3">Staff Member</th>
                        <th className="px-4 py-3 text-right">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {history.map((event) => (
                        <tr key={event.id}>
                          <td className="px-4 py-3">
                            {event.previousStatus ? (
                              <StatusBadge variant={mapBackendTokenStatus(event.previousStatus)} />
                            ) : (
                              <span className="text-white/45">Created</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <StatusBadge variant={mapBackendTokenStatus(event.newStatus)} />
                          </td>
                          <td className="px-4 py-3 text-white/80">
                            {event.staffName ?? "Customer / System"}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-white/60">
                            {new Date(event.createdAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SurfaceCard>
          </div>
        )}
      </div>
    </PublicShell>
  );
}

function MockTrackTokenView({ rawTokenId }: { rawTokenId: string }) {
  const router = useRouter();
  const normalizedId = normalizeTokenId(rawTokenId || "A-104");
  const snapshot = useLiveQueueSnapshot();
  const [lookupInput, setLookupInput] = useState(normalizedId);

  const token = findTokenById(rawTokenId || "A-104", snapshot.tokens);
  const counter = token
    ? snapshot.counters.find((c) => c.id === token.counterId) ?? null
    : null;

  function handleLookup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = normalizeTokenId(lookupInput);
    if (!cleaned) return;
    router.push(`/track/${encodeURIComponent(cleaned)}`);
  }

  return (
    <PublicShell active="track">
      <div className="space-y-6">
        <SurfaceCard>
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h1 className="text-xl font-semibold text-white">Track Your Token</h1>
              <p className="mt-1 text-xs text-white/60">
                Backend API URL is not set; showing local demo state.
              </p>
            </div>
            <form onSubmit={handleLookup} className="flex w-full max-w-sm items-center gap-2">
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="Enter token (e.g. A-104)"
                aria-label="Token ID"
                className="h-10 flex-1 rounded-xl border border-white/12 bg-[#15151b] px-3 font-mono text-xs uppercase text-white"
              />
              <button
                type="submit"
                className="h-10 rounded-xl bg-white px-4 text-xs font-semibold text-[#050505]"
              >
                Track
              </button>
            </form>
          </div>
        </SurfaceCard>

        {!token ? (
          <StateNotice
            kind="error"
            title={`Token #${normalizedId} not found`}
            message="Please enter a valid demo token ID."
          />
        ) : (
          <SurfaceCard>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-white">
                  #{token.tokenId} · {token.visitorName}
                </h2>
                <p className="text-xs text-white/60">
                  {token.serviceName} · {token.counterName} ({counter?.desk ?? ""})
                </p>
              </div>
              <StatusBadge variant={token.status} />
            </div>
          </SurfaceCard>
        )}
      </div>
    </PublicShell>
  );
}
