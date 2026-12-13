import {
  Building2,
  PackageCheck,
  ShieldAlert,
  Check,
  X,
  Sparkles,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import type { ReactNode } from "react";

/**
 * Sample QueueFlow dashboard preview showing a business requirement,
 * a recommended match with clear reasons, and a company that was not matched.
 */
export default function ProductMock() {
  return (
    <div
      className="mock"
      role="img"
      aria-label="Sample QueueFlow match preview: Sharma Foods needs food-grade printed pouches; Narmada Flexipack is a good match across certification, region, order size, and price, while Coastal Pack Solutions is not matched because it lacks FSSAI certification, region coverage, and minimum order fit."
    >
      <div className="mock-bar" aria-hidden="true">
        <div className="mock-dots">
          <span />
          <span />
          <span />
        </div>
        <div className="mock-title">
          <span className="mock-logo">QF</span>
          Sharma Foods · Pouch Requirement
          <span className="mock-saved">
            <Check size={11} /> Sample Preview
          </span>
        </div>
        <div className="mock-run">
          <Sparkles size={10} /> Match Check
        </div>
      </div>

      <div className="mock-canvas" aria-hidden="true">
        <div className="mock-row">
          <MockNode
            accent="#6366f1"
            icon={<Building2 size={11} />}
            title="Sharma Foods"
            inLabel="Buyer"
            outLabel="What They Need"
            outColor="#818cf8"
          >
            <div className="mock-label">Business Requirement</div>
            <div className="mock-field">
              Food-grade printed pouches · 20,000 units/month · Madhya Pradesh · FSSAI required
            </div>
            <div className="mock-meta">
              <span>Budget: ₹2.50–₹4.00/unit</span>
              <span>Bhopal, MP</span>
            </div>
          </MockNode>

          <div className="mock-link" />

          <MockNode
            accent="#10b981"
            icon={<PackageCheck size={11} />}
            title="Narmada Flexipack"
            inLabel="Matched"
            outLabel="Best Match"
            outColor="#34d399"
          >
            <div className="mock-score-row">
              <span className="mock-label">Match Score</span>
              <span className="mock-score-badge">71% Match</span>
            </div>
            <div className="mock-score-bar">
              <span style={{ width: "71%" }} />
            </div>
            <ul className="mock-reasons">
              <li>
                <CheckCircle2 size={11} /> Has FSSAI (self-reported)
              </li>
              <li>
                <CheckCircle2 size={11} /> Delivers in Madhya Pradesh
              </li>
              <li>
                <CheckCircle2 size={11} /> Min. order (10,000) fits 20,000 need
              </li>
              <li>
                <CheckCircle2 size={11} /> Price (₹2.80–₹4.00) fits budget
              </li>
            </ul>
          </MockNode>

          <div className="mock-link" />

          <MockNode
            accent="#f87171"
            icon={<ShieldAlert size={11} />}
            title="Coastal Pack Solutions"
            inLabel="Checked"
            outLabel="Not Matched"
            outColor="#f87171"
            excluded
          >
            <div className="mock-score-row">
              <span className="mock-label">Status</span>
              <span className="mock-excluded-badge">Not Matched</span>
            </div>
            <div className="mock-excluded-box">
              <XCircle size={12} />
              <span>
                Missing FSSAI certification, does not serve MP, and 50,000 minimum order is too
                high.
              </span>
            </div>
            <div className="mock-meta">
              <span>3 requirements not met</span>
              <span>Left out of matches</span>
            </div>
          </MockNode>
        </div>

        <div className="mock-toast">
          <Sparkles size={12} /> Sample preview · 4/4 must-have rules passed · 1 company not matched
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
        {excluded ? <X size={11} className="mock-x" /> : <Check size={11} className="mock-ok" />}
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
