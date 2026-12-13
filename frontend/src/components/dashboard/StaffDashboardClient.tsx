"use client";

import { useMemo, useState } from "react";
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
  Ticket,
  Users,
} from "lucide-react";
import StaffShell, { type StaffSection } from "@/components/layout/StaffShell";
import { StatTile, StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import {
  APPOINTMENT_SLOTS,
  INITIAL_COUNTERS,
  INITIAL_TOKENS,
  ORGANIZATION_INFO,
  type QueueToken,
  type ServiceCounter,
  type TokenStatus,
} from "@/lib/queue-mock";

export default function StaffDashboardClient() {
  const [section, setSection] = useState<StaffSection>("overview");
  const [counters, setCounters] = useState<ServiceCounter[]>(INITIAL_COUNTERS);
  const [tokens, setTokens] = useState<QueueToken[]>(INITIAL_TOKENS);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | TokenStatus>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const waitingTokens = useMemo(
    () => tokens.filter((t) => t.status === "waiting" || t.status === "next"),
    [tokens]
  );

  const activeCounters = useMemo(
    () => counters.filter((c) => c.status === "active"),
    [counters]
  );

  const totalServedToday = useMemo(
    () => counters.reduce((acc, c) => acc + c.servedToday, 0),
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

  function handleSimulateRefresh() {
    setIsRefreshing(true);
    setActionError(null);
    window.setTimeout(() => {
      setIsRefreshing(false);
    }, 450);
  }

  function handleToggleCounter(counterId: string) {
    setActionError(null);
    setCounters((prev) =>
      prev.map((c) =>
        c.id === counterId
          ? {
              ...c,
              status: c.status === "active" ? "paused" : "active",
              pauseNote: c.status === "active" ? "Paused by staff" : undefined,
            }
          : c
      )
    );
  }

  function handleCallNextForCounter(counterId: string) {
    const targetCounter = counters.find((c) => c.id === counterId);
    if (!targetCounter) return;

    if (targetCounter.status === "paused") {
      setActionError(
        `${targetCounter.name} is currently paused. Resume the counter before calling the next token.`
      );
      return;
    }

    const nextCandidate = tokens.find(
      (t) => t.counterId === counterId && (t.status === "next" || t.status === "waiting")
    );

    if (!nextCandidate) {
      setActionError(`No waiting tokens are currently assigned to ${targetCounter.name}.`);
      return;
    }

    setActionError(null);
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
              servedToday: c.servedToday + (c.currentTokenId ? 1 : 0),
            }
          : c
      )
    );
  }

  function handleUpdateTokenStatus(tokenId: string, nextStatus: TokenStatus) {
    setActionError(null);
    const target = tokens.find((t) => t.tokenId === tokenId);
    if (!target) return;

    setTokens((prev) =>
      prev.map((t) =>
        t.tokenId === tokenId
          ? {
              ...t,
              status: nextStatus,
              position: nextStatus === "serving" || nextStatus === "completed" ? 0 : t.position,
              estimatedWaitMins:
                nextStatus === "serving" || nextStatus === "completed" ? 0 : t.estimatedWaitMins,
            }
          : t
      )
    );

    if (nextStatus === "serving") {
      setCounters((prev) =>
        prev.map((c) =>
          c.id === target.counterId ? { ...c, currentTokenId: target.tokenId } : c
        )
      );
    } else if (nextStatus === "completed" || nextStatus === "cancelled") {
      setCounters((prev) =>
        prev.map((c) =>
          c.id === target.counterId && c.currentTokenId === target.tokenId
            ? {
                ...c,
                currentTokenId: null,
                servedToday: nextStatus === "completed" ? c.servedToday + 1 : c.servedToday,
              }
            : c
        )
      );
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
              onClick={handleSimulateRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10 disabled:opacity-60"
            >
              <RefreshCw size={13} className={isRefreshing ? "animate-spin" : ""} />
              {isRefreshing ? "Syncing..." : "Sync Queue"}
            </button>
            <Link
              href="/book"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
            >
              Issue Walk-In Token <ArrowRight size={13} />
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

      {isRefreshing ? (
        <StateNotice
          kind="loading"
          title="Refreshing counter and token state"
          message="Updating live queue positions and active counter assignments..."
        />
      ) : (
        <>
          {section === "overview" && (
            <>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <StatTile
                  label="Waiting in Queue"
                  value={waitingTokens.length}
                  hint="Across all active lanes"
                  icon={<Users size={15} />}
                />
                <StatTile
                  label="Active Counters"
                  value={`${activeCounters.length} / ${counters.length}`}
                  hint="Ready to call next token"
                  icon={<MonitorCheck size={15} />}
                />
                <StatTile
                  label="Tokens Served Today"
                  value={totalServedToday}
                  hint="Completed counter visits"
                  icon={<CheckCircle2 size={15} />}
                />
                <StatTile
                  label="Avg. Est. Wait"
                  value={`${avgWaitMins} min`}
                  hint="Based on active queue depth"
                  icon={<Clock size={15} />}
                />
              </div>

              <SurfaceCard>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">Active Counter Controls</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Call the next waiting token or toggle counter availability.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection("counters")}
                    className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                  >
                    Manage all counters →
                  </button>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {counters.map((counter) => (
                    <div
                      key={counter.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#15151b] p-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white">{counter.name}</span>
                            <StatusBadge variant={counter.status} />
                          </div>
                          <div className="mt-1 text-xs text-white/60">
                            {counter.desk} · {counter.staffName}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] text-white/50">Serving</div>
                          <div className="font-mono text-sm font-semibold text-emerald-300">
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
                          {counter.servedToday} served today
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleCounter(counter.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10"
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
                          <button
                            type="button"
                            onClick={() => handleCallNextForCounter(counter.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#050505] hover:bg-white/90"
                          >
                            Call Next <ArrowRight size={12} />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </SurfaceCard>

              <SurfaceCard>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">Up Next in Queue</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Preview of visitors currently waiting or next to be called.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection("tokens")}
                    className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                  >
                    Open full token queue →
                  </button>
                </div>

                {waitingTokens.length === 0 ? (
                  <div className="mt-4">
                    <StateNotice
                      kind="empty"
                      title="No visitors waiting right now"
                      message="All queued tokens have been served. New bookings or walk-ins will appear here automatically."
                    />
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-[#15151b]">
                    {waitingTokens.slice(0, 5).map((token) => (
                      <div
                        key={token.tokenId}
                        className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 font-mono text-xs font-semibold text-white">
                            #{token.tokenId}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-medium text-white">
                                {token.visitorName}
                              </span>
                              <StatusBadge variant={token.status} />
                              <StatusBadge variant={token.lane} />
                            </div>
                            <div className="mt-0.5 text-xs text-white/55">
                              {token.serviceName} · {token.counterName} · Est. {token.estimatedWaitMins}{" "}
                              min wait
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Link
                            href={`/track/${token.tokenId}`}
                            className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10"
                          >
                            Track View
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleUpdateTokenStatus(token.tokenId, "serving")}
                            className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#050505] hover:bg-white/90"
                          >
                            Call Token
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            </>
          )}

          {section === "tokens" && (
            <SurfaceCard>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">All Queue Tokens</h2>
                  <p className="mt-0.5 text-xs text-white/60">
                    Search, filter, and manage active, waiting, and completed tokens.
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
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search token or visitor..."
                      aria-label="Search queue tokens"
                      className="h-9 w-56 rounded-xl border border-white/12 bg-[#15151b] pl-8 pr-3 text-xs text-white placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                    />
                  </div>
                  <select
                    aria-label="Filter tokens by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as "all" | TokenStatus)}
                    className="h-9 rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
                  >
                    <option value="all">All statuses</option>
                    <option value="serving">Now Serving</option>
                    <option value="next">Up Next</option>
                    <option value="waiting">Waiting</option>
                    <option value="completed">Served</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              {filteredTokens.length === 0 ? (
                <div className="mt-5">
                  <StateNotice
                    kind="empty"
                    title="No matching tokens found"
                    message="Try clearing your search filter or switching the status dropdown."
                    action={
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery("");
                          setStatusFilter("all");
                        }}
                        className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                      >
                        Reset Filters
                      </button>
                    }
                  />
                </div>
              ) : (
                <div className="mt-4 divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-[#15151b]">
                  {filteredTokens.map((token) => (
                    <div
                      key={token.tokenId}
                      className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 font-mono text-xs font-semibold text-white">
                          #{token.tokenId}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-white">
                              {token.visitorName}
                            </span>
                            <StatusBadge variant={token.status} />
                            <StatusBadge variant={token.lane} />
                          </div>
                          <div className="mt-0.5 text-xs text-white/55">
                            {token.serviceName} · {token.counterName} · Issued {token.issuedAt}
                            {token.slotTime ? ` · Slot ${token.slotTime}` : ""}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {token.status !== "serving" && token.status !== "completed" && (
                          <button
                            type="button"
                            onClick={() => handleUpdateTokenStatus(token.tokenId, "serving")}
                            className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#050505] hover:bg-white/90"
                          >
                            Call Now
                          </button>
                        )}
                        {token.status === "serving" && (
                          <button
                            type="button"
                            onClick={() => handleUpdateTokenStatus(token.tokenId, "completed")}
                            className="rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                          >
                            Mark Served
                          </button>
                        )}
                        {(token.status === "waiting" || token.status === "next") && (
                          <button
                            type="button"
                            onClick={() => handleUpdateTokenStatus(token.tokenId, "cancelled")}
                            className="rounded-lg border border-white/15 px-2.5 py-1.5 text-xs font-medium text-white/70 hover:bg-white/10"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </SurfaceCard>
          )}

          {section === "counters" && (
            <SurfaceCard>
              <div>
                <h2 className="text-base font-semibold text-white">Service Counters</h2>
                <p className="mt-0.5 text-xs text-white/60">
                  Manage counter availability, active staff assignments, and token progression.
                </p>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {counters.map((counter) => (
                  <div
                    key={counter.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-white/10 bg-[#15151b] p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-white">{counter.name}</h3>
                          <StatusBadge variant={counter.status} />
                        </div>
                        <p className="mt-1 text-xs text-white/60">{counter.desk}</p>
                        <p className="mt-1 text-xs text-white/50">
                          Staff: {counter.staffName} · Avg. {counter.avgServiceMins} min/visit
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-[#0e0e12] px-3 py-2 text-right">
                        <div className="text-[10px] uppercase tracking-wider text-white/45">
                          Current
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-300">
                          {counter.currentTokenId ? `#${counter.currentTokenId}` : "None"}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                      <span className="text-xs text-white/55">
                        {counter.servedToday} visits completed today
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleCounter(counter.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10"
                        >
                          {counter.status === "active" ? "Pause Counter" : "Resume Counter"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCallNextForCounter(counter.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#050505] hover:bg-white/90"
                        >
                          Call Next
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </SurfaceCard>
          )}

          {section === "appointments" && (
            <div className="space-y-6">
              <SurfaceCard>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-white">Today&apos;s Time Slots</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Configured appointment windows and remaining slot capacity.
                    </p>
                  </div>
                  <Link
                    href="/book"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    <CalendarClock size={13} /> Open Customer Booking
                  </Link>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {APPOINTMENT_SLOTS.map((slot) => (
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
                <h2 className="text-base font-semibold text-white">Booked Appointments</h2>
                <p className="mt-0.5 text-xs text-white/60">
                  Visitors with scheduled appointment windows linked to digital tokens.
                </p>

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
                        View customer tracker →
                      </Link>
                    </div>
                  ))}
                </div>
              </SurfaceCard>
            </div>
          )}
        </>
      )}
    </StaffShell>
  );
}
