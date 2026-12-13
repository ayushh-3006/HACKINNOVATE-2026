"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  MonitorCheck,
  Pause,
  Play,
  RefreshCw,
  Search,
  SkipForward,
  Ticket,
  Users,
} from "lucide-react";
import StaffShell, { type StaffSection } from "@/components/layout/StaffShell";
import { StatTile, StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import {
  ORGANIZATION_INFO,
  type AppointmentSlot,
  type QueueToken,
  type ServiceCounter,
  type TokenStatus,
} from "@/lib/queue-mock";
import {
  fetchStaffDashboardData,
  requestCallNextToken,
  requestCompleteToken,
  requestSkipToken,
  requestToggleCounter,
} from "@/lib/staff-queue-service";

export default function StaffDashboardClient() {
  const [section, setSection] = useState<StaffSection>("overview");
  const [counters, setCounters] = useState<ServiceCounter[]>([]);
  const [tokens, setTokens] = useState<QueueToken[]>([]);
  const [slots, setSlots] = useState<AppointmentSlot[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TokenStatus>("all");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await fetchStaffDashboardData();
        if (cancelled) return;
        setCounters(data.counters);
        setTokens(data.tokens);
        setSlots(data.slots);
      } catch (err: unknown) {
        if (cancelled) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : "Unable to load staff dashboard data."
        );
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const waitingTokens = useMemo(
    () =>
      tokens.filter(
        (t) => t.status === "waiting" || t.status === "next" || t.status === "called"
      ),
    [tokens]
  );

  const servingTokens = useMemo(
    () => tokens.filter((t) => t.status === "serving"),
    [tokens]
  );

  const completedTokensCount = useMemo(
    () => tokens.filter((t) => t.status === "completed").length,
    [tokens]
  );

  const activeCounters = useMemo(
    () => counters.filter((c) => c.status === "active"),
    [counters]
  );

  const avgWaitMins = useMemo(() => {
    if (waitingTokens.length === 0) return 0;
    const sum = waitingTokens.reduce((acc, t) => acc + t.estimatedWaitMins, 0);
    return Math.round(sum / waitingTokens.length);
  }, [waitingTokens]);

  const filteredTokens = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tokens.filter((t) => {
      const matchesStatus = statusFilter === "all" || t.status === statusFilter;
      const matchesQuery =
        !q ||
        t.tokenId.toLowerCase().includes(q) ||
        t.visitorName.toLowerCase().includes(q) ||
        t.serviceName.toLowerCase().includes(q) ||
        t.counterName.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [tokens, searchQuery, statusFilter]);

  const appointmentTokens = useMemo(
    () => tokens.filter((t) => t.lane === "appointment"),
    [tokens]
  );

  async function handleToggleCounter(counterId: string) {
    const targetCounter = counters.find((c) => c.id === counterId);
    if (!targetCounter) return;
    const nextIsActive = targetCounter.status !== "active";

    setActionError(null);
    setBusyAction(`toggle-${counterId}`);
    try {
      await requestToggleCounter(counterId, nextIsActive);
      setCounters((prev) =>
        prev.map((c) =>
          c.id === counterId
            ? {
                ...c,
                status: nextIsActive ? "active" : "paused",
                pauseNote: nextIsActive ? undefined : "Paused by staff",
              }
            : c
        )
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to update counter status.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCallNextForCounter(counterId: string) {
    const targetCounter = counters.find((c) => c.id === counterId);
    if (!targetCounter) return;

    if (targetCounter.status === "paused") {
      setActionError(
        `${targetCounter.name} is currently paused. Resume the counter before calling the next token.`
      );
      return;
    }

    const nextCandidate = tokens.find(
      (t) =>
        t.counterId === counterId &&
        (t.status === "called" || t.status === "next" || t.status === "waiting")
    );

    if (!nextCandidate) {
      setActionError(`No waiting tokens are queued for ${targetCounter.name}.`);
      return;
    }

    setActionError(null);
    setBusyAction(`call-${counterId}`);
    try {
      await requestCallNextToken(counterId);
      setTokens((prev) =>
        prev.map((t) => {
          if (t.counterId === counterId && t.status === "serving") {
            return { ...t, status: "completed", position: 0, estimatedWaitMins: 0 };
          }
          if (t.tokenId === nextCandidate.tokenId) {
            return { ...t, status: "serving", position: 0, estimatedWaitMins: 0 };
          }
          return t;
        })
      );

      setCounters((prev) =>
        prev.map((c) =>
          c.id === counterId
            ? {
                ...c,
                currentTokenId: nextCandidate.tokenId,
                waitingCount: Math.max(0, c.waitingCount - 1),
                servedToday: c.servedToday + (c.currentTokenId ? 1 : 0),
              }
            : c
        )
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to call next token.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCallSpecificToken(token: QueueToken) {
    const counter = counters.find((c) => c.id === token.counterId);
    if (counter?.status === "paused") {
      setActionError(`${counter.name} is paused. Resume it before calling #${token.tokenId}.`);
      return;
    }

    setActionError(null);
    setBusyAction(`call-token-${token.tokenId}`);
    try {
      await requestCallNextToken(token.counterId);
      setTokens((prev) =>
        prev.map((t) => {
          if (t.counterId === token.counterId && t.status === "serving" && t.tokenId !== token.tokenId) {
            return { ...t, status: "completed", position: 0, estimatedWaitMins: 0 };
          }
          if (t.tokenId === token.tokenId) {
            return { ...t, status: "serving", position: 0, estimatedWaitMins: 0 };
          }
          return t;
        })
      );
      setCounters((prev) =>
        prev.map((c) =>
          c.id === token.counterId
            ? {
                ...c,
                currentTokenId: token.tokenId,
                waitingCount: Math.max(0, c.waitingCount - 1),
                servedToday: c.servedToday + (c.currentTokenId ? 1 : 0),
              }
            : c
        )
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Could not call token.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCompleteToken(tokenId: string) {
    const target = tokens.find((t) => t.tokenId === tokenId);
    if (!target) return;

    setActionError(null);
    setBusyAction(`complete-${tokenId}`);
    try {
      await requestCompleteToken(target.backendId ?? tokenId);
      setTokens((prev) =>
        prev.map((t) =>
          t.tokenId === tokenId
            ? { ...t, status: "completed", position: 0, estimatedWaitMins: 0 }
            : t
        )
      );
      setCounters((prev) =>
        prev.map((c) =>
          c.id === target.counterId && c.currentTokenId === tokenId
            ? { ...c, currentTokenId: null, servedToday: c.servedToday + 1 }
            : c
        )
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to mark token completed.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSkipToken(tokenId: string) {
    const target = tokens.find((t) => t.tokenId === tokenId);
    if (!target) return;

    setActionError(null);
    setBusyAction(`skip-${tokenId}`);
    try {
      await requestSkipToken(target.backendId ?? tokenId);
      setTokens((prev) =>
        prev.map((t) =>
          t.tokenId === tokenId
            ? { ...t, status: "skipped", position: 0, estimatedWaitMins: 0 }
            : t
        )
      );
      setCounters((prev) =>
        prev.map((c) => {
          if (c.id !== target.counterId) return c;
          return {
            ...c,
            currentTokenId: c.currentTokenId === tokenId ? null : c.currentTokenId,
            waitingCount:
              target.status === "waiting" || target.status === "next"
                ? Math.max(0, c.waitingCount - 1)
                : c.waitingCount,
          };
        })
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to skip token.");
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <StaffShell
      activeSection={section}
      onSelectSection={setSection}
      waitingCount={waitingTokens.length}
      activeCountersCount={activeCounters.length}
    >
      <SurfaceCard>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
              <MonitorCheck size={14} /> Staff Queue Console
            </div>
            <h1 className="mt-1.5 text-xl font-semibold text-white sm:text-2xl">
              {ORGANIZATION_INFO.name}
            </h1>
            <p className="mt-1 text-xs text-white/60 sm:text-sm">
              {ORGANIZATION_INFO.branch} · {ORGANIZATION_INFO.hours}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10 disabled:opacity-60"
            >
              <RefreshCw size={13} className={isLoading ? "animate-spin" : ""} />
              {isLoading ? "Syncing..." : "Refresh Queue"}
            </button>
            <Link
              href="/book"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
            >
              Issue Token <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </SurfaceCard>

      {actionError && (
        <StateNotice
          kind="error"
          title="Counter action could not be completed"
          message={actionError}
          action={
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="rounded-lg border border-rose-300/35 bg-rose-400/15 px-3 py-1.5 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
            >
              Dismiss
            </button>
          }
        />
      )}

      {isLoading ? (
        <StateNotice
          kind="loading"
          title="Loading staff dashboard"
          message="Fetching active service counters, live queue tokens, and wait-time overview..."
        />
      ) : loadError ? (
        <StateNotice
          kind="error"
          title="Failed to load dashboard"
          message={loadError}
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
      ) : (
        <>
          {section === "overview" && (
            <>
              {/* 1. Overview (5 metrics) */}
              <section aria-label="Queue overview metrics" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                <StatTile
                  label="Total Tokens Today"
                  value={tokens.length}
                  hint="Issued across all services"
                  icon={<Ticket size={15} />}
                />
                <StatTile
                  label="Waiting Customers"
                  value={waitingTokens.length}
                  hint="Waiting or up next"
                  icon={<Users size={15} />}
                />
                <StatTile
                  label="Currently Serving"
                  value={servingTokens.length}
                  hint={`Across ${activeCounters.length} active counters`}
                  icon={<MonitorCheck size={15} />}
                />
                <StatTile
                  label="Completed Tokens"
                  value={completedTokensCount}
                  hint="Marked served today"
                  icon={<CheckCircle2 size={15} />}
                />
                <StatTile
                  label="Avg. Waiting Time"
                  value={`${avgWaitMins} min`}
                  hint="Current queue estimate"
                  icon={<Clock size={15} />}
                />
              </section>

              {/* 4. Service Counter Section */}
              <SurfaceCard>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">Service Counters</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Counter assignments, currently serving tokens, and staff queue controls.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection("counters")}
                    className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                  >
                    Expand counters →
                  </button>
                </div>

                <CountersGrid
                  counters={counters}
                  busyAction={busyAction}
                  onToggle={handleToggleCounter}
                  onCallNext={handleCallNextForCounter}
                  onComplete={handleCompleteToken}
                />
              </SurfaceCard>

              {/* 2 & 3. Current Queue Table + Controls */}
              <SurfaceCard>
                <QueueTableSection
                  tokens={filteredTokens}
                  searchQuery={searchQuery}
                  statusFilter={statusFilter}
                  busyAction={busyAction}
                  onSearchChange={setSearchQuery}
                  onStatusChange={setStatusFilter}
                  onResetFilters={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                  }}
                  onCallToken={handleCallSpecificToken}
                  onCompleteToken={handleCompleteToken}
                  onSkipToken={handleSkipToken}
                />
              </SurfaceCard>
            </>
          )}

          {section === "tokens" && (
            <SurfaceCard>
              <QueueTableSection
                tokens={filteredTokens}
                searchQuery={searchQuery}
                statusFilter={statusFilter}
                busyAction={busyAction}
                onSearchChange={setSearchQuery}
                onStatusChange={setStatusFilter}
                onResetFilters={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                }}
                onCallToken={handleCallSpecificToken}
                onCompleteToken={handleCompleteToken}
                onSkipToken={handleSkipToken}
              />
            </SurfaceCard>
          )}

          {section === "counters" && (
            <SurfaceCard>
              <div>
                <h2 className="text-base font-semibold text-white">Service Counters</h2>
                <p className="mt-0.5 text-xs text-white/60">
                  Manage counter status, staff assignments, and active token progression.
                </p>
              </div>
              <CountersGrid
                counters={counters}
                busyAction={busyAction}
                onToggle={handleToggleCounter}
                onCallNext={handleCallNextForCounter}
                onComplete={handleCompleteToken}
              />
            </SurfaceCard>
          )}

          {section === "appointments" && (
            <div className="space-y-6">
              <SurfaceCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-white">Today&apos;s Time Slots</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Scheduled appointment windows and remaining slot availability.
                    </p>
                  </div>
                  <Link
                    href="/book"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    <CalendarClock size={13} /> Open Booking Page
                  </Link>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {slots.map((slot) => (
                    <div
                      key={slot.id}
                      className="rounded-xl border border-white/10 bg-[#15151b] p-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-sm font-semibold text-white">
                          {slot.time}
                        </span>
                        <StatusBadge
                          variant={slot.remaining > 0 ? "active" : "cancelled"}
                          label={slot.remaining > 0 ? `${slot.remaining} open` : "Full"}
                        />
                      </div>
                      <div className="mt-1.5 text-xs text-white/55">{slot.counterName}</div>
                    </div>
                  ))}
                </div>
              </SurfaceCard>

              <SurfaceCard>
                <h2 className="text-base font-semibold text-white">Scheduled Appointments</h2>
                <p className="mt-0.5 text-xs text-white/60">
                  Visitors who booked a time slot linked to a digital token.
                </p>

                {appointmentTokens.length === 0 ? (
                  <div className="mt-4">
                    <StateNotice
                      kind="empty"
                      title="No scheduled appointments"
                      message="Booked appointment tokens will appear here alongside their assigned counter."
                    />
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-[#15151b]">
                    {appointmentTokens.map((item) => (
                      <div
                        key={item.tokenId}
                        className="flex flex-col gap-2 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex items-center gap-3">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-400/30 bg-indigo-500/15 text-indigo-200">
                            <Ticket size={14} />
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-white">
                                {item.visitorName}
                              </span>
                              <span className="font-mono text-xs text-white/60">
                                #{item.tokenId}
                              </span>
                              <StatusBadge variant={item.status} />
                            </div>
                            <div className="mt-0.5 text-xs text-white/55">
                              {item.serviceName} · Slot {item.slotTime ?? "Walk-in"} ·{" "}
                              {item.counterName}
                            </div>
                          </div>
                        </div>
                        <Link
                          href={`/track/${item.tokenId}`}
                          className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                        >
                          Open token tracker →
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            </div>
          )}
        </>
      )}
    </StaffShell>
  );
}

function CountersGrid({
  counters,
  busyAction,
  onToggle,
  onCallNext,
  onComplete,
}: {
  counters: ServiceCounter[];
  busyAction: string | null;
  onToggle: (counterId: string) => void;
  onCallNext: (counterId: string) => void;
  onComplete: (tokenId: string) => void;
}) {
  if (counters.length === 0) {
    return (
      <div className="mt-4">
        <StateNotice
          kind="empty"
          title="No service counters configured"
          message="Configured service counters and staff assignments will appear here."
        />
      </div>
    );
  }

  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {counters.map((counter) => (
        <div
          key={counter.id}
          className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#15151b] p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-white">{counter.name}</span>
                <StatusBadge variant={counter.status} />
              </div>
              <div className="mt-1 text-xs text-white/60">{counter.desk}</div>
              <div className="mt-0.5 text-xs text-white/50">
                Assigned Staff: <span className="text-white/80">{counter.staffName}</span>
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0e0e12] px-3 py-1.5 text-right">
              <div className="text-[10px] uppercase tracking-wider text-white/45">
                Current Token
              </div>
              <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-300">
                {counter.currentTokenId ? `#${counter.currentTokenId}` : "Idle"}
              </div>
            </div>
          </div>

          {counter.pauseNote && counter.status === "paused" && (
            <div className="rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
              {counter.pauseNote}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
            <span className="text-xs text-white/55">
              {counter.waitingCount} waiting · {counter.servedToday} served
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => onToggle(counter.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10 disabled:opacity-50"
              >
                {counter.status === "active" ? (
                  <>
                    <Pause size={12} /> Pause
                  </>
                ) : (
                  <>
                    <Play size={12} /> Resume
                  </>
                )}
              </button>
              {counter.currentTokenId && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => onComplete(counter.currentTokenId!)}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                >
                  <CheckCircle2 size={12} /> Complete
                </button>
              )}
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => onCallNext(counter.id)}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#050505] hover:bg-white/90 disabled:opacity-50"
              >
                Call Next <ArrowRight size={12} />
              </button>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function QueueTableSection({
  tokens,
  searchQuery,
  statusFilter,
  busyAction,
  onSearchChange,
  onStatusChange,
  onResetFilters,
  onCallToken,
  onCompleteToken,
  onSkipToken,
}: {
  tokens: QueueToken[];
  searchQuery: string;
  statusFilter: "all" | TokenStatus;
  busyAction: string | null;
  onSearchChange: (value: string) => void;
  onStatusChange: (value: "all" | TokenStatus) => void;
  onResetFilters: () => void;
  onCallToken: (token: QueueToken) => void;
  onCompleteToken: (tokenId: string) => void;
  onSkipToken: (tokenId: string) => void;
}) {
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">Current Queue</h2>
          <p className="mt-0.5 text-xs text-white/60">
            Live queue table with customer details, waiting durations, and token controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search token or customer..."
              aria-label="Search queue tokens"
              className="h-9 w-52 rounded-xl border border-white/12 bg-[#15151b] pl-8 pr-3 text-xs text-white placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter queue by token status"
            value={statusFilter}
            onChange={(e) => onStatusChange(e.target.value as "all" | TokenStatus)}
            className="h-9 rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
          >
            <option value="all">All statuses</option>
            <option value="serving">Serving</option>
            <option value="called">Called</option>
            <option value="waiting">Waiting</option>
            <option value="completed">Completed</option>
            <option value="skipped">Skipped</option>
          </select>
        </div>
      </div>

      {tokens.length === 0 ? (
        <div className="mt-5">
          <StateNotice
            kind="empty"
            title="No queue tokens match your filter"
            message="Clear the search input or switch the status filter to view all tokens."
            action={
              <button
                type="button"
                onClick={onResetFilters}
                className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Reset Filters
              </button>
            }
          />
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/10 bg-[#15151b]">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-white/50">
                <th className="px-4 py-3">Token Number</th>
                <th className="px-4 py-3">Customer Name</th>
                <th className="px-4 py-3">Service</th>
                <th className="px-4 py-3">Queue Position</th>
                <th className="px-4 py-3">Waiting Duration</th>
                <th className="px-4 py-3">Token Status</th>
                <th className="px-4 py-3 text-right">Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {tokens.map((token) => {
                const isWaiting =
                  token.status === "waiting" ||
                  token.status === "next" ||
                  token.status === "called";
                const isServing = token.status === "serving";
                return (
                  <tr key={token.tokenId} className="transition hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono font-semibold text-white">
                      <Link
                        href={`/track/${token.tokenId}`}
                        className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 hover:border-indigo-400/50"
                      >
                        #{token.tokenId}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-white">{token.visitorName}</div>
                      <div className="text-[11px] text-white/50">
                        {token.counterName}
                        {token.slotTime ? ` · Slot ${token.slotTime}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-white/80">{token.serviceName}</td>
                    <td className="px-4 py-3 font-medium text-white/85">
                      {isServing
                        ? "At Counter"
                        : isWaiting
                          ? `#${token.position}`
                          : "—"}
                    </td>
                    <td className="px-4 py-3 text-white/75">
                      {isServing
                        ? "In progress"
                        : isWaiting
                          ? `${token.estimatedWaitMins} min`
                          : `Issued ${token.issuedAt}`}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge variant={token.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        {isWaiting && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => onCallToken(token)}
                            className="rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#050505] hover:bg-white/90 disabled:opacity-50"
                          >
                            Call Next
                          </button>
                        )}
                        {isServing && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => onCompleteToken(token.tokenId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                          >
                            <CheckCircle2 size={12} /> Mark as Completed
                          </button>
                        )}
                        {(isWaiting || isServing) && (
                          <button
                            type="button"
                            disabled={busyAction !== null}
                            onClick={() => onSkipToken(token.tokenId)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-white/75 hover:bg-white/10 disabled:opacity-50"
                          >
                            <SkipForward size={12} /> Skip Token
                          </button>
                        )}
                        {!isWaiting && !isServing && (
                          <span className="text-[11px] text-white/40">No actions</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
