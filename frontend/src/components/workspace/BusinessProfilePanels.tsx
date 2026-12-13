import type { ReactNode } from "react";
import type { CompanyProfile } from "@/lib/company";
import type { TrustIndicators } from "@/lib/trust";

export function BusinessProfileCard({
  business,
  actions,
}: {
  business: CompanyProfile;
  actions?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-[#0e0e12] p-4 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-white">{business.name}</h2>
          <p className="mt-1 text-xs text-white/60">
            {business.city}, {business.state}
          </p>
          {business.description && (
            <p className="mt-2 text-sm text-white/75">{business.description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </section>
  );
}

export function TrustSummaryPanel({ trust }: { trust: TrustIndicators }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-[#0e0e12] p-4 sm:p-6">
      <div className="text-sm font-semibold text-white">Profile Completeness</div>
      <div className="mt-1 text-xs text-white/65">{trust.profileCompleteness}% complete</div>
    </section>
  );
}

export function EvaluationMetricsGrid({
  datasetNotice,
  precisionAt5,
  constraintAccuracy,
  correctExclusionDecisions,
  totalExpectedExclusions,
  seededCompanies,
  seededListings,
  headerAction,
  extraContent,
}: {
  datasetNotice: string;
  precisionAt5: string | number;
  constraintAccuracy: string | number;
  correctExclusionDecisions: number;
  totalExpectedExclusions: number;
  seededCompanies: number;
  seededListings: number;
  headerAction?: ReactNode;
  extraContent?: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/10 bg-[#0e0e12] p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white">Sample Match Results</h2>
          <p className="mt-0.5 text-xs text-white/60">{datasetNotice}</p>
        </div>
        {headerAction}
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#15151b] p-3">
          <div className="text-[11px] text-white/50">Top-5 Precision</div>
          <div className="mt-1 text-base font-semibold text-white">{precisionAt5}</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#15151b] p-3">
          <div className="text-[11px] text-white/50">Rule Accuracy</div>
          <div className="mt-1 text-base font-semibold text-white">{constraintAccuracy}</div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#15151b] p-3">
          <div className="text-[11px] text-white/50">Exclusions</div>
          <div className="mt-1 text-base font-semibold text-white">
            {correctExclusionDecisions}/{totalExpectedExclusions}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-[#15151b] p-3">
          <div className="text-[11px] text-white/50">Sample Dataset</div>
          <div className="mt-1 text-base font-semibold text-white">
            {seededCompanies} / {seededListings}
          </div>
        </div>
      </div>
      {extraContent}
    </section>
  );
}
