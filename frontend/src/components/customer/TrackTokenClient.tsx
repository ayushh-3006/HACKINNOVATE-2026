"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowRight,
  Clock,
  MonitorCheck,
  RefreshCw,
  Search,
  Ticket,
  Tv,
  XCircle,
} from "lucide-react";
import PublicShell from "@/components/layout/PublicShell";
import { StatTile, StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import {
  INITIAL_COUNTERS,
  INITIAL_TOKENS,
  findTokenById,
  normalizeTokenId,
  type QueueToken,
} from "@/lib/queue-mock";

const SAMPLE_IDS = ["A-104", "A-102", "B-205", "P-004"];
const subscribeNoop = () => () => {};

function readStoredTokenJson(normalizedId: string): string | null {
  if (!normalizedId || typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(`queueflow-preview-token-${normalizedId}`);
  } catch {
    return null;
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
  const [lookupInput, setLookupInput] = useState(normalizedId);
  const [isLoading, setIsLoading] = useState(false);
  const [isCancelled, setIsCancelled] = useState(false);

  const storedJson = useSyncExternalStore(
    subscribeNoop,
    () => readStoredTokenJson(normalizedId),
    () => null
  );

  let storedToken: QueueToken | null = null;
  if (storedJson) {
    try {
      storedToken = JSON.parse(storedJson) as QueueToken;
    } catch {
      storedToken = null;
    }
  }

  const token = findTokenById(rawTokenId) ?? storedToken;

  const counter = token
    ? INITIAL_COUNTERS.find((c) => c.id === token.counterId) ?? INITIAL_COUNTERS[1]
    : null;

  function handleLookup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = normalizeTokenId(lookupInput);
    if (!cleaned) return;
    router.push(`/track/${encodeURIComponent(cleaned)}`);
  }

  function handleRefresh() {
    setIsLoading(true);
    window.setTimeout(() => {
      setIsLoading(false);
    }, 450);
  }

  const effectiveStatus = isCancelled ? "cancelled" : token?.status ?? "waiting";
  const progressPercent =
    effectiveStatus === "serving" || effectiveStatus === "completed"
      ? 100
      : effectiveStatus === "next"
        ? 78
        : effectiveStatus === "cancelled"
          ? 0
          : Math.max(20, 100 - (token?.position ?? 2) * 20);

  return (
    <PublicShell active="track">
      <div className="space-y-6">
        <SurfaceCard>
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                <Ticket size={14} /> Live Token Tracker
              </div>
              <h1 className="mt-1.5 text-xl font-semibold text-white sm:text-2xl">
                Track Your Queue Position
              </h1>
              <p className="mt-1 text-xs text-white/60 sm:text-sm">
                Enter your digital token ID to view active counter status and estimated wait time.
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

          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-white/55">
            <span>Try sample tokens:</span>
            {SAMPLE_IDS.map((id) => (
              <Link
                key={id}
                href={`/track/${id}`}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                  normalizedId === id
                    ? "border-indigo-400 bg-indigo-500/20 text-white"
                    : "border-white/10 bg-[#15151b] text-white/75 hover:border-white/25"
                }`}
              >
                #{id}
              </Link>
            ))}
          </div>
        </SurfaceCard>

        {isLoading ? (
          <StateNotice
            kind="loading"
            title="Updating live token status"
            message={`Checking latest queue position for #${normalizedId}...`}
          />
        ) : !token ? (
          <StateNotice
            kind="error"
            title={`Token #${normalizedId || "Unknown"} not found`}
            message="We could not find an active digital token matching that ID. Check the code on your booking confirmation or generate a new token."
            action={
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/track/A-104"
                  className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  View #A-104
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
                      <StatusBadge variant={effectiveStatus} />
                      <StatusBadge variant={token.lane} />
                    </div>
                    <p className="mt-1 text-xs text-white/60">
                      {token.serviceName} · Issued {token.issuedAt}
                      {token.slotTime ? ` · Slot ${token.slotTime}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRefresh}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    <RefreshCw size={13} /> Refresh Status
                  </button>
                  {effectiveStatus !== "cancelled" && effectiveStatus !== "completed" && (
                    <button
                      type="button"
                      onClick={() => setIsCancelled(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                    >
                      <XCircle size={13} /> Leave Queue
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-5">
                <div className="mb-1.5 flex items-center justify-between text-xs text-white/60">
                  <span>Queue Progress</span>
                  <span>
                    {effectiveStatus === "serving"
                      ? "Your turn now — proceed to counter"
                      : effectiveStatus === "cancelled"
                        ? "Turn cancelled"
                        : `${token.position} visitor(s) ahead`}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-500"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            </SurfaceCard>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatTile
                label="Queue Position"
                value={
                  effectiveStatus === "serving"
                    ? "Now Serving"
                    : effectiveStatus === "cancelled"
                      ? "—"
                      : `${token.position} ahead`
                }
                hint="Live turn order"
                icon={<Ticket size={15} />}
              />
              <StatTile
                label="Estimated Wait"
                value={
                  effectiveStatus === "serving" || effectiveStatus === "cancelled"
                    ? "0 min"
                    : `~${token.estimatedWaitMins} min`
                }
                hint="Updated from counter pace"
                icon={<Clock size={15} />}
              />
              <StatTile
                label="Assigned Counter"
                value={token.counterName}
                hint={counter?.desk ?? "Active desk"}
                icon={<MonitorCheck size={15} />}
              />
              <StatTile
                label="Now Serving at Counter"
                value={counter?.currentTokenId ? `#${counter.currentTokenId}` : "Idle"}
                hint={counter?.staffName ? `Staff: ${counter.staffName}` : "Counter standby"}
                icon={<Tv size={15} />}
              />
            </div>

            {isCancelled && (
              <StateNotice
                kind="empty"
                title="You left the queue for this preview token"
                message="Need another turn? Book a new appointment slot or generate a fresh walk-in token anytime."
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

            <SurfaceCard>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Other Active Tokens at {token.counterName}
                  </h3>
                  <p className="mt-0.5 text-xs text-white/60">
                    Quick overview of nearby turns at your assigned counter.
                  </p>
                </div>
                <Link
                  href="/queue"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
                >
                  Open full public queue board <ArrowRight size={13} />
                </Link>
              </div>

              <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
                {INITIAL_TOKENS.filter((item) => item.counterId === token.counterId)
                  .slice(0, 3)
                  .map((item) => (
                    <Link
                      key={item.tokenId}
                      href={`/track/${item.tokenId}`}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#15151b] px-3.5 py-3 transition hover:border-white/25"
                    >
                      <div>
                        <div className="font-mono text-xs font-semibold text-white">
                          #{item.tokenId}
                        </div>
                        <div className="mt-0.5 text-[11px] text-white/55">{item.serviceName}</div>
                      </div>
                      <StatusBadge variant={item.status} />
                    </Link>
                  ))}
              </div>
            </SurfaceCard>
          </div>
        )}
      </div>
    </PublicShell>
  );
}
