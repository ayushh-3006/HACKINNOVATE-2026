"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SignOutButton, useAuth } from "@clerk/nextjs";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  MonitorCheck,
  RefreshCw,
  ShieldAlert,
  SkipForward,
  Ticket,
  Users,
} from "lucide-react";
import StaffShell, { type StaffSection } from "@/components/layout/StaffShell";
import { StatTile, StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import { ApiError, IS_BACKEND_CONFIGURED } from "@/lib/api";
import {
  mapBackendTokenStatus,
  type BackendDashboardCounterDto,
  type BackendDashboardOverviewDto,
  type BackendRecentTokensResponseDto,
  type BackendServiceDto,
  type BackendStaffProfileDto,
  type BackendTokenStatus,
} from "@/lib/backend-types";
import { ORGANIZATION_INFO } from "@/lib/queue-mock";
import {
  fetchRecentTokensPage,
  fetchStaffDashboardBundle,
  formatStaffInitials,
  requestCallNextToken,
  requestCompleteToken,
  requestSkipToken,
  type StaffProfileInfo,
} from "@/lib/staff-queue-service";

const HAS_CLERK_KEY = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default function StaffDashboardClient() {
  if (!HAS_CLERK_KEY) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#060608] p-6 text-white">
        <div className="max-w-md space-y-4">
          <StateNotice
            kind="error"
            title="Clerk authentication is not configured"
            message="Set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY in frontend/.env.local to sign in to the Staff Dashboard."
            action={
              <Link
                href="/"
                className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505]"
              >
                Return Home
              </Link>
            }
          />
        </div>
      </div>
    );
  }

  return <ClerkStaffDashboard />;
}

function ClerkStaffDashboard() {
  const { isLoaded, userId, getToken } = useAuth();

  const [section, setSection] = useState<StaffSection>("overview");
  const [staffProfile, setStaffProfile] = useState<BackendStaffProfileDto | null>(null);
  const [overview, setOverview] = useState<BackendDashboardOverviewDto | null>(null);
  const [counters, setCounters] = useState<BackendDashboardCounterDto[]>([]);
  const [services, setServices] = useState<BackendServiceDto[]>([]);
  const [recentTokens, setRecentTokens] = useState<BackendRecentTokensResponseDto>({
    items: [],
    pagination: { page: 1, limit: 10, totalItems: 0, totalPages: 0 },
  });

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<"all" | BackendTokenStatus>("all");
  const [counterFilter, setCounterFilter] = useState<string>("all");
  const [serviceFilter, setServiceFilter] = useState<string>("all");

  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<{ status: number; message: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const fetchAndSyncDashboard = useCallback(async () => {
    if (!isLoaded || !userId || !IS_BACKEND_CONFIGURED) return;

    try {
      const token = await getToken();
      if (!token) {
        setAuthError({
          status: 401,
          message: "Your session token is unavailable. Please sign in again.",
        });
        return;
      }

      const bundle = await fetchStaffDashboardBundle(token, {
        page,
        limit: 10,
        status: statusFilter,
        counterId: counterFilter,
        serviceId: serviceFilter,
      });

      setStaffProfile(bundle.staffProfile);
      setOverview(bundle.overview);
      setCounters(bundle.countersSnapshot.counters);
      setRecentTokens(bundle.recentTokens);
      setServices(bundle.services);
      setAuthError(null);
      setLoadError(null);
    } catch (err: unknown) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        setAuthError({ status: err.status, message: err.message });
      } else {
        setLoadError(
          err instanceof Error ? err.message : "Unable to load staff dashboard data."
        );
      }
    } finally {
      setIsLoading(false);
    }
  }, [isLoaded, userId, getToken, page, statusFilter, counterFilter, serviceFilter]);

  const loadDashboard = useCallback(async () => {
    if (!isLoaded || !userId) return;
    if (!IS_BACKEND_CONFIGURED) {
      setLoadError("NEXT_PUBLIC_API_URL is not configured.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    setAuthError(null);
    await fetchAndSyncDashboard();
  }, [isLoaded, userId, fetchAndSyncDashboard]);

  useEffect(() => {
    if (!isLoaded || !userId || !IS_BACKEND_CONFIGURED) {
      return;
    }
    let cancelled = false;
    async function runInitialSync() {
      if (cancelled) return;
      await fetchAndSyncDashboard();
    }
    void runInitialSync();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, userId, fetchAndSyncDashboard]);

  async function refreshAfterMutation(successMsg: string) {
    setActionSuccess(successMsg);
    await loadDashboard();
  }

  async function handleFilterFetch(next: {
    nextPage?: number;
    nextStatus?: "all" | BackendTokenStatus;
    nextCounter?: string;
    nextService?: string;
  }) {
    const targetPage = next.nextPage ?? 1;
    const targetStatus = next.nextStatus ?? statusFilter;
    const targetCounter = next.nextCounter ?? counterFilter;
    const targetService = next.nextService ?? serviceFilter;

    setPage(targetPage);
    if (next.nextStatus !== undefined) setStatusFilter(targetStatus);
    if (next.nextCounter !== undefined) setCounterFilter(targetCounter);
    if (next.nextService !== undefined) setServiceFilter(targetService);

    if (!userId) return;
    try {
      const token = await getToken();
      if (!token) return;
      const res = await fetchRecentTokensPage(token, {
        page: targetPage,
        limit: 10,
        status: targetStatus,
        counterId: targetCounter,
        serviceId: targetService,
      });
      setRecentTokens(res);
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "Could not filter recent tokens."
      );
    }
  }

  async function handleCallNext(counter: BackendDashboardCounterDto) {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction(`call-${counter.counterId}`);
    try {
      const authToken = await getToken();
      if (!authToken) {
        throw new ApiError("Authentication required. Please sign in.", 401);
      }
      const called = await requestCallNextToken(counter.counterId, authToken);
      await refreshAfterMutation(
        `Called token #${called.displayToken} (${called.customerName}) at ${counter.counterName}.`
      );
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to call next token.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleComplete(tokenId: string, displayToken: string) {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction(`complete-${tokenId}`);
    try {
      const authToken = await getToken();
      if (!authToken) {
        throw new ApiError("Authentication required. Please sign in.", 401);
      }
      await requestCompleteToken(tokenId, authToken);
      await refreshAfterMutation(`Marked token #${displayToken} as Completed.`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to complete token.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSkip(tokenId: string, displayToken: string) {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction(`skip-${tokenId}`);
    try {
      const authToken = await getToken();
      if (!authToken) {
        throw new ApiError("Authentication required. Please sign in.", 401);
      }
      await requestSkipToken(tokenId, authToken);
      await refreshAfterMutation(`Marked token #${displayToken} as Skipped.`);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "Failed to skip token.");
    } finally {
      setBusyAction(null);
    }
  }

  // Unauthenticated gate — never expose unauthorized dashboard screens
  if (isLoaded && !userId) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#060608] p-6 text-white">
        <div className="w-full max-w-md space-y-4 rounded-2xl border border-white/10 bg-[#0e0e12] p-6">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300">
            <Lock size={18} />
          </div>
          <h1 className="text-xl font-semibold text-white">Staff Sign-In Required</h1>
          <p className="text-sm text-white/65">
            Sign in with your authorized QueueFlow staff or admin account to access counter
            controls and live queue operations.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-2">
            <Link
              href="/sign-in"
              className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#050505] hover:bg-white/90"
            >
              Sign In to Staff Console <ArrowRight size={13} />
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white/80 hover:bg-white/10"
            >
              <ArrowLeft size={13} /> Back Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 401 / 403 unauthorized gate enforced by backend
  if (authError) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#060608] p-6 text-white">
        <div className="w-full max-w-lg space-y-4 rounded-2xl border border-rose-400/30 bg-[#0e0e12] p-6">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-rose-400/30 bg-rose-500/15 text-rose-300">
            <ShieldAlert size={18} />
          </div>
          <h1 className="text-xl font-semibold text-white">
            {authError.status === 401
              ? "Authentication Required"
              : "Staff Access Restricted"}
          </h1>
          <p className="text-sm text-white/70">{authError.message}</p>
          <p className="text-xs text-white/50">
            Only active registered Staff or Admin accounts provisioned on the backend can view
            dashboard metrics or operate counters.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-2">
            {authError.status === 401 ? (
              <Link
                href="/sign-in"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#050505]"
              >
                Sign In <ArrowRight size={13} />
              </Link>
            ) : (
              <SignOutButton redirectUrl="/">
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#050505]"
                >
                  Sign out &amp; switch account
                </button>
              </SignOutButton>
            )}
            <Link
              href="/queue"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white/80 hover:bg-white/10"
            >
              Open Public Queue
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const shellProfile: StaffProfileInfo = staffProfile
    ? {
        id: staffProfile.id,
        name: staffProfile.name,
        role: staffProfile.role,
        initials: formatStaffInitials(staffProfile.name),
      }
    : { name: "Loading...", role: "STAFF", initials: "QF" };

  return (
    <StaffShell
      activeSection={section}
      onSelectSection={setSection}
      waitingCount={overview?.waitingTokens ?? 0}
      activeCountersCount={overview?.activeCounters ?? counters.length}
      staffProfile={shellProfile}
    >
      <SurfaceCard>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
              <MonitorCheck size={14} /> Staff Queue Console
              {staffProfile && (
                <span className="rounded-full border border-indigo-400/35 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-200">
                  {staffProfile.role}
                </span>
              )}
            </div>
            <h1 className="mt-1.5 text-xl font-semibold text-white sm:text-2xl">
              {ORGANIZATION_INFO.name}
            </h1>
            <p className="mt-1 text-xs text-white/60 sm:text-sm">
              {overview
                ? `IST Queue Date: ${overview.dateRange.from} · ${overview.activeServices} active services · ${overview.activeStaff} active staff`
                : ORGANIZATION_INFO.branch}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDashboard()}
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

      {actionSuccess && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-100"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 size={15} className="shrink-0 text-emerald-300" />
            {actionSuccess}
          </span>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="text-emerald-200/80 hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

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

      {!IS_BACKEND_CONFIGURED ? (
        <StateNotice
          kind="error"
          title="Backend API URL not configured"
          message="Set NEXT_PUBLIC_API_URL in frontend/.env.local to load the Staff Dashboard."
        />
      ) : isLoading && !overview ? (
        <StateNotice
          kind="loading"
          title="Loading staff dashboard"
          message="Fetching real-time overview metrics, counter snapshots, and recent tokens..."
        />
      ) : loadError ? (
        <StateNotice
          kind="error"
          title="Failed to load dashboard"
          message={loadError}
          action={
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-400/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
            >
              <RefreshCw size={13} /> Retry
            </button>
          }
        />
      ) : (
        <>
          {section === "overview" && overview && (
            <>
              <section
                aria-label="Queue overview metrics"
                className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
              >
                <StatTile
                  label="Total Tokens Today"
                  value={overview.totalTokens}
                  hint={`Date: ${overview.dateRange.from}`}
                  icon={<Ticket size={15} />}
                />
                <StatTile
                  label="Waiting Customers"
                  value={overview.waitingTokens}
                  hint="In active queues"
                  icon={<Users size={15} />}
                />
                <StatTile
                  label="Currently Serving"
                  value={overview.servingTokens}
                  hint={`Across ${overview.activeCounters} active counters`}
                  icon={<MonitorCheck size={15} />}
                />
                <StatTile
                  label="Completed Tokens"
                  value={overview.completedTokens}
                  hint="Served today"
                  icon={<CheckCircle2 size={15} />}
                />
                <StatTile
                  label="Skipped Tokens"
                  value={overview.skippedTokens}
                  hint="Marked skipped today"
                  icon={<Clock size={15} />}
                />
              </section>

              <SurfaceCard>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">Service Counters</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Counter assignments, currently called tokens, and staff queue controls.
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
                  staffProfile={staffProfile}
                  busyAction={busyAction}
                  onCallNext={handleCallNext}
                  onComplete={handleComplete}
                  onSkip={handleSkip}
                />
              </SurfaceCard>

              <SurfaceCard>
                <RecentTokensSection
                  recentTokens={recentTokens}
                  counters={counters}
                  services={services}
                  statusFilter={statusFilter}
                  counterFilter={counterFilter}
                  serviceFilter={serviceFilter}
                  onFilterChange={handleFilterFetch}
                />
              </SurfaceCard>
            </>
          )}

          {section === "tokens" && (
            <SurfaceCard>
              <RecentTokensSection
                recentTokens={recentTokens}
                counters={counters}
                services={services}
                statusFilter={statusFilter}
                counterFilter={counterFilter}
                serviceFilter={serviceFilter}
                onFilterChange={handleFilterFetch}
              />
            </SurfaceCard>
          )}

          {section === "counters" && (
            <SurfaceCard>
              <div>
                <h2 className="text-base font-semibold text-white">Service Counters</h2>
                <p className="mt-0.5 text-xs text-white/60">
                  Assigned staff, active called tokens, and Call Next / Complete / Skip controls.
                </p>
              </div>
              <CountersGrid
                counters={counters}
                staffProfile={staffProfile}
                busyAction={busyAction}
                onCallNext={handleCallNext}
                onComplete={handleComplete}
                onSkip={handleSkip}
              />
            </SurfaceCard>
          )}
        </>
      )}
    </StaffShell>
  );
}

function CountersGrid({
  counters,
  staffProfile,
  busyAction,
  onCallNext,
  onComplete,
  onSkip,
}: {
  counters: BackendDashboardCounterDto[];
  staffProfile: BackendStaffProfileDto | null;
  busyAction: string | null;
  onCallNext: (counter: BackendDashboardCounterDto) => void;
  onComplete: (tokenId: string, displayToken: string) => void;
  onSkip: (tokenId: string, displayToken: string) => void;
}) {
  if (counters.length === 0) {
    return (
      <div className="mt-4">
        <StateNotice
          kind="empty"
          title="No active counters configured"
          message="Active counters provisioned by an administrator will appear here."
        />
      </div>
    );
  }

  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {counters.map((counter) => {
        const current = counter.currentCalledToken;
        const isAssignedToMe =
          staffProfile?.role === "ADMIN" ||
          (counter.assignedStaffName !== null &&
            counter.assignedStaffName === staffProfile?.name);

        return (
          <div
            key={counter.counterId}
            className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#15151b] p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-white">{counter.counterName}</span>
                  <StatusBadge variant="active" label={`#${counter.counterNumber}`} />
                  {staffProfile?.role === "STAFF" && (
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        isAssignedToMe
                          ? "border-indigo-400/35 bg-indigo-500/15 text-indigo-200"
                          : "border-white/10 bg-white/[0.04] text-white/50"
                      }`}
                    >
                      {isAssignedToMe ? "Assigned to you" : "Other staff"}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-white/60">
                  {counter.serviceName} · Avg. {counter.averageServiceMinutes} min
                </div>
                <div className="mt-0.5 text-xs text-white/50">
                  Assigned Staff:{" "}
                  <span className="text-white/80">
                    {counter.assignedStaffName ?? "Unassigned"}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0e0e12] px-3 py-1.5 text-right">
                <div className="text-[10px] uppercase tracking-wider text-white/45">
                  Serving Now
                </div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-300">
                  {current ? `#${current.displayToken}` : "Idle"}
                </div>
                {current && (
                  <div className="mt-0.5 text-[10px] text-white/55">{current.customerName}</div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <span className="text-xs text-white/55">
                {counter.waitingTokens} waiting · {counter.completedTokens} done ·{" "}
                {counter.skippedTokens} skipped
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {current ? (
                  <>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onComplete(current.id, current.displayToken)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      <CheckCircle2 size={12} /> Complete
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onSkip(current.id, current.displayToken)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10 disabled:opacity-50"
                    >
                      <SkipForward size={12} /> Skip
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={busyAction !== null || counter.waitingTokens === 0}
                    onClick={() => onCallNext(counter)}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#050505] hover:bg-white/90 disabled:opacity-50"
                  >
                    Call Next <ArrowRight size={12} />
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RecentTokensSection({
  recentTokens,
  counters,
  services,
  statusFilter,
  counterFilter,
  serviceFilter,
  onFilterChange,
}: {
  recentTokens: BackendRecentTokensResponseDto;
  counters: BackendDashboardCounterDto[];
  services: BackendServiceDto[];
  statusFilter: "all" | BackendTokenStatus;
  counterFilter: string;
  serviceFilter: string;
  onFilterChange: (next: {
    nextPage?: number;
    nextStatus?: "all" | BackendTokenStatus;
    nextCounter?: string;
    nextService?: string;
  }) => void;
}) {
  const { items, pagination } = recentTokens;

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">Recent Tokens</h2>
          <p className="mt-0.5 text-xs text-white/60">
            Paginated token log ordered newest first with status, service, and counter filters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) =>
              onFilterChange({
                nextPage: 1,
                nextStatus: e.target.value as "all" | BackendTokenStatus,
              })
            }
            className="h-9 rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
          >
            <option value="all">All statuses</option>
            <option value="WAITING">Waiting</option>
            <option value="CALLED">Called</option>
            <option value="COMPLETED">Completed</option>
            <option value="SKIPPED">Skipped</option>
          </select>

          <select
            aria-label="Filter by service"
            value={serviceFilter}
            onChange={(e) =>
              onFilterChange({ nextPage: 1, nextService: e.target.value })
            }
            className="h-9 rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
          >
            <option value="all">All services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by counter"
            value={counterFilter}
            onChange={(e) =>
              onFilterChange({ nextPage: 1, nextCounter: e.target.value })
            }
            className="h-9 rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
          >
            <option value="all">All counters</option>
            {counters.map((c) => (
              <option key={c.counterId} value={c.counterId}>
                {c.counterName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-5">
          <StateNotice
            kind="empty"
            title="No tokens match your filter"
            message="Adjust the status, service, or counter filters, or wait for new customer bookings."
            action={
              (statusFilter !== "all" ||
                counterFilter !== "all" ||
                serviceFilter !== "all") && (
                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({
                      nextPage: 1,
                      nextStatus: "all",
                      nextCounter: "all",
                      nextService: "all",
                    })
                  }
                  className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                >
                  Reset Filters
                </button>
              )
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto rounded-xl border border-white/10 bg-[#15151b]">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-white/50">
                  <th className="px-4 py-3">Token</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Counter</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {items.map((item) => (
                  <tr key={item.id} className="transition hover:bg-white/[0.02]">
                    <td className="px-4 py-3 font-mono font-semibold text-white">
                      <Link
                        href={`/track/${encodeURIComponent(item.id)}`}
                        className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 hover:border-indigo-400/50"
                      >
                        #{item.displayToken}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-medium text-white">{item.customerName}</td>
                    <td className="px-4 py-3 text-white/80">{item.serviceName}</td>
                    <td className="px-4 py-3 text-white/75">{item.counterName}</td>
                    <td className="px-4 py-3">
                      <StatusBadge variant={mapBackendTokenStatus(item.status)} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-white/60">
                      {new Date(item.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-white/60">
            <span>
              Showing page {pagination.page} of {Math.max(1, pagination.totalPages)} (
              {pagination.totalItems} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pagination.page <= 1}
                onClick={() => onFilterChange({ nextPage: pagination.page - 1 })}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 font-medium text-white/80 hover:bg-white/10 disabled:opacity-40"
              >
                <ChevronLeft size={13} /> Previous
              </button>
              <button
                type="button"
                disabled={pagination.page >= pagination.totalPages}
                onClick={() => onFilterChange({ nextPage: pagination.page + 1 })}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 font-medium text-white/80 hover:bg-white/10 disabled:opacity-40"
              >
                Next <ChevronRight size={13} />
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}
