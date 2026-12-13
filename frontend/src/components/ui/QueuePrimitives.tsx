import type { ReactNode } from "react";
import { AlertTriangle, Inbox, Loader2 } from "lucide-react";

type BadgeVariant =
  | "waiting"
  | "called"
  | "next"
  | "serving"
  | "completed"
  | "skipped"
  | "cancelled"
  | "active"
  | "paused"
  | "appointment"
  | "walk-in"
  | "priority"
  | "neutral";

const BADGE_STYLES: Record<BadgeVariant, string> = {
  serving: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
  active: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
  called: "border-sky-400/45 bg-sky-500/20 text-sky-200",
  next: "border-indigo-400/35 bg-indigo-500/15 text-indigo-300",
  appointment: "border-indigo-400/30 bg-indigo-500/12 text-indigo-200",
  waiting: "border-amber-400/35 bg-amber-500/12 text-amber-200",
  paused: "border-amber-400/35 bg-amber-500/12 text-amber-200",
  "walk-in": "border-sky-400/30 bg-sky-500/12 text-sky-200",
  priority: "border-rose-400/35 bg-rose-500/15 text-rose-200",
  skipped: "border-orange-400/35 bg-orange-500/15 text-orange-200",
  cancelled: "border-rose-400/35 bg-rose-500/15 text-rose-200",
  completed: "border-white/15 bg-white/[0.06] text-white/70",
  neutral: "border-white/15 bg-white/[0.06] text-white/75",
};

const BADGE_LABELS: Record<BadgeVariant, string> = {
  serving: "Serving",
  called: "Called",
  next: "Up Next",
  waiting: "Waiting",
  completed: "Completed",
  skipped: "Skipped",
  cancelled: "Cancelled",
  active: "Active",
  paused: "Paused",
  appointment: "Appointment",
  "walk-in": "Walk-In",
  priority: "Priority",
  neutral: "Status",
};

export function StatusBadge({
  variant,
  label,
}: {
  variant: BadgeVariant;
  label?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-tight ${BADGE_STYLES[variant]}`}
    >
      <span
        aria-hidden="true"
        className="h-1.5 w-1.5 rounded-full bg-current opacity-85"
      />
      {label ?? BADGE_LABELS[variant]}
    </span>
  );
}

export function SurfaceCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-white/10 bg-[#0e0e12] p-4 sm:p-6 ${className}`}
    >
      {children}
    </section>
  );
}

export function StatTile({
  label,
  value,
  hint,
  icon,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#15151b] p-4">
      <div className="flex items-center justify-between gap-2 text-xs text-white/55">
        <span>{label}</span>
        {icon && <span className="text-indigo-300">{icon}</span>}
      </div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight text-white">{value}</div>
      {hint && <div className="mt-1 text-xs text-white/50">{hint}</div>}
    </div>
  );
}

export function StateNotice({
  kind,
  title,
  message,
  action,
}: {
  kind: "loading" | "empty" | "error";
  title: string;
  message: string;
  action?: ReactNode;
}) {
  if (kind === "loading") {
    return (
      <div
        role="status"
        aria-live="polite"
        className="space-y-4 rounded-2xl border border-white/10 bg-[#0e0e12] p-6"
      >
        <div className="flex items-center gap-3">
          <Loader2 size={20} className="shrink-0 animate-spin text-indigo-300" />
          <div>
            <div className="text-sm font-semibold text-white">{title}</div>
            <p className="text-xs text-white/60">{message}</p>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3" aria-hidden="true">
          <div className="h-16 animate-pulse rounded-xl bg-[#15151b]" />
          <div className="h-16 animate-pulse rounded-xl bg-[#15151b]" />
          <div className="h-16 animate-pulse rounded-xl bg-[#15151b]" />
        </div>
      </div>
    );
  }

  if (kind === "error") {
    return (
      <div
        role="alert"
        className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-rose-400/30 bg-rose-500/10 p-5 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle size={18} className="mt-0.5 shrink-0 text-rose-300" />
          <div>
            <div className="text-sm font-semibold text-rose-100">{title}</div>
            <p className="mt-1 text-xs text-rose-200/80">{message}</p>
          </div>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center gap-2.5 rounded-2xl border border-dashed border-white/15 bg-[#0e0e12]/80 px-6 py-10 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#15151b] text-white/60">
        <Inbox size={18} />
      </div>
      <div className="text-sm font-semibold text-white">{title}</div>
      <p className="max-w-md text-xs text-white/60">{message}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
