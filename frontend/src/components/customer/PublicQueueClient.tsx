"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Clock, MonitorCheck, RefreshCw, Ticket, Tv } from "lucide-react";
import PublicShell from "@/components/layout/PublicShell";
import { StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import {
  INITIAL_COUNTERS,
  INITIAL_TOKENS,
  ORGANIZATION_INFO,
  SERVICES,
} from "@/lib/queue-mock";

export default function PublicQueueClient() {
  const [selectedService, setSelectedService] = useState<string>("all");
  const [isRefreshing, setIsRefreshing] = useState(false);

  const waitingList = useMemo(() => {
    return INITIAL_TOKENS.filter((t) => {
      const isActiveWait = t.status === "next" || t.status === "waiting";
      const matchesService = selectedService === "all" || t.serviceId === selectedService;
      return isActiveWait && matchesService;
    });
  }, [selectedService]);

  function handleRefresh() {
    setIsRefreshing(true);
    window.setTimeout(() => setIsRefreshing(false), 450);
  }

  return (
    <PublicShell active="queue">
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
              <Tv size={12} /> Public Live Queue Display
            </span>
            <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {ORGANIZATION_INFO.name} — Now Serving
            </h1>
            <p className="mt-1 text-sm text-white/65">
              {ORGANIZATION_INFO.branch} · {ORGANIZATION_INFO.hours}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10"
            >
              <RefreshCw size={13} className={isRefreshing ? "animate-spin" : ""} />
              {isRefreshing ? "Updating..." : "Refresh Board"}
            </button>
            <Link
              href="/book"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
            >
              <Ticket size={13} /> Join Queue / Book
            </Link>
          </div>
        </div>

        {isRefreshing ? (
          <StateNotice
            kind="loading"
            title="Syncing live counter display"
            message="Loading currently serving tokens and updated wait estimates..."
          />
        ) : (
          <>
            <section aria-label="Now serving counters" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {INITIAL_COUNTERS.map((counter) => (
                <div
                  key={counter.id}
                  className={`rounded-2xl border p-5 transition ${
                    counter.status === "active"
                      ? "border-emerald-400/30 bg-[#0e0e12]"
                      : "border-white/10 bg-[#0e0e12]/70 opacity-80"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
                      <MonitorCheck size={14} className="text-indigo-300" />
                      {counter.name}
                    </span>
                    <StatusBadge variant={counter.status} />
                  </div>

                  <div className="mt-1 text-xs text-white/55">{counter.desk}</div>

                  <div className="mt-4 rounded-xl border border-white/10 bg-[#15151b] p-4 text-center">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-white/45">
                      Now Serving
                    </div>
                    <div className="mt-1 font-mono text-3xl font-bold tracking-tight text-white">
                      {counter.currentTokenId ? `#${counter.currentTokenId}` : "—"}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-[11px] text-white/55">
                    <span>{counter.staffName}</span>
                    <span>Avg. {counter.avgServiceMins} min</span>
                  </div>
                </div>
              ))}
            </section>

            <SurfaceCard>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">Up Next &amp; Waiting Queue</h2>
                  <p className="mt-0.5 text-xs text-white/60">
                    Click any token to view its live position tracker and counter details.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by service">
                  <button
                    type="button"
                    onClick={() => setSelectedService("all")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      selectedService === "all"
                        ? "bg-white text-[#050505]"
                        : "border border-white/12 bg-[#15151b] text-white/75 hover:text-white"
                    }`}
                  >
                    All Services
                  </button>
                  {SERVICES.map((service) => (
                    <button
                      key={service.id}
                      type="button"
                      onClick={() => setSelectedService(service.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                        selectedService === service.id
                          ? "bg-white text-[#050505]"
                          : "border border-white/12 bg-[#15151b] text-white/75 hover:text-white"
                      }`}
                    >
                      {service.name}
                    </button>
                  ))}
                </div>
              </div>

              {waitingList.length === 0 ? (
                <div className="mt-5">
                  <StateNotice
                    kind="empty"
                    title="No waiting tokens in this service lane"
                    message="Visitors can join immediately without a queue, or switch back to all services."
                    action={
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedService("all")}
                          className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                        >
                          Show All Services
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
                </div>
              ) : (
                <div className="mt-4 divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-[#15151b]">
                  {waitingList.map((token) => (
                    <Link
                      key={token.tokenId}
                      href={`/track/${token.tokenId}`}
                      className="flex flex-col gap-3 p-4 transition hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="rounded-xl border border-indigo-400/30 bg-indigo-500/15 px-3 py-1.5 font-mono text-sm font-bold text-white">
                          #{token.tokenId}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-medium text-white">
                              {token.serviceName}
                            </span>
                            <StatusBadge variant={token.status} />
                            <StatusBadge variant={token.lane} />
                          </div>
                          <div className="mt-0.5 text-xs text-white/55">
                            Assigned to {token.counterName}
                            {token.slotTime ? ` · Appointment ${token.slotTime}` : " · Walk-in"}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 text-xs">
                        <span className="inline-flex items-center gap-1.5 text-white/75">
                          <Clock size={13} className="text-indigo-300" />
                          Est. {token.estimatedWaitMins} min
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
          </>
        )}
      </div>
    </PublicShell>
  );
}
