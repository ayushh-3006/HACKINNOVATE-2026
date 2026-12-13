"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SignOutButton, useAuth, useUser } from "@clerk/nextjs";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  MonitorCheck,
  RefreshCw,
  ShieldAlert,
  SkipForward,
  Ticket,
  Users,
  XCircle,
} from "lucide-react";
import OrganizationSetupPanel from "@/components/dashboard/OrganizationSetupPanel";
import StaffShell, { type StaffSection } from "@/components/layout/StaffShell";
import { StatTile, StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import { ApiError } from "@/lib/api";
import type { BackendTokenStatus } from "@/lib/backend-types";
import { isValidClerkPublishableKey } from "@/lib/clerk-config";
import {
  fetchStaffDashboardBundle,
  requestCallNextToken,
  requestCancelToken,
  requestCompleteToken,
  requestSkipToken,
  requestUpdateCounterStatus,
  type RecentTokensFilterParams,
  type StaffCounterSnapshot,
  type StaffDashboardOverview,
  type StaffProfileInfo,
  type StaffRecentTokenItem,
  type StaffRecentTokensPage,
  type StaffServiceOption,
} from "@/lib/staff-queue-service";

const HAS_CLERK_KEY = isValidClerkPublishableKey(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);
const PAGE_LIMIT = 10;

export default function StaffDashboardClient({
  serverClerkConfigured = HAS_CLERK_KEY,
  missingClerkKeys = [],
  initialSection = "overview",
}: {
  serverClerkConfigured?: boolean;
  missingClerkKeys?: string[];
  initialSection?: StaffSection;
} = {}) {
  if (!HAS_CLERK_KEY || !serverClerkConfigured) {
    const missingDesc =
      missingClerkKeys.length > 0
        ? `Missing or placeholder Clerk environment variable(s): ${missingClerkKeys.join(", ")}.`
        : "Clerk authentication keys are not configured for this environment.";
    return (
      <StaffShell
        activeSection="overview"
        onSelectSection={() => {}}
        waitingCount={0}
        activeCountersCount={0}
        staffProfile={null}
      >
        <StateNotice
          kind="error"
          title="Staff authentication is unavailable"
          message={`${missingDesc} Protected staff routes remain locked until configured.`}
          action={
            <div className="flex flex-wrap gap-2">
              <Link
                href="/queue"
                className="rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                Open Public Queue
              </Link>
              <Link
                href="/"
                className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
              >
                Back to Home
              </Link>
            </div>
          }
        />
      </StaffShell>
    );
  }
  return <ClerkStaffDashboard initialSection={initialSection} />;
}

function ClerkStaffDashboard({ initialSection }: { initialSection: StaffSection }) {
  const { isLoaded, userId, getToken } = useAuth();
  const { user } = useUser();

  return (
    <StaffDashboardView
      initialSection={initialSection}
      isAuthLoaded={isLoaded}
      isSignedIn={Boolean(userId)}
      getToken={getToken}
      fallbackUserName={user?.fullName ?? user?.firstName ?? user?.primaryEmailAddress?.emailAddress}
    />
  );
}

function StaffDashboardView({
  initialSection,
  isAuthLoaded,
  isSignedIn,
  getToken,
  fallbackUserName,
}: {
  initialSection: StaffSection;
  isAuthLoaded: boolean;
  isSignedIn: boolean;
  getToken: () => Promise<string | null>;
  fallbackUserName?: string | null;
}) {
  const router = useRouter();
  const [section, setSection] = useState<StaffSection>(initialSection);
  const [staffProfile, setStaffProfile] = useState<StaffProfileInfo | null>(null);
  const [overview, setOverview] = useState<StaffDashboardOverview | null>(null);
  const [counters, setCounters] = useState<StaffCounterSnapshot[]>([]);
  const [recentTokens, setRecentTokens] = useState<StaffRecentTokensPage | null>(null);
  const [services, setServices] = useState<StaffServiceOption[]>([]);

  const [filters, setFilters] = useState<RecentTokensFilterParams>({
    page: 1,
    limit: PAGE_LIMIT,
    status: "ALL",
  });

  const [isLoading, setIsLoading] = useState(true);
  const [reloadTick, setReloadTick] = useState(0);
  const [loadError, setLoadError] = useState<{
    message: string;
    status?: number;
    code?: string;
  } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const isAdminSection =
    section === "services" || section === "staff" || section === "setup";
  const effectiveSection: StaffSection =
    isAdminSection && staffProfile && staffProfile.role !== "ADMIN" ? "overview" : section;

  useEffect(() => {
    if (!isAuthLoaded || !isSignedIn) return;
    let cancelled = false;

    async function run() {
      try {
        const token = await getToken();
        if (HAS_CLERK_KEY && !token) {
          if (!cancelled) {
            setLoadError({
              message: "Authentication session token is unavailable. Please sign in again.",
              status: 401,
              code: "UNAUTHORIZED",
            });
          }
          return;
        }

        const bundle = await fetchStaffDashboardBundle(filters, token);
        if (!cancelled) {
          setStaffProfile(bundle.staffProfile);
          setOverview(bundle.overview);
          setCounters(bundle.counters);
          setRecentTokens(bundle.recentTokens);
          setServices(bundle.services);
          setLoadError(null);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          if (err instanceof ApiError) {
            setLoadError({
              message: err.message,
              status: err.status,
              code: err.code,
            });
          } else {
            setLoadError({
              message: "Unable to load staff dashboard data.",
            });
          }
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [isAuthLoaded, isSignedIn, getToken, filters, reloadTick]);

  useEffect(() => {
    if (loadError?.code === "STAFF_NOT_REGISTERED") {
      router.replace("/register-organization");
    }
  }, [loadError?.code, router]);

  function triggerReload() {
    setIsLoading(true);
    setLoadError(null);
    setReloadTick((t) => t + 1);
  }

  async function runAuthenticatedAction(
    actionKey: string,
    successLabel: string,
    operation: (token: string | null) => Promise<unknown>
  ) {
    if (busyAction !== null) return;
    setActionError(null);
    setActionSuccess(null);
    setBusyAction(actionKey);

    try {
      const token = await getToken();
      if (HAS_CLERK_KEY && !token) {
        setActionError("Your session has expired. Please sign in again.");
        return;
      }
      await operation(token);
      setActionSuccess(successLabel);
      triggerReload();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setActionError(err.message);
      } else {
        setActionError("Action failed while contacting QueueFlow server.");
      }
    } finally {
      setBusyAction(null);
    }
  }

  function handleCallNext(counter: StaffCounterSnapshot) {
    void runAuthenticatedAction(
      `call-${counter.counterId}`,
      `Called next waiting token at ${counter.counterName}.`,
      (token) => requestCallNextToken(counter.counterId, token)
    );
  }

  function handleComplete(tokenId: string, displayToken: string) {
    void runAuthenticatedAction(
      `complete-${tokenId}`,
      `Token #${displayToken} marked as Completed.`,
      (token) => requestCompleteToken(tokenId, token)
    );
  }

  function handleSkip(tokenId: string, displayToken: string) {
    void runAuthenticatedAction(
      `skip-${tokenId}`,
      `Token #${displayToken} marked as Skipped. Queue positions updated automatically.`,
      (token) => requestSkipToken(tokenId, token)
    );
  }

  function handleCancel(tokenId: string, displayToken: string) {
    void runAuthenticatedAction(
      `cancel-${tokenId}`,
      `Token #${displayToken} marked as Cancelled. Queue positions updated automatically.`,
      (token) => requestCancelToken(tokenId, token)
    );
  }

  function handleToggleCounterStatus(counter: StaffCounterSnapshot) {
    const nextIsActive = !counter.isActive;
    void runAuthenticatedAction(
      `toggle-${counter.counterId}`,
      `${counter.counterName} ${nextIsActive ? "activated" : "paused"}.`,
      (token) => requestUpdateCounterStatus(counter.counterId, nextIsActive, token)
    );
  }

  function updateFilters(patch: Partial<RecentTokensFilterParams>) {
    setIsLoading(true);
    setLoadError(null);
    setFilters((prev) => ({
      ...prev,
      ...patch,
      page: patch.page ?? 1,
    }));
  }

  const waitingTotal = overview?.waitingTokens ?? 0;
  const activeCountersTotal = overview?.activeCounters ?? counters.length;
  const isAccessDenied = loadError?.status === 401 || loadError?.status === 403;

  return (
    <StaffShell
      activeSection={effectiveSection}
      onSelectSection={setSection}
      waitingCount={waitingTotal}
      activeCountersCount={activeCountersTotal}
      staffProfile={staffProfile}
      fallbackUserName={fallbackUserName}
    >
      {!isAuthLoaded ? (
        <StateNotice
          kind="loading"
          title="Checking authentication session"
          message="Verifying your QueueFlow staff sign-in status..."
        />
      ) : !isSignedIn ? (
        <SurfaceCard>
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-300">
                <ShieldAlert size={14} /> Authentication Required
              </div>
              <h1 className="text-xl font-semibold text-white">Sign in to access Staff Console</h1>
              <p className="text-sm text-white/65">
                Please sign in with your authorized QueueFlow staff or admin account to view
                queues and operate counters.
              </p>
            </div>
            <Link
              href="/sign-in"
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#050505] hover:bg-white/90"
            >
              <LogIn size={14} /> Sign In
            </Link>
          </div>
        </SurfaceCard>
      ) : (
        <>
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
                  {staffProfile?.organization?.name ??
                    (overview ? `Live Operations · ${overview.dateRange.from}` : "QueueFlow Staff Operations")}
                </h1>
                <p className="mt-1 text-xs text-white/60 sm:text-sm">
                  {staffProfile
                    ? `${staffProfile.organization ? `${staffProfile.organization.businessTypeLabel} · ` : ""}Signed in as ${staffProfile.name}${staffProfile.email ? ` (${staffProfile.email})` : ""}`
                    : "Manage live counter queues, call next tokens, and monitor daily throughput."}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={triggerReload}
                  disabled={isLoading || busyAction !== null}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-white/85 transition hover:bg-white/10 disabled:opacity-60"
                >
                  <RefreshCw size={13} className={isLoading ? "animate-spin" : ""} />
                  {isLoading ? "Refreshing..." : "Refresh"}
                </button>
                <Link
                  href={
                    staffProfile?.organization?.slug
                      ? `/book?org=${encodeURIComponent(staffProfile.organization.slug)}`
                      : "/book"
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] transition hover:bg-white/90"
                >
                  Customer Booking <ArrowRight size={13} />
                </Link>
              </div>
            </div>
          </SurfaceCard>

          {actionError && (
            <StateNotice
              kind="error"
              title="Action could not be completed"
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

          {actionSuccess && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 size={15} /> {actionSuccess}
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

          {isLoading ? (
            <StateNotice
              kind="loading"
              title="Loading dashboard data"
              message="Fetching staff profile, queue overview, active counters, and recent tokens..."
            />
          ) : loadError?.code === "STAFF_NOT_REGISTERED" ? (
            <SurfaceCard>
              <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                    <ShieldAlert size={14} /> Complete Organization Onboarding
                  </div>
                  <h2 className="text-lg font-semibold text-white">
                    Your account is not linked to an organization yet
                  </h2>
                  <p className="max-w-2xl text-xs leading-relaxed text-white/65 sm:text-sm">
                    If you are a business owner, register your clinic, salon, bank, or service
                    center to create your workspace and Admin dashboard. If you are a staff member,
                    ask your organization Admin to add your email in Organization Setup.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/register-organization"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#050505] hover:bg-white/90"
                  >
                    Register Your Organization <ArrowRight size={13} />
                  </Link>
                  {HAS_CLERK_KEY && (
                    <SignOutButton redirectUrl="/sign-in">
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                      >
                        <LogOut size={13} /> Switch Account
                      </button>
                    </SignOutButton>
                  )}
                </div>
              </div>
            </SurfaceCard>
          ) : loadError ? (
            <div className="space-y-4">
              <StateNotice
                kind="error"
                title={
                  loadError.status === 403
                    ? "Organization membership required"
                    : loadError.status === 401
                      ? "Authentication required"
                      : "Failed to load staff dashboard"
                }
                message={loadError.message}
                action={
                  <div className="flex flex-wrap gap-2">
                    {loadError.code === "STAFF_NOT_REGISTERED" && (
                      <Link
                        href="/register-organization"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
                      >
                        Register Your Organization <ArrowRight size={13} />
                      </Link>
                    )}
                    {isAccessDenied && HAS_CLERK_KEY ? (
                      <SignOutButton redirectUrl="/sign-in">
                        <button
                          type="button"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                        >
                          <LogOut size={13} /> Switch Account
                        </button>
                      </SignOutButton>
                    ) : isAccessDenied ? (
                      <Link
                        href="/sign-in"
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
                      >
                        <LogIn size={13} /> Sign In
                      </Link>
                    ) : null}
                    <button
                      type="button"
                      onClick={triggerReload}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300/35 bg-rose-400/15 px-3.5 py-2 text-xs font-semibold text-rose-100 hover:bg-rose-400/25"
                    >
                      <RefreshCw size={13} /> Retry
                    </button>
                  </div>
                }
              />
            </div>
          ) : (
            <>
              {effectiveSection === "overview" && overview && (
                <>
                  {staffProfile?.role === "ADMIN" && overview.activeServices === 0 && (
                    <SurfaceCard>
                      <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                            Quick Admin Setup
                          </div>
                          <h2 className="mt-1 text-base font-semibold text-white">
                            Add services and staff to start accepting tokens
                          </h2>
                          <p className="mt-0.5 text-xs text-white/60">
                            Create your organization&apos;s services, add counters, and invite team
                            members from the admin tabs.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => setSection("services")}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90"
                          >
                            Add Services <ArrowRight size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setSection("staff")}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                          >
                            Manage Staff
                          </button>
                        </div>
                      </div>
                    </SurfaceCard>
                  )}

                  <section
                    aria-label="Queue overview metrics"
                    className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
                  >
                    <StatTile
                      label="Total Tokens"
                      value={overview.totalTokens}
                      hint={`${overview.activeServices} active services`}
                      icon={<Ticket size={15} />}
                    />
                    <StatTile
                      label="Waiting Tokens"
                      value={overview.waitingTokens}
                      hint="In queue right now"
                      icon={<Users size={15} />}
                    />
                    <StatTile
                      label="Currently Called"
                      value={overview.servingTokens}
                      hint={`${overview.activeCounters} active counters`}
                      icon={<MonitorCheck size={15} />}
                    />
                    <StatTile
                      label="Completed Tokens"
                      value={overview.completedTokens}
                      hint={`${overview.activeStaff} active staff`}
                      icon={<CheckCircle2 size={15} />}
                    />
                    <StatTile
                      label="Skipped Tokens"
                      value={overview.skippedTokens}
                      hint="Marked skipped in range"
                      icon={<Clock size={15} />}
                    />
                  </section>

                  <SurfaceCard>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="text-base font-semibold text-white">
                          Active Service Counters
                        </h2>
                        <p className="mt-0.5 text-xs text-white/60">
                          Call next waiting token, complete or skip the currently called token.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSection("counters")}
                        className="text-xs font-medium text-indigo-300 hover:text-indigo-200"
                      >
                        View all counters →
                      </button>
                    </div>
                    <CountersGrid
                      counters={counters}
                      staffRole={staffProfile?.role}
                      busyAction={busyAction}
                      onCallNext={handleCallNext}
                      onComplete={handleComplete}
                      onSkip={handleSkip}
                      onCancel={handleCancel}
                      onToggleStatus={handleToggleCounterStatus}
                    />
                  </SurfaceCard>

                  <SurfaceCard>
                    <RecentTokensSection
                      recentTokens={recentTokens}
                      counters={counters}
                      services={services}
                      filters={filters}
                      busyAction={busyAction}
                      onFilterChange={updateFilters}
                      onComplete={handleComplete}
                      onSkip={handleSkip}
                      onCancel={handleCancel}
                    />
                  </SurfaceCard>
                </>
              )}

              {effectiveSection === "tokens" && (
                <SurfaceCard>
                  <RecentTokensSection
                    recentTokens={recentTokens}
                    counters={counters}
                    services={services}
                    filters={filters}
                    busyAction={busyAction}
                    onFilterChange={updateFilters}
                    onComplete={handleComplete}
                    onSkip={handleSkip}
                    onCancel={handleCancel}
                  />
                </SurfaceCard>
              )}

              {effectiveSection === "counters" && (
                <SurfaceCard>
                  <div>
                    <h2 className="text-base font-semibold text-white">Service Counters</h2>
                    <p className="mt-0.5 text-xs text-white/60">
                      Counter assignments, called tokens, and queue actions.
                    </p>
                  </div>
                  <CountersGrid
                    counters={counters}
                    staffRole={staffProfile?.role}
                    busyAction={busyAction}
                    onCallNext={handleCallNext}
                    onComplete={handleComplete}
                    onSkip={handleSkip}
                    onCancel={handleCancel}
                    onToggleStatus={handleToggleCounterStatus}
                  />
                </SurfaceCard>
              )}

              {(effectiveSection === "services" ||
                effectiveSection === "staff" ||
                effectiveSection === "setup") &&
                staffProfile?.role === "ADMIN" &&
                staffProfile.organizationId && (
                  <OrganizationSetupPanel
                    organizationId={staffProfile.organizationId}
                    actorStaffId={staffProfile.id}
                    mode={effectiveSection === "setup" ? "all" : effectiveSection}
                    getToken={getToken}
                    onOrganizationUpdated={triggerReload}
                    onOpenSection={setSection}
                  />
                )}
            </>
          )}
        </>
      )}
    </StaffShell>
  );
}

function CountersGrid({
  counters,
  staffRole,
  busyAction,
  onCallNext,
  onComplete,
  onSkip,
  onCancel,
  onToggleStatus,
}: {
  counters: StaffCounterSnapshot[];
  staffRole?: string;
  busyAction: string | null;
  onCallNext: (counter: StaffCounterSnapshot) => void;
  onComplete: (tokenId: string, displayToken: string) => void;
  onSkip: (tokenId: string, displayToken: string) => void;
  onCancel: (tokenId: string, displayToken: string) => void;
  onToggleStatus: (counter: StaffCounterSnapshot) => void;
}) {
  if (counters.length === 0) {
    return (
      <div className="mt-4">
        <StateNotice
          kind="empty"
          title="No active counters found"
          message="No active service counters are currently configured on the backend."
        />
      </div>
    );
  }

  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2">
      {counters.map((counter) => {
        const called = counter.currentCalledToken;
        const canCallNext =
          !called && counter.waitingTokens > 0 && busyAction === null && counter.isActive;

        return (
          <div
            key={counter.counterId}
            className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#15151b] p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-white">
                    {counter.counterName} (#{counter.counterNumber})
                  </span>
                  <StatusBadge variant={counter.isActive ? "active" : "paused"} />
                </div>
                <div className="mt-1 text-xs text-white/60">{counter.serviceName}</div>
                <div className="mt-0.5 text-xs text-white/50">
                  Assigned Staff:{" "}
                  <span className="text-white/80">
                    {counter.assignedStaffName ?? "Unassigned"}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#0e0e12] px-3 py-1.5 text-right">
                <div className="text-[10px] uppercase tracking-wider text-white/45">
                  Called Token
                </div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-sky-300">
                  {called ? `#${called.displayToken}` : "Idle"}
                </div>
                {called && (
                  <div className="text-[10px] text-white/55">{called.customerName}</div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-lg border border-white/10 bg-[#0e0e12] px-3 py-2 text-center text-[11px]">
              <div>
                <div className="text-white/45">Waiting</div>
                <div className="font-semibold text-white">{counter.waitingTokens}</div>
              </div>
              <div>
                <div className="text-white/45">Completed</div>
                <div className="font-semibold text-emerald-300">{counter.completedTokens}</div>
              </div>
              <div>
                <div className="text-white/45">Skipped</div>
                <div className="font-semibold text-orange-300">{counter.skippedTokens}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <span className="text-xs text-white/50">
                Avg. {counter.averageServiceMinutes} min/visit
              </span>

              <div className="flex flex-wrap items-center gap-1.5">
                {staffRole === "ADMIN" && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => onToggleStatus(counter)}
                    className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10 disabled:opacity-50"
                  >
                    {counter.isActive ? "Pause" : "Resume"}
                  </button>
                )}

                {called && (
                  <>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onComplete(called.id, called.displayToken)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                    >
                      <CheckCircle2 size={12} /> Complete
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onSkip(called.id, called.displayToken)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10 disabled:opacity-50"
                    >
                      <SkipForward size={12} /> Skip
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onCancel(called.id, called.displayToken)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                    >
                      <XCircle size={12} /> Cancel
                    </button>
                  </>
                )}

                <button
                  type="button"
                  disabled={!canCallNext}
                  onClick={() => onCallNext(counter)}
                  className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#050505] hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Call Next <ArrowRight size={12} />
                </button>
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
  filters,
  busyAction,
  onFilterChange,
  onComplete,
  onSkip,
  onCancel,
}: {
  recentTokens: StaffRecentTokensPage | null;
  counters: StaffCounterSnapshot[];
  services: StaffServiceOption[];
  filters: RecentTokensFilterParams;
  busyAction: string | null;
  onFilterChange: (patch: Partial<RecentTokensFilterParams>) => void;
  onComplete: (tokenId: string, displayToken: string) => void;
  onSkip: (tokenId: string, displayToken: string) => void;
  onCancel: (tokenId: string, displayToken: string) => void;
}) {
  const items: StaffRecentTokenItem[] = recentTokens?.items ?? [];
  const pagination = recentTokens?.pagination ?? {
    page: 1,
    limit: PAGE_LIMIT,
    totalItems: 0,
    totalPages: 0,
  };

  return (
    <>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-base font-semibold text-white">Recent Tokens</h2>
          <p className="mt-0.5 text-xs text-white/60">
            Filter by token status, counter, or service. Waiting tokens can be skipped or
            cancelled directly; called tokens can be completed, skipped, or cancelled.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by token status"
            value={filters.status ?? "ALL"}
            onChange={(e) =>
              onFilterChange({
                status: e.target.value as BackendTokenStatus | "ALL",
              })
            }
            className="h-9 rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
          >
            <option value="ALL">All Statuses</option>
            <option value="WAITING">WAITING</option>
            <option value="CALLED">CALLED</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="SKIPPED">SKIPPED</option>
            <option value="CANCELLED">CANCELLED</option>
          </select>

          <select
            aria-label="Filter by counter"
            value={filters.counterId ?? ""}
            onChange={(e) =>
              onFilterChange({
                counterId: e.target.value || undefined,
              })
            }
            className="h-9 rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
          >
            <option value="">All Counters</option>
            {counters.map((c) => (
              <option key={c.counterId} value={c.counterId}>
                {c.counterName}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by service"
            value={filters.serviceId ?? ""}
            onChange={(e) =>
              onFilterChange({
                serviceId: e.target.value || undefined,
              })
            }
            className="h-9 rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
          >
            <option value="">All Services</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="mt-5">
          <StateNotice
            kind="empty"
            title="No tokens found"
            message="No tokens match the selected filters, or no tokens have been issued yet."
            action={
              (filters.status !== "ALL" || filters.counterId || filters.serviceId) && (
                <button
                  type="button"
                  onClick={() =>
                    onFilterChange({
                      status: "ALL",
                      counterId: undefined,
                      serviceId: undefined,
                      page: 1,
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
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-white/50">
                  <th className="px-4 py-3">Token</th>
                  <th className="px-4 py-3">Customer Name</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Counter</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {items.map((item) => {
                  const isCalled = item.backendStatus === "CALLED";
                  const isWaiting = item.backendStatus === "WAITING";
                  return (
                    <tr key={item.id} className="transition hover:bg-white/[0.02]">
                      <td className="px-4 py-3 font-mono font-semibold text-white">
                        <Link
                          href={`/track/${item.id}`}
                          className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 hover:border-indigo-400/50"
                        >
                          #{item.displayToken}
                        </Link>
                      </td>
                      <td className="px-4 py-3 font-medium text-white">{item.customerName}</td>
                      <td className="px-4 py-3 text-white/80">{item.serviceName}</td>
                      <td className="px-4 py-3 text-white/80">{item.counterName}</td>
                      <td className="px-4 py-3 text-white/60">
                        {new Date(item.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge variant={item.status} label={item.backendStatus} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {isCalled ? (
                            <>
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => onComplete(item.id, item.displayToken)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
                              >
                                <CheckCircle2 size={12} /> Complete
                              </button>
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => onSkip(item.id, item.displayToken)}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-white/75 hover:bg-white/10 disabled:opacity-50"
                              >
                                <SkipForward size={12} /> Skip
                              </button>
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => onCancel(item.id, item.displayToken)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                              >
                                <XCircle size={12} /> Cancel
                              </button>
                            </>
                          ) : isWaiting ? (
                            <>
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => onSkip(item.id, item.displayToken)}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-white/75 hover:bg-white/10 disabled:opacity-50"
                              >
                                <SkipForward size={12} /> Skip
                              </button>
                              <button
                                type="button"
                                disabled={busyAction !== null}
                                onClick={() => onCancel(item.id, item.displayToken)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25 disabled:opacity-50"
                              >
                                <XCircle size={12} /> Cancel
                              </button>
                            </>
                          ) : (
                            <span className="text-[11px] text-white/40">Closed</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-white/65">
              <span>
                Page {pagination.page} of {pagination.totalPages} · {pagination.totalItems} total
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => onFilterChange({ page: pagination.page - 1 })}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#15151b] px-3 py-1.5 font-medium text-white/85 hover:bg-white/10 disabled:opacity-40"
                >
                  <ArrowLeft size={12} /> Previous
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => onFilterChange({ page: pagination.page + 1 })}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-[#15151b] px-3 py-1.5 font-medium text-white/85 hover:bg-white/10 disabled:opacity-40"
                >
                  Next <ArrowRight size={12} />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </>
  );
}
