"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth, useUser } from "@clerk/nextjs";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { AuthenticatedShell } from "@/components/layout/WorkspaceHeader";
import {
  BusinessProfileCard,
  EvaluationMetricsGrid,
  TrustSummaryPanel,
} from "@/components/workspace/BusinessProfilePanels";
import { ApiError } from "@/lib/api";
import type { CompanyProfile } from "@/lib/company";
import {
  fetchEvaluationReport,
  fetchTrustSummary,
  type MatchingEvaluationReport,
  type TrustSummaryData,
} from "@/lib/trust";

interface AuthStatusClientProps {
  company: CompanyProfile | null;
  initialBackendError?: string | null;
}

export default function AuthStatusClient({
  company,
  initialBackendError,
}: AuthStatusClientProps) {
  const { isLoaded, userId, getToken } = useAuth();
  const { user } = useUser();

  const [trustData, setTrustData] = useState<TrustSummaryData | null>(null);
  const [evalReport, setEvalReport] = useState<MatchingEvaluationReport | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(Boolean(company));
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [showEvalDetails, setShowEvalDetails] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!isLoaded || !company) return;
    let cancelled = false;

    async function run() {
      try {
        const token = await getToken();
        if (!token) {
          if (!cancelled) setInsightsError("Session token unavailable.");
          return;
        }

        const [trustRes, evalRes] = await Promise.all([
          fetchTrustSummary(token),
          fetchEvaluationReport(token),
        ]);
        if (!cancelled) {
          setTrustData(trustRes);
          setEvalReport(evalRes);
          setInsightsError(null);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setInsightsError(
            err instanceof ApiError
              ? `${err.message} (HTTP ${err.status})`
              : "Could not load business completeness and sample match results."
          );
        }
      } finally {
        if (!cancelled) setInsightsLoading(false);
      }
    }

    void run();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, company, getToken, reloadTick]);

  function handleRetryInsights() {
    setInsightsLoading(true);
    setInsightsError(null);
    setReloadTick((t) => t + 1);
  }

  const trust = trustData?.trustIndicators;

  return (
    <AuthenticatedShell
      active="dashboard"
      companyName={company?.name}
      companyMeta={company ? `${company.city}, ${company.state}` : undefined}
    >
      {initialBackendError && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <div className="text-sm font-semibold text-amber-200">
              Could not verify business profile with backend
            </div>
            <p className="mt-1 text-xs text-amber-100/80">{initialBackendError}</p>
          </div>
          <Link
            href="/onboarding"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-300/40 bg-amber-400/15 px-3.5 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-400/25"
          >
            Go to Business Setup <ArrowRight size={13} />
          </Link>
        </div>
      )}

      <section className="rounded-2xl border border-white/10 bg-[#0e0e12] p-4 sm:p-6">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
          <ShieldCheck size={14} /> Your Workspace
        </div>
        <h1 className="mt-2 text-xl font-semibold sm:text-2xl">
          Welcome{user?.firstName ? `, ${user.firstName}` : ""}
        </h1>
        <p className="mt-1 text-sm text-white/65">
          {company
            ? "Your business profile is ready. Add what you need or offer, view partner matches, and respond to connection requests."
            : "You are signed in."}
        </p>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="min-w-0 rounded-xl border border-white/10 bg-[#15151b] p-4">
            <div className="text-xs text-white/50">Signed-in Account</div>
            <div className="mt-1 break-all font-mono text-sm text-white">
              {user?.primaryEmailAddress?.emailAddress ??
                (isLoaded ? userId ?? "Signed out" : "Loading...")}
            </div>
            {user?.primaryEmailAddress?.emailAddress && userId && (
              <div className="mt-1 break-all text-xs text-white/50">ID: {userId}</div>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-[#15151b] p-4">
            <div className="text-xs text-white/50">Profile Setup</div>
            <div className="mt-1 text-sm font-medium text-white">
              {company ? "Business Profile Saved" : "Waiting for Verification"}
            </div>
            {company && (
              <div className="mt-1 text-xs text-emerald-300">
                Ready for matching &amp; connection requests
              </div>
            )}
          </div>
        </div>
      </section>

      {company && (
        <>
          <BusinessProfileCard
            business={company}
            actions={
              <>
                <Link
                  href="/matches"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-black transition hover:bg-white/90 sm:w-auto sm:py-2"
                >
                  Explore Matches <ArrowRight size={13} />
                </Link>
                <Link
                  href="/listings"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 sm:w-auto sm:py-2"
                >
                  What You Need &amp; Offer <ArrowRight size={13} />
                </Link>
                <Link
                  href="/connections"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 sm:w-auto sm:py-2"
                >
                  Connection Requests <ArrowRight size={13} />
                </Link>
              </>
            }
          />

          {insightsError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs text-amber-200"
            >
              <span>{insightsError}</span>
              <button
                type="button"
                onClick={handleRetryInsights}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/40 bg-amber-400/15 px-3 py-1.5 font-semibold hover:bg-amber-400/25"
              >
                <RefreshCw size={12} /> Retry
              </button>
            </div>
          )}

          {insightsLoading && !trust && (
            <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-[#0e0e12] p-6 text-xs text-white/60">
              <Loader2 size={14} className="animate-spin" /> Loading business information and sample
              match results...
            </div>
          )}

          {trust && <TrustSummaryPanel trust={trust} />}

          {evalReport && (
            <EvaluationMetricsGrid
              datasetNotice={evalReport.datasetNotice}
              precisionAt5={evalReport.metrics.precisionAt5}
              constraintAccuracy={evalReport.metrics.constraintAccuracy}
              correctExclusionDecisions={evalReport.metrics.correctExclusionDecisions}
              totalExpectedExclusions={evalReport.metrics.totalExpectedExclusions}
              seededCompanies={evalReport.datasetSize.seededCompanies}
              seededListings={evalReport.datasetSize.seededListings}
              headerAction={
                <button
                  type="button"
                  onClick={() => setShowEvalDetails((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/10"
                >
                  {showEvalDetails ? "Hide details" : "View sample cases"}
                  <ChevronDown
                    size={13}
                    className={`transition ${showEvalDetails ? "rotate-180" : ""}`}
                  />
                </button>
              }
              extraContent={
                showEvalDetails && (
                  <div className="mt-4 space-y-4 border-t border-white/10 pt-4 text-xs">
                    <div className="grid gap-2 sm:grid-cols-2">
                      {evalReport.queryResults.map((q) => (
                        <div
                          key={q.queryId}
                          className="rounded-xl border border-white/10 bg-[#15151b] p-3"
                        >
                          <div className="font-semibold text-white">{q.label}</div>
                          <div className="mt-1 text-white/65">
                            Top match:{" "}
                            {q.predictedTop5[0]
                              ? `${q.predictedTop5[0].companyName} (${q.predictedTop5[0].score}%)`
                              : "None"}{" "}
                            · Top-5: {q.precisionAt5}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="rounded-xl border border-white/10 bg-[#15151b] p-3">
                      <div className="font-semibold text-white/85">
                        Requirement Check Cases ({evalReport.constraintResults.length})
                      </div>
                      <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                        {evalReport.constraintResults.map((c) => (
                          <div
                            key={c.caseId}
                            className="flex min-w-0 items-center gap-1.5 text-white/70"
                          >
                            <CheckCircle2
                              size={12}
                              className={`shrink-0 ${c.passed ? "text-emerald-300" : "text-red-300"}`}
                            />
                            <span className="truncate">{c.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="text-[11px] text-white/50">
                      Limitations: {evalReport.knownLimitations.join(" ")}
                    </div>
                  </div>
                )
              }
            />
          )}
        </>
      )}
    </AuthenticatedShell>
  );
}
