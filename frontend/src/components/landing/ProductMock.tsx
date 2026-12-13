import {
  Ticket,
  MonitorCheck,
  Clock,
  Check,
  PauseCircle,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import type { ReactNode } from "react";

/**
 * Sample QueueFlow dashboard preview showing a customer digital token,
 * an active service counter serving the queue, and a paused counter status.
 */
export default function ProductMock() {
  return (
    <div
      className="mock"
      role="img"
      aria-label="Sample QueueFlow preview: Customer holds digital token A-104 for a 10:30 AM consultation with an estimated 6-minute wait; Counter 2 is actively serving token A-102 on schedule; Counter 1 is temporarily paused with pending tokens routed to Counter 3."
    >
      <div className="mock-bar" aria-hidden="true">
        <div className="mock-dots">
          <span />
          <span />
          <span />
        </div>
        <div className="mock-title">
          <span className="mock-logo">QF</span>
          City Care Center · Morning Queue
          <span className="mock-saved">
            <Check size={11} /> Live Preview
          </span>
        </div>
        <div className="mock-run">
          <Sparkles size={10} /> Counter Sync
        </div>
      </div>

      <div className="mock-canvas" aria-hidden="true">
        <div className="mock-row">
          <MockNode
            accent="#6366f1"
            icon={<Ticket size={11} />}
            title="Token #A-104"
            inLabel="Visitor"
            outLabel="Checked In"
            outColor="#818cf8"
          >
            <div className="mock-label">Appointment &amp; Queue</div>
            <div className="mock-field">
              General Consultation · 10:30 AM Slot · Digital token issued on mobile
            </div>
            <div className="mock-meta">
              <span>Est. Wait: ~6 mins</span>
              <span>2nd in line</span>
            </div>
          </MockNode>

          <div className="mock-link" />

          <MockNode
            accent="#10b981"
            icon={<MonitorCheck size={11} />}
            title="Counter 2 · Desk B"
            inLabel="Active"
            outLabel="Serving #A-102"
            outColor="#34d399"
          >
            <div className="mock-score-row">
              <span className="mock-label">Queue Pace</span>
              <span className="mock-score-badge">On Schedule</span>
            </div>
            <div className="mock-score-bar">
              <span style={{ width: "82%" }} />
            </div>
            <ul className="mock-reasons">
              <li>
                <CheckCircle2 size={11} /> Now serving #A-102 at Counter 2
              </li>
              <li>
                <CheckCircle2 size={11} /> #A-103 checked in &amp; up next
              </li>
              <li>
                <CheckCircle2 size={11} /> #A-104 estimated in 6 minutes
              </li>
              <li>
                <CheckCircle2 size={11} /> Avg. service time: 4 min/visitor
              </li>
            </ul>
          </MockNode>

          <div className="mock-link" />

          <MockNode
            accent="#f87171"
            icon={<PauseCircle size={11} />}
            title="Counter 1 · Billing"
            inLabel="Status"
            outLabel="Paused"
            outColor="#f87171"
            excluded
          >
            <div className="mock-score-row">
              <span className="mock-label">Counter State</span>
              <span className="mock-excluded-badge">Paused</span>
            </div>
            <div className="mock-excluded-box">
              <Clock size={12} />
              <span>
                Counter 1 resumes at 10:45 AM. Pending tokens are automatically routed to Counter 3.
              </span>
            </div>
            <div className="mock-meta">
              <span>2 tokens reassigned</span>
              <span>Zero lost turns</span>
            </div>
          </MockNode>
        </div>

        <div className="mock-toast">
          <Sparkles size={12} /> Live queue preview · 2 active counters · Real-time token &amp; wait-time visibility
        </div>
      </div>
    </div>
  );
}

function MockNode({
  accent,
  icon,
  title,
  inLabel,
  outLabel,
  outColor = "#818cf8",
  excluded = false,
  children,
}: {
  accent: string;
  icon: ReactNode;
  title: string;
  inLabel?: string;
  outLabel: string;
  outColor?: string;
  excluded?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={`mock-node ${excluded ? "mock-node-excluded" : ""}`}
      style={{ ["--a" as string]: accent }}
    >
      <div className="mock-node-head">
        <span className="mock-ic">{icon}</span>
        <span className="mock-node-title">{title}</span>
        {excluded ? <Clock size={11} className="mock-x" /> : <Check size={11} className="mock-ok" />}
      </div>
      <div className="mock-ports">
        <span>
          {inLabel && (
            <>
              <i className="mock-handle mock-handle-in" style={{ background: "#818cf8" }} />
              {inLabel}
            </>
          )}
        </span>
        <span>
          {outLabel}
          <i className="mock-handle mock-handle-out" style={{ background: outColor }} />
        </span>
      </div>
      <div className="mock-body">{children}</div>
    </div>
  );
}
