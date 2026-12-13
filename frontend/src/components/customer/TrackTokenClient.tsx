"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  History,
  Lock,
  MonitorCheck,
  Pause,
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
  cancelCustomerToken,
  refreshLiveQueue,
  stepSimulatedQueue,
  toggleSimulation,
  useLiveQueueSnapshot,
} from "@/lib/live-queue-service";
import { findTokenById, normalizeTokenId, type TokenStatus } from "@/lib/queue-mock";
import {
  fetchLiveTokenHistory,
  fetchLiveTrackedToken,
  isValidUuid,
  type LiveTrackedToken,
  type TokenHistoryState,
} from "@/lib/token-tracking-service";

const HAS_CLERK_KEY = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
const LIVE_POLL_INTERVAL_MS = 6000;

const SAMPLE_IDS = [
  { id: "A-104", hint: "Waiting" },
  { id: "A-103", hint: "Called" },
  { id: "A-102", hint: "Serving" },
  { id: "A-101", hint: "Completed" },
  { id: "C-300", hint: "Skipped" },
];

const PROGRESS_STAGES: { key: string; label: string }[] = [
  { key: "joined", label: "Joined" },
  { key: "waiting", label: "Waiting" },
  { key: "called", label: "Called" },
  { key: "serving", label: "Serving" },
  { key: "completed", label: "Completed" },
];

function getStageIndex(status: TokenStatus): number {
  switch (status) {
    case "waiting":
    case "next":
      return 1;
    case "called":
      return 2;
    case "serving":
      return 3;
    case "completed":
      return 4;
    default:
      return -1;
  }
}

export default function TrackTokenClient() {
  const params = useParams<{ tokenId: string }>();
  const rawTokenId = decodeURIComponent(params?.tokenId ?? "").trim();

  if (IS_BACKEND_CONFIGURED) {
    if (HAS_CLERK_KEY) {
      return <ClerkLiveTrackTokenWrapper key={rawTokenId} rawTokenId={rawTokenId} />;
    }
    return (
      <LiveTrackTokenView
        key={rawTokenId}
        rawTokenId={rawTokenId}
        isAuthLoaded
        isSignedIn={false}
        getToken={async () => null}
      />
    );
  }

  const normalizedId = normalizeTokenId(rawTokenId);
  return <MockTrackTokenView key={normalizedId} rawTokenId={rawTokenId} normalizedId={normalizedId} />;
}

function ClerkLiveTrackTokenWrapper({ rawTokenId }: { rawTokenId: string }) {
  const { isLoaded, userId, getToken } = useAuth();
  return (
    <LiveTrackTokenView
      rawTokenId={rawTokenId}
      isAuthLoaded={isLoaded}
      isSignedIn={Boolean(userId)}
      getToken={getToken}
    />
  );
}

function LiveTrackTokenView({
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
  const [lookupInput, setLookupInput] = useState(rawTokenId);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [tokenData, setTokenData] = useState<LiveTrackedToken | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ message: string; status?: number } | null>(null);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string>("—");
  const [reloadTick, setReloadTick] = useState(0);
  const [copiedId, setCopiedId] = useState(false);

  const [historyState, setHistoryState] = useState<TokenHistoryState>({
    status: "idle",
    events: [],
  });

  const activeStatus = tokenData?.backendStatus;
  const shouldPoll = activeStatus === "WAITING" || activeStatus === "CALLED";

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const fetched = await fetchLiveTrackedToken(rawTokenId);
        if (cancelled) return;
        setTokenData(fetched);
        setLoadError(null);
        setLastUpdatedLabel(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
      } catch (err: unknown) {
        if (cancelled) return;
        if (err instanceof ApiError) {
          setLoadError({ message: err.message, status: err.status });
        } else {
          setLoadError({ message: "Unable to load token tracking details." });
        }
        setTokenData(null);
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [rawTokenId, reloadTick]);

  // Poll ONLY while token is WAITING or CALLED; stop on COMPLETED/SKIPPED and clean up on unmount.
  useEffect(() => {
    if (!shouldPoll) return;

    let cancelled = false;
    const intervalId = window.setInterval(() => {
      void fetchLiveTrackedToken(rawTokenId)
        .then((fetched) => {
          if (cancelled) return;
          setTokenData(fetched);
          setLoadError(null);
          setLastUpdatedLabel(
            new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })
          );
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          if (err instanceof ApiError) {
            setLoadError({ message: err.message, status: err.status });
          }
        });
    }, LIVE_POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [rawTokenId, shouldPoll]);

  // Load token event history using Bearer token only if an authenticated staff session exists
  useEffect(() => {
    if (!isAuthLoaded || !tokenData) return;
    let cancelled = false;

    async function loadHistory() {
      const authToken = isSignedIn ? await getToken() : null;
      const res = await fetchLiveTokenHistory(tokenData!.id, authToken);
      if (!cancelled) {
        setHistoryState(res);
      }
    }

    void loadHistory();
    return () => {
      cancelled = true;
    };
  }, [isAuthLoaded, isSignedIn, getToken, tokenData]);

  function handleLookup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmed = lookupInput.trim();
    if (!trimmed) {
      setLookupError("Please enter a token UUID.");
      return;
    }
    if (!isValidUuid(trimmed)) {
      setLookupError(
        "Live tracking uses the token UUID from your booking confirmation (e.g. 550e8400-e29b-41d4-a716-446655440000). Display numbers like C2-001 are not directly queryable."
      );
      return;
    }
    setLookupError(null);
    router.push(`/track/${encodeURIComponent(trimmed)}`);
  }

  function handleManualRefresh() {
    setIsLoading(true);
    setLoadError(null);
    setReloadTick((t) => t + 1);
  }

  async function handleCopyUuid() {
    if (!tokenData) return;
    try {
      await navigator.clipboard.writeText(tokenData.id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 2000);
    } catch {
      setCopiedId(false);
    }
  }

  const stageIndex = tokenData ? getStageIndex(tokenData.status) : -1;
  const isSkipped = tokenData?.backendStatus === "SKIPPED";
  const isCompleted = tokenData?.backendStatus === "COMPLETED";

  const progressPercent = !tokenData
    ? 0
    : isCompleted
      ? 100
      : tokenData.backendStatus === "CALLED"
        ? 70
        : isSkipped
          ? 0
          : tokenData.queuePosition !== null
            ? Math.max(20, 62 - tokenData.queuePosition * 10)
            : 25;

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
                    : isCompleted || isSkipped
                      ? "Polling Stopped (Final Status)"
                      : "Live Backend"}
                </span>
              </div>
              <h1 className="mt-1.5 text-xl font-semibold text-white sm:text-2xl">
                Track Your Live Queue Position
              </h1>
              <p className="mt-1 text-xs text-white/60 sm:text-sm">
                Enter your token UUID from booking confirmation · Last updated {lastUpdatedLabel}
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
                  onChange={(e) => {
                    setLookupInput(e.target.value);
                    if (lookupError) setLookupError(null);
                  }}
                  placeholder="Enter token UUID (xxxxxxxx-xxxx-...)"
                  aria-label="Token UUID"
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

          {lookupError && (
            <p role="alert" className="mt-3 text-xs text-rose-300">
              {lookupError}
            </p>
          )}
        </SurfaceCard>

        {isLoading ? (
          <StateNotice
            kind="loading"
            title="Fetching live token status"
            message="Checking your token position, counter status, and estimated waiting time..."
          />
        ) : loadError ? (
          <StateNotice
            kind="error"
            title={
              loadError.status === 404
                ? "Token not found"
                : loadError.status === 400
                  ? "Invalid token reference"
                  : "Unable to load token tracking"
            }
            message={loadError.message}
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
                  Generate Token
                </Link>
              </div>
            }
          />
        ) : tokenData ? (
          <div className="space-y-6">
            <SurfaceCard>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="rounded-2xl border border-indigo-400/35 bg-indigo-500/15 px-4 py-2 font-mono text-2xl font-bold text-white">
                    #{tokenData.displayToken}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-white">
                        {tokenData.customerName}
                      </h2>
                      <StatusBadge variant={tokenData.status} label={tokenData.backendStatus} />
                    </div>
                    <p className="mt-1 text-xs text-white/60">
                      {tokenData.serviceName} · {tokenData.counterName} (#{tokenData.counterNumber}
                      ) · Queue Date {tokenData.queueDate}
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
                </div>
              </div>

              {tokenData.backendStatus === "CALLED" && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-3 text-xs font-medium text-sky-100"
                >
                  Your token <strong className="font-mono">#{tokenData.displayToken}</strong> has
                  been <strong>CALLED</strong>. Please proceed to{" "}
                  <strong>{tokenData.counterName}</strong> (#{tokenData.counterNumber}).
                </div>
              )}

              {/* Queue progress indicator */}
              <div className="mt-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/65">
                  <span className="font-medium text-white/85">Queue Progress</span>
                  <span>
                    {tokenData.backendStatus === "CALLED"
                      ? `Called to ${tokenData.counterName}`
                      : isCompleted
                        ? "Visit completed"
                        : isSkipped
                          ? "Token skipped"
                          : tokenData.queuePosition !== null
                            ? `Queue position #${tokenData.queuePosition}`
                            : "Waiting in queue"}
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
                  <div className="grid grid-cols-5 gap-1.5 pt-1">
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
                  tokenData.currentCalledDisplayToken
                    ? `#${tokenData.currentCalledDisplayToken}`
                    : tokenData.backendStatus === "CALLED"
                      ? `#${tokenData.displayToken}`
                      : "Standby"
                }
                hint={`${tokenData.counterName} (#${tokenData.counterNumber})`}
                icon={<Tv size={15} />}
              />
              <StatTile
                label="Your Queue Position"
                value={
                  tokenData.backendStatus === "CALLED"
                    ? "Called Now"
                    : isCompleted
                      ? "Completed"
                      : isSkipped
                        ? "Skipped"
                        : tokenData.queuePosition !== null
                          ? `#${tokenData.queuePosition}`
                          : "—"
                }
                hint={
                  tokenData.backendStatus === "WAITING" && tokenData.queuePosition !== null
                    ? `${Math.max(0, tokenData.queuePosition - 1)} waiting ahead`
                    : `Status: ${tokenData.backendStatus}`
                }
                icon={<Ticket size={15} />}
              />
              <StatTile
                label="Estimated Waiting Time"
                value={
                  tokenData.estimatedWaitMinutes !== null
                    ? `${tokenData.estimatedWaitMinutes} min`
                    : "—"
                }
                hint="Calculated by backend queue engine"
                icon={<Clock size={15} />}
              />
              <StatTile
                label="Service & Counter"
                value={tokenData.counterName}
                hint={tokenData.serviceName}
                icon={<MonitorCheck size={15} />}
              />
            </div>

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
                    Chronological audit trail for token #{tokenData.displayToken}.
                  </p>
                </div>
                <Link
                  href="/queue"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
                >
                  Open Public Queue Board <ArrowRight size={13} />
                </Link>
              </div>

              {historyState.status === "loading" ? (
                <div className="mt-4">
                  <StateNotice
                    kind="loading"
                    title="Loading token event history"
                    message="Fetching status transition events..."
                  />
                </div>
              ) : historyState.status === "restricted" ? (
                <div className="mt-4 flex items-start gap-3 rounded-xl border border-white/10 bg-[#15151b] p-4 text-xs text-white/70">
                  <Lock size={16} className="mt-0.5 shrink-0 text-indigo-300" />
                  <div>
                    <div className="font-semibold text-white">Staff authorization required</div>
                    <p className="mt-1 text-white/60">
                      {historyState.message ??
                        "Detailed token event history is restricted to authorized staff accounts."}
                    </p>
                  </div>
                </div>
              ) : historyState.status === "error" ? (
                <div className="mt-4">
                  <StateNotice
                    kind="error"
                    title="Could not load event history"
                    message={historyState.message ?? "Failed to fetch token history."}
                  />
                </div>
              ) : historyState.events.length === 0 ? (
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
                      {historyState.events.map((ev) => (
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
function MockTrackTokenView({
  rawTokenId,
  normalizedId,
}: {
  rawTokenId: string;
  normalizedId: string;
}) {
  const router = useRouter();
  const snapshot = useLiveQueueSnapshot();
  const [lookupInput, setLookupInput] = useState(normalizedId);
  const [actionError, setActionError] = useState<string | null>(null);

  const token = findTokenById(rawTokenId, snapshot.tokens);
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
      : token.status === "serving"
        ? 85
        : token.status === "called"
          ? 68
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

        {!token ? (
          <StateNotice
            kind="error"
            title={`Token #${normalizedId || "Unknown"} not found`}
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
                  <div className="grid grid-cols-5 gap-1.5 pt-1">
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

            <SurfaceCard>
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                Service History (Demo)
              </div>
              <div className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-[#15151b]">
                <table className="w-full min-w-[520px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-white/50">
                      <th className="px-4 py-3">Previous Token</th>
                      <th className="px-4 py-3">Service Name</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3 text-right">Final Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {snapshot.history.map((item) => (
                      <tr key={`${item.tokenNumber}-${item.date}`}>
                        <td className="px-4 py-3 font-mono font-semibold text-white">
                          #{item.tokenNumber}
                        </td>
                        <td className="px-4 py-3 text-white/85">{item.serviceName}</td>
                        <td className="px-4 py-3 text-white/60">{item.date}</td>
                        <td className="px-4 py-3 text-right">
                          <StatusBadge variant={item.finalStatus} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SurfaceCard>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
