"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  MonitorCheck,
  Pause,
  Play,
  RefreshCw,
  Search,
  SkipForward,
  Ticket,
  Tv,
} from "lucide-react";
import PublicShell from "@/components/layout/PublicShell";
import { StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import { IS_BACKEND_CONFIGURED } from "@/lib/api";
import {
  BUSINESS_TYPE_LABELS,
  type BackendOrganizationSummaryDto,
} from "@/lib/backend-types";
import {
  refreshLiveQueue,
  setLiveQueueOrganizationScope,
  stepSimulatedQueue,
  toggleSimulation,
  useLiveQueueSnapshot,
} from "@/lib/live-queue-service";
import { fetchPublicOrganizations } from "@/lib/organization-service";
import { ORGANIZATION_INFO, SERVICES } from "@/lib/queue-mock";

export default function PublicQueueClient() {
  const router = useRouter();
  const snapshot = useLiveQueueSnapshot();
  const [organizations, setOrganizations] = useState<BackendOrganizationSummaryDto[]>([]);
  const [orgsLoaded, setOrgsLoaded] = useState(!IS_BACKEND_CONFIGURED);
  const [orgsError, setOrgsError] = useState<string | null>(null);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [selectedService, setSelectedService] = useState<string>("all");
  const [selectedCounter, setSelectedCounter] = useState<string>("all");
  const [quickTokenInput, setQuickTokenInput] = useState("");

  useEffect(() => {
    if (!IS_BACKEND_CONFIGURED) return;
    let cancelled = false;
    const controller = new AbortController();

    async function loadOrgs() {
      try {
        const list = await fetchPublicOrganizations(undefined, controller.signal);
        if (cancelled) return;
        setOrganizations(list);
        setOrgsError(null);

        const params =
          typeof window !== "undefined"
            ? new URLSearchParams(window.location.search)
            : null;
        const orgSlugParam = params?.get("org")?.trim().toLowerCase();
        const orgIdParam = params?.get("organizationId")?.trim();

        const matched =
          list.find(
            (o) =>
              (orgIdParam && o.id === orgIdParam) ||
              (orgSlugParam && o.slug === orgSlugParam)
          ) ??
          list[0] ??
          null;

        const targetOrgId = matched?.id ?? "";
        setSelectedOrgId(targetOrgId);
        setLiveQueueOrganizationScope(targetOrgId || null);
      } catch (err: unknown) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) return;
        setOrgsError(
          err instanceof Error ? err.message : "Could not load organizations."
        );
      } finally {
        if (!cancelled) setOrgsLoaded(true);
      }
    }

    void loadOrgs();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  const selectedOrg = useMemo(
    () => organizations.find((o) => o.id === selectedOrgId) ?? null,
    [organizations, selectedOrgId]
  );

  function handleSelectOrg(orgId: string) {
    setSelectedOrgId(orgId);
    setSelectedService("all");
    setSelectedCounter("all");
    setLiveQueueOrganizationScope(orgId || null);
  }

  const availableServices = useMemo(() => {
    if (snapshot.dataSource === "simulated") {
      return SERVICES.map((s) => ({ id: s.id, name: s.name }));
    }
    const map = new Map<string, string>();
    for (const counter of snapshot.counters) {
      if (!map.has(counter.serviceId)) {
        map.set(counter.serviceId, counter.serviceName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [snapshot.counters, snapshot.dataSource]);

  const visibleCounters = useMemo(() => {
    return snapshot.counters.filter((c) => {
      const matchesService = selectedService === "all" || c.serviceId === selectedService;
      const matchesCounter = selectedCounter === "all" || c.id === selectedCounter;
      return matchesService && matchesCounter;
    });
  }, [snapshot.counters, selectedService, selectedCounter]);

  const nextWaitingTokens = useMemo(() => {
    return snapshot.tokens.filter((t) => {
      const isQueued =
        t.status === "called" || t.status === "next" || t.status === "waiting";
      const matchesService = selectedService === "all" || t.serviceId === selectedService;
      const matchesCounter = selectedCounter === "all" || t.counterId === selectedCounter;
      return isQueued && matchesService && matchesCounter;
    });
  }, [snapshot.tokens, selectedService, selectedCounter]);

  const completedTokens = useMemo(() => {
    if (snapshot.dataSource !== "simulated") return [];
    return snapshot.tokens.filter((t) => {
      const isDone = t.status === "completed";
      const matchesService = selectedService === "all" || t.serviceId === selectedService;
      const matchesCounter = selectedCounter === "all" || t.counterId === selectedCounter;
      return isDone && matchesService && matchesCounter;
    });
  }, [snapshot.tokens, snapshot.dataSource, selectedService, selectedCounter]);

  const totalCalledCount = useMemo(
    () => visibleCounters.filter((c) => Boolean(c.currentTokenId)).length,
    [visibleCounters]
  );

  const totalWaitingCount = useMemo(
    () => visibleCounters.reduce((sum, c) => sum + c.waitingCount, 0),
    [visibleCounters]
  );

  function handleQuickTrack(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleaned = quickTokenInput.trim().replace(/^#/, "");
    if (!cleaned) return;
    router.push(`/track/${encodeURIComponent(cleaned)}`);
  }

  return (
    <PublicShell active="queue">
      <div className="space-y-6">
        {/* Reception Header */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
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
              {selectedOrg
                ? `${selectedOrg.name} — Now Serving`
                : snapshot.dataSource === "api"
                  ? "Live Queue Display"
                  : `${ORGANIZATION_INFO.name} — Now Serving`}
            </h1>
            <p className="mt-1 text-sm text-white/65">
              {selectedOrg
                ? `${BUSINESS_TYPE_LABELS[selectedOrg.businessType]}${selectedOrg.address ? ` · ${selectedOrg.address}` : ""}`
                : snapshot.dataSource === "simulated"
                  ? ORGANIZATION_INFO.branch
                  : "Organization-scoped real-time queue display"}{" "}
              · {snapshot.queueDate ? `IST Date: ${snapshot.queueDate} · ` : ""}
              Updated {snapshot.lastUpdatedLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {snapshot.dataSource === "api" && organizations.length > 0 && (
              <label className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-[#0e0e12] px-3 py-1.5 text-xs text-white/80">
                <Building2 size={13} className="shrink-0 text-indigo-300" />
                <select
                  aria-label="Select organization"
                  value={selectedOrgId}
                  onChange={(e) => handleSelectOrg(e.target.value)}
                  className="bg-transparent text-xs font-medium text-white focus:outline-none"
                >
                  {organizations.map((org) => (
                    <option key={org.id} value={org.id} className="bg-[#0e0e12] text-white">
                      {org.name} ({BUSINESS_TYPE_LABELS[org.businessType]})
                    </option>
                  ))}
                </select>
              </label>
            )}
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
              disabled={snapshot.isLoading || snapshot.isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10 disabled:opacity-60"
            >
              <RefreshCw
                size={13}
                className={snapshot.isLoading || snapshot.isRefreshing ? "animate-spin" : ""}
              />
              {snapshot.isLoading || snapshot.isRefreshing ? "Syncing..." : "Refresh"}
            </button>
            <Link
              href={selectedOrg ? `/book?org=${encodeURIComponent(selectedOrg.slug)}` : "/book"}
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
            >
              <Ticket size={13} /> Get Digital Token
            </Link>
          </div>
        </div>

        {(snapshot.error || orgsError) && (
          <StateNotice
            kind="error"
            title="Live display connection error"
            message={snapshot.error ?? orgsError ?? "Connection failed."}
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

        {!orgsLoaded || snapshot.isLoading ? (
          <StateNotice
            kind="loading"
            title="Syncing live reception display"
            message="Loading currently serving tokens, active counter boards, and waiting lines..."
          />
        ) : snapshot.dataSource === "api" && organizations.length === 0 ? (
          <StateNotice
            kind="empty"
            title="No organizations registered yet"
            message="Organizations that register on QueueFlow will appear here with their live counter boards."
            action={
              <Link
                href="/register-organization"
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505]"
              >
                Register an Organization
              </Link>
            }
          />
        ) : snapshot.counters.length === 0 ? (
          <StateNotice
            kind="empty"
            title="No active counters available right now"
            message="No service counters are currently open. Check back shortly or refresh the board."
            action={
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void refreshLiveQueue()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  <RefreshCw size={13} /> Refresh
                </button>
                <Link
                  href="/book"
                  className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505]"
                >
                  Book &amp; Get Token
                </Link>
              </div>
            }
          />
        ) : (
          <>
            {/* Large-screen Now Serving Counter Grid */}
            <section
              aria-label="Currently serving counters"
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
            >
              {visibleCounters.map((counter) => {
                const isActive = counter.status === "active";
                return (
                  <button
                    key={counter.id}
                    type="button"
                    onClick={() =>
                      setSelectedCounter((prev) => (prev === counter.id ? "all" : counter.id))
                    }
                    className={`min-w-0 rounded-2xl border p-5 text-left transition ${
                      selectedCounter === counter.id
                        ? "border-indigo-400 bg-indigo-500/10 shadow-[0_0_0_1px_rgba(129,140,248,0.25)]"
                        : isActive
                          ? "border-emerald-400/35 bg-[#0e0e12] shadow-[0_0_0_1px_rgba(16,185,129,0.12)] hover:border-emerald-400/60"
                          : "border-white/10 bg-[#0e0e12]/70 opacity-75"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-white">
                        <MonitorCheck size={16} className="shrink-0 text-indigo-300" />
                        <span className="truncate">{counter.name}</span>
                      </span>
                      <StatusBadge variant={counter.status} />
                    </div>

                    <div className="mt-1 truncate text-xs text-white/55">{counter.desk}</div>

                    <div className="mt-4 rounded-2xl border border-white/10 bg-[#15151b] px-4 py-5 text-center">
                      <div className="text-[11px] font-semibold uppercase tracking-widest text-white/45">
                        Currently Serving
                      </div>
                      <div className="mt-1.5 break-all font-mono text-3xl font-bold tracking-tight tabular-nums text-white sm:text-4xl">
                        {counter.currentTokenId ? `#${counter.currentTokenId}` : "—"}
                      </div>
                    </div>

                    {!isActive ? (
                      <div className="mt-3 rounded-lg border border-amber-400/25 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                        Counter paused · Not accepting new turns
                      </div>
                    ) : (
                      <div className="mt-3 flex items-center justify-between text-xs text-white/60">
                        <span>{counter.waitingCount} waiting</span>
                        <span>Avg. {counter.avgServiceMins} min</span>
                      </div>
                    )}
                  </button>
                );
              })}
            </section>

            {/* Service & Counter filter bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter by service">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedService("all");
                    setSelectedCounter("all");
                  }}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium transition ${
                    selectedService === "all" && selectedCounter === "all"
                      ? "bg-white text-[#050505]"
                      : "border border-white/12 bg-[#0e0e12] text-white/75 hover:text-white"
                  }`}
                >
                  All Services
                </button>
                {availableServices.map((service) => (
                  <button
                    key={service.id}
                    type="button"
                    onClick={() => {
                      setSelectedService(service.id);
                      setSelectedCounter("all");
                    }}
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
                href="/track"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200"
              >
                Track a specific token <ArrowRight size={13} />
              </Link>
            </div>

            {/* Live Counter Queue + Right Sidebar */}
            <div className="grid gap-6 lg:grid-cols-3">
              <SurfaceCard className="min-w-0 lg:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Live Counter Queue</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Called and waiting visitors ordered by assigned counter turn.
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 text-xs font-semibold text-white/80">
                    {nextWaitingTokens.length} active
                  </span>
                </div>

                {nextWaitingTokens.length === 0 ? (
                  <div className="mt-4">
                    <StateNotice
                      kind="empty"
                      title="No waiting or called tokens in this queue"
                      message="Visitors can book a token immediately without wait, or select All Services."
                      action={
                        <div className="flex flex-wrap gap-2">
                          {(selectedService !== "all" || selectedCounter !== "all") && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedService("all");
                                setSelectedCounter("all");
                              }}
                              className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                            >
                              Show All Counters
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
                    {nextWaitingTokens.map((token) => {
                      const trackTarget = token.backendId ?? token.tokenId;
                      return (
                        <Link
                          key={trackTarget}
                          href={`/track/${encodeURIComponent(trackTarget)}`}
                          className="flex flex-col gap-3 p-4 transition hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 flex-wrap items-center gap-3.5">
                            <span className="shrink-0 break-all rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3.5 py-2 font-mono text-lg font-bold tracking-tight tabular-nums text-white">
                              #{token.tokenId}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="break-words text-sm font-semibold text-white">
                                  {token.visitorName}
                                </span>
                                <StatusBadge variant={token.status} />
                                <span className="truncate text-xs text-white/55">
                                  {token.counterName}
                                </span>
                              </div>
                              <div className="mt-0.5 truncate text-xs text-white/60">
                                {token.serviceName} ·{" "}
                                {token.status === "called"
                                  ? "Called Now"
                                  : `Position #${token.position}`}
                              </div>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-4 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-medium text-white/85">
                              <Clock size={14} className="text-indigo-300" />
                              {token.status === "called"
                                ? "0 min"
                                : `~${token.estimatedWaitMins} min`}
                            </span>
                            <span className="inline-flex items-center gap-1 font-semibold text-indigo-300">
                              Track <ArrowRight size={13} />
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </SurfaceCard>

              {snapshot.dataSource === "simulated" ? (
                <SurfaceCard>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-semibold text-white">Recently Completed</h2>
                      <p className="mt-0.5 text-xs text-white/60">
                        Simulated demo feed completions.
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
                          href={`/track/${encodeURIComponent(token.tokenId)}`}
                          className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#15151b] px-3.5 py-3 transition hover:border-white/25"
                        >
                          <div className="min-w-0">
                            <div className="font-mono text-base font-bold tabular-nums text-white">
                              #{token.tokenId}
                            </div>
                            <div className="mt-0.5 truncate text-xs text-white/55">
                              {token.serviceName} · {token.counterName}
                            </div>
                          </div>
                          <StatusBadge variant="completed" />
                        </Link>
                      ))}
                    </div>
                  )}
                </SurfaceCard>
              ) : (
                <SurfaceCard className="h-fit space-y-5">
                  <div>
                    <h2 className="text-lg font-semibold text-white">Queue Snapshot &amp; Lookup</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Live totals across {visibleCounters.length} displayed counter(s).
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-white/10 bg-[#15151b] p-3.5">
                      <div className="text-[11px] text-white/50">Serving Now</div>
                      <div className="mt-1 text-2xl font-semibold text-emerald-300">
                        {totalCalledCount}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/10 bg-[#15151b] p-3.5">
                      <div className="text-[11px] text-white/50">Total Waiting</div>
                      <div className="mt-1 text-2xl font-semibold text-white">
                        {totalWaitingCount}
                      </div>
                    </div>
                  </div>

                  <form onSubmit={handleQuickTrack} className="space-y-2.5 border-t border-white/10 pt-4">
                    <label
                      htmlFor="queue-quick-track"
                      className="block text-xs font-medium text-white/80"
                    >
                      Track your digital token
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative min-w-0 flex-1">
                        <Search
                          size={14}
                          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                        />
                        <input
                          id="queue-quick-track"
                          type="text"
                          value={quickTokenInput}
                          onChange={(e) => setQuickTokenInput(e.target.value)}
                          placeholder="Token UUID or C1-001"
                          className="h-9 w-full rounded-xl border border-white/12 bg-[#15151b] pl-8 pr-3 font-mono text-xs text-white placeholder:font-sans placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="h-9 shrink-0 rounded-xl bg-white px-3.5 text-xs font-semibold text-[#050505] hover:bg-white/90"
                      >
                        Track
                      </button>
                    </div>
                  </form>

                  <div className="border-t border-white/10 pt-4">
                    <Link
                      href={selectedOrg ? `/book?org=${encodeURIComponent(selectedOrg.slug)}` : "/book"}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/10"
                    >
                      <Ticket size={14} className="text-indigo-300" /> Book a New Token
                    </Link>
                  </div>
                </SurfaceCard>
              )}
            </div>
          </>
        )}
      </div>
    </PublicShell>
  );
}
