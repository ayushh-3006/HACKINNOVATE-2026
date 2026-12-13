"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowRight,
  Check,
  Clock,
  History,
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
import {
  cancelCustomerToken,
  refreshLiveQueue,
  stepSimulatedQueue,
  toggleSimulation,
  useLiveQueueSnapshot,
} from "@/lib/live-queue-service";
import { findTokenById, normalizeTokenId, type TokenStatus } from "@/lib/queue-mock";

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
  const rawTokenId = params?.tokenId ?? "";
  const normalizedId = normalizeTokenId(rawTokenId);

  return <TrackTokenView key={normalizedId} rawTokenId={rawTokenId} normalizedId={normalizedId} />;
}

function TrackTokenView({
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
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${
                    snapshot.dataSource === "api"
                      ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                      : "border-indigo-400/35 bg-indigo-500/15 text-indigo-200"
                  }`}
                >
                  {snapshot.dataSource === "api"
                    ? "Live Server Polling"
                    : `Demo Simulation ${snapshot.simulationActive ? "Active" : "Paused"}`}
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

            {snapshot.dataSource === "simulated" && (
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
            )}
          </div>
        </SurfaceCard>

        {snapshot.error && (
          <StateNotice
            kind="error"
            title="Live queue sync error"
            message={snapshot.error}
            action={
              <button
                type="button"
                onClick={() => void refreshLiveQueue()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-400/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
              >
                <RefreshCw size={13} /> Retry Sync
              </button>
            }
          />
        )}

        {actionError && (
          <StateNotice kind="error" title="Could not update token" message={actionError} />
        )}

        {snapshot.isLoading ? (
          <StateNotice
            kind="loading"
            title="Syncing live token status"
            message={`Checking current counter status and queue position for #${normalizedId}...`}
          />
        ) : !token ? (
          <StateNotice
            kind="error"
            title={`Token #${normalizedId || "Unknown"} not found`}
            message="We could not find an active or recent digital token matching that ID. Check your booking confirmation or generate a new token."
            action={
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/track/A-104"
                  className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  Track #A-104
                </Link>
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
                    #{token.tokenId}
                  </span>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-white">{token.visitorName}</h2>
                      <StatusBadge variant={token.status} />
                      <StatusBadge variant={token.lane} />
                    </div>
                    <p className="mt-1 text-xs text-white/60">
                      {token.serviceName} · {token.counterName}
                      {counter?.desk ? ` (${counter.desk})` : ""} · Issued {token.issuedAt}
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

              {token.status === "called" && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-sky-400/40 bg-sky-500/15 px-4 py-3 text-xs font-medium text-sky-100"
                >
                  Your token <strong className="font-mono">#{token.tokenId}</strong> has been{" "}
                  <strong>Called</strong>. Please proceed to{" "}
                  <strong>{token.counterName}</strong> ({counter?.desk ?? "Service Desk"}).
                </div>
              )}

              {/* Clear queue progress indicator */}
              <div className="mt-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/65">
                  <span className="font-medium text-white/85">Queue Progress</span>
                  <span>
                    {token.status === "serving"
                      ? "Currently being served at counter"
                      : token.status === "called"
                        ? `Called to ${token.counterName}`
                        : token.status === "completed"
                          ? "Visit completed"
                          : token.status === "skipped"
                            ? "Turn skipped"
                            : token.status === "cancelled"
                              ? "Booking cancelled"
                              : `${token.position} position(s) in queue`}
                  </span>
                </div>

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
                value={counter?.currentTokenId ? `#${counter.currentTokenId}` : "Standby"}
                hint={`${token.counterName} · ${counter?.staffName ?? "Assigned Staff"}`}
                icon={<Tv size={15} />}
              />
              <StatTile
                label="Your Queue Position"
                value={
                  token.status === "serving"
                    ? "Now Serving"
                    : token.status === "called"
                      ? "Called Now"
                      : token.status === "completed"
                        ? "Completed"
                        : isSkippedOrCancelled
                          ? "—"
                          : `#${token.position} in line`
                }
                hint={
                  token.status === "waiting" || token.status === "next"
                    ? `${Math.max(0, token.position - 1)} ahead of you`
                    : "Current turn status"
                }
                icon={<Ticket size={15} />}
              />
              <StatTile
                label="Estimated Waiting Time"
                value={
                  token.status === "waiting" ||
                  token.status === "next" ||
                  token.status === "called"
                    ? `~${token.estimatedWaitMins} min`
                    : "0 min"
                }
                hint="Synced with counter pace"
                icon={<Clock size={15} />}
              />
              <StatTile
                label="Service & Counter"
                value={token.counterName}
                hint={`${token.serviceName} · ${counter?.desk ?? "Main Desk"}`}
                icon={<MonitorCheck size={15} />}
              />
            </div>

            {isSkippedOrCancelled && (
              <StateNotice
                kind="empty"
                title={
                  token.status === "skipped"
                    ? "This token was marked as Skipped"
                    : "This token has been Cancelled"
                }
                message="Need to rejoin the queue? Book a fresh appointment slot or generate a new walk-in token."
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

            {/* Feature 3: Customer Service History */}
            <SurfaceCard>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                    <History size={14} /> Service History
                  </div>
                  <h3 className="mt-1 text-base font-semibold text-white">
                    Previous Visits &amp; Completed Tokens
                  </h3>
                  <p className="mt-0.5 text-xs text-white/60">
                    Record of your earlier tokens, services visited, and final outcomes.
                  </p>
                </div>
                <Link
                  href="/queue"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
                >
                  Open Reception Queue Display <ArrowRight size={13} />
                </Link>
              </div>

              {snapshot.history.length === 0 ? (
                <div className="mt-4">
                  <StateNotice
                    kind="empty"
                    title="No previous service history yet"
                    message="Once you complete a visit at any service counter, it will appear in your history."
                  />
                </div>
              ) : (
                <div className="mt-4 overflow-x-auto rounded-xl border border-white/10 bg-[#15151b]">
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
              )}
            </SurfaceCard>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
