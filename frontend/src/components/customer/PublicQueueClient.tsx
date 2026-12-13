"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  MonitorCheck,
  Pause,
  Play,
  RefreshCw,
  SkipForward,
  Ticket,
  Tv,
} from "lucide-react";
import PublicShell from "@/components/layout/PublicShell";
import { StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import {
  refreshLiveQueue,
  stepSimulatedQueue,
  toggleSimulation,
  useLiveQueueSnapshot,
} from "@/lib/live-queue-service";
import { ORGANIZATION_INFO, SERVICES } from "@/lib/queue-mock";

export default function PublicQueueClient() {
  const snapshot = useLiveQueueSnapshot();
  const [selectedService, setSelectedService] = useState<string>("all");

  const nextWaitingTokens = useMemo(() => {
    return snapshot.tokens.filter((t) => {
      const isQueued =
        t.status === "called" || t.status === "next" || t.status === "waiting";
      const matchesService = selectedService === "all" || t.serviceId === selectedService;
      return isQueued && matchesService;
    });
  }, [snapshot.tokens, selectedService]);

  const completedTokens = useMemo(() => {
    return snapshot.tokens.filter((t) => {
      const isDone = t.status === "completed";
      const matchesService = selectedService === "all" || t.serviceId === selectedService;
      return isDone && matchesService;
    });
  }, [snapshot.tokens, selectedService]);

  return (
    <PublicShell active="queue">
      <div className="space-y-6">
        {/* Reception Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                <Tv size={12} /> Reception Queue Display
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  snapshot.dataSource === "api"
                    ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                    : "border-indigo-400/35 bg-indigo-500/15 text-indigo-200"
                }`}
              >
                {snapshot.dataSource === "api"
                  ? "Live Server Polling"
                  : `Simulated Demo Feed · ${snapshot.simulationActive ? "Running" : "Paused"}`}
              </span>
            </div>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              {ORGANIZATION_INFO.name} — Now Serving
            </h1>
            <p className="mt-1 text-sm text-white/65">
              {ORGANIZATION_INFO.branch} · Updated {snapshot.lastUpdatedLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {snapshot.dataSource === "simulated" && (
              <>
                <button
                  type="button"
                  onClick={toggleSimulation}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10"
                >
                  {snapshot.simulationActive ? (
                    <>
                      <Pause size={13} /> Pause Feed
                    </>
                  ) : (
                    <>
                      <Play size={13} /> Resume Feed
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={stepSimulatedQueue}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10"
                >
                  <SkipForward size={13} /> Next Turn
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => void refreshLiveQueue()}
              disabled={snapshot.isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10 disabled:opacity-60"
            >
              <RefreshCw size={13} className={snapshot.isLoading ? "animate-spin" : ""} />
              {snapshot.isLoading ? "Syncing..." : "Refresh"}
            </button>
            <Link
              href="/book"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
            >
              <Ticket size={13} /> Get Digital Token
            </Link>
          </div>
        </div>

        {snapshot.error && (
          <StateNotice
            kind="error"
            title="Live display connection error"
            message={snapshot.error}
            action={
              <button
                type="button"
                onClick={() => void refreshLiveQueue()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-400/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
              >
                <RefreshCw size={13} /> Retry
              </button>
            }
          />
        )}

        {snapshot.isLoading ? (
          <StateNotice
            kind="loading"
            title="Syncing live reception display"
            message="Loading currently serving tokens, active counter boards, and completed visits..."
          />
        ) : (
          <>
            {/* Large-screen Now Serving Counter Grid */}
            <section
              aria-label="Currently serving counters"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              {snapshot.counters.map((counter) => {
                const isActive = counter.status === "active";
                return (
                  <div
                    key={counter.id}
                    className={`rounded-2xl border p-5 transition ${
                      isActive
                        ? "border-emerald-400/35 bg-[#0e0e12] shadow-[0_0_0_1px_rgba(16,185,129,0.12)]"
                        : "border-white/10 bg-[#0e0e12]/70 opacity-75"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white">
                        <MonitorCheck size={16} className="text-indigo-300" />
                        {counter.name}
                      </span>
                      <StatusBadge variant={counter.status} />
                    </div>

                    <div className="mt-1 text-xs text-white/55">{counter.desk}</div>

                    <div className="mt-4 rounded-2xl border border-white/10 bg-[#15151b] px-4 py-5 text-center">
                      <div className="text-[11px] font-semibold uppercase tracking-widest text-white/45">
                        Currently Serving
                      </div>
                      <div className="mt-1.5 font-mono text-4xl font-bold tracking-tight tabular-nums text-white sm:text-5xl">
                        {counter.currentTokenId ? `#${counter.currentTokenId}` : "—"}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs text-white/60">
                      <span>{counter.waitingCount} waiting</span>
                      <span>Avg. {counter.avgServiceMins} min</span>
                    </div>
                  </div>
                );
              })}
            </section>

            {/* Service filter bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by service">
                <button
                  type="button"
                  onClick={() => setSelectedService("all")}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                    selectedService === "all"
                      ? "bg-white text-[#050505]"
                      : "border border-white/12 bg-[#0e0e12] text-white/75 hover:text-white"
                  }`}
                >
                  All Services
                </button>
                {SERVICES.map((service) => (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => setSelectedService(service.id)}
                    className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                      selectedService === service.id
                        ? "bg-white text-[#050505]"
                        : "border border-white/12 bg-[#0e0e12] text-white/75 hover:text-white"
                    }`}
                  >
                    {service.name}
                  </button>
                ))}
              </div>

              <Link
                href="/track/A-104"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
              >
                Track a specific token <ArrowRight size={13} />
              </Link>
            </div>

            {/* Next Waiting Tokens + Recently Completed Tokens */}
            <div className="grid gap-6 lg:grid-cols-3">
              <SurfaceCard className="lg:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Next Waiting Tokens</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Called and waiting visitors ordered by assigned counter turn.
                    </p>
                  </div>
                  <span className="rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs font-semibold text-white/80">
                    {nextWaitingTokens.length} in line
                  </span>
                </div>

                {nextWaitingTokens.length === 0 ? (
                  <div className="mt-4">
                    <StateNotice
                      kind="empty"
                      title="No waiting tokens in this queue"
                      message="Visitors can check in immediately without wait, or select All Services."
                      action={
                        <div className="flex flex-wrap gap-2">
                          {selectedService !== "all" && (
                            <button
                              type="button"
                              onClick={() => setSelectedService("all")}
                              className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                            >
                              Show All Services
                            </button>
                          )}
                          <Link
                            href="/book"
                            className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
                          >
                            Book / Get Token
                          </Link>
                        </div>
                      }
                    />
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-[#15151b]">
                    {nextWaitingTokens.map((token) => (
                      <Link
                        key={token.tokenId}
                        href={`/track/${token.tokenId}`}
                        className="flex flex-col gap-3 p-4 transition hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex flex-wrap items-center gap-3.5">
                          <span className="rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3.5 py-2 font-mono text-lg font-bold tracking-tight tabular-nums text-white">
                            #{token.tokenId}
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-white">
                                {token.counterName}
                              </span>
                              <StatusBadge variant={token.status} />
                              <StatusBadge variant={token.lane} />
                            </div>
                            <div className="mt-0.5 text-xs text-white/60">
                              {token.serviceName} · Position #{token.position}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 text-xs">
                          <span className="inline-flex items-center gap-1.5 font-medium text-white/85">
                            <Clock size={14} className="text-indigo-300" />
                            ~{token.estimatedWaitMins} min
                          </span>
                          <span className="inline-flex items-center gap-1 font-semibold text-indigo-300">
                            Track <ArrowRight size={13} />
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </SurfaceCard>

              <SurfaceCard>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Recently Completed</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Tokens served across counters today.
                    </p>
                  </div>
                  <CheckCircle2 size={18} className="text-emerald-300" />
                </div>

                {completedTokens.length === 0 ? (
                  <div className="mt-4">
                    <StateNotice
                      kind="empty"
                      title="No completed tokens yet"
                      message="Completed counter visits will appear here as tokens finish."
                    />
                  </div>
                ) : (
                  <div className="mt-4 space-y-2.5">
                    {completedTokens.map((token) => (
                      <Link
                        key={token.tokenId}
                        href={`/track/${token.tokenId}`}
                        className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#15151b] px-3.5 py-3 transition hover:border-white/25"
                      >
                        <div>
                          <div className="font-mono text-base font-bold tabular-nums text-white">
                            #{token.tokenId}
                          </div>
                          <div className="mt-0.5 text-xs text-white/55">
                            {token.serviceName} · {token.counterName}
                          </div>
                        </div>
                        <StatusBadge variant="completed" />
                      </Link>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            </div>
          </>
        )}
      </div>
    </PublicShell>
  );
}
