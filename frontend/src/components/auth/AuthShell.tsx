import Link from "next/link";
import { Check } from "lucide-react";
import type { ReactNode } from "react";
import ProductMock from "@/components/landing/ProductMock";
import BrandLogo from "@/components/layout/BrandLogo";
import "@/components/landing/landing.css";

const COPYRIGHT_YEAR = 2026;

const BENEFITS = [
  "Describe what your business needs or offers in plain English",
  "See clear reasons why each business matches — or does not match",
  "Connect with partners when must-have requirements align",
];

interface AuthShellProps {
  title: string;
  subtitle: string;
  switchText: string;
  switchHref: string;
  switchLabel: string;
  children: ReactNode;
}

/** Shared chrome for sign-in / sign-up: form on the left, QueueFlow dashboard preview on the right. */
export default function AuthShell({
  title,
  subtitle,
  switchText,
  switchHref,
  switchLabel,
  children,
}: AuthShellProps) {
  return (
    <div className="lp auth-split">
      <section className="auth-form-side">
        <header className="auth-top">
          <BrandLogo className="lp-logo" markClassName="lp-logo-mark" />
          <span className="auth-switch">
            {switchText} <Link href={switchHref}>{switchLabel}</Link>
          </span>
        </header>
        <div className="auth-form-wrap">
          <h1 className="auth-title">{title}</h1>
          <p className="auth-sub">{subtitle}</p>
          <div className="auth-clerk">{children}</div>
        </div>
        <footer className="auth-legal">
          © {COPYRIGHT_YEAR} QueueFlow · Smart Digital Queue &amp; Appointment Management
        </footer>
      </section>
      <aside className="auth-visual-side" aria-hidden="true">
        <div className="lp-hero-glow" />
        <div className="auth-visual-inner">
          <p className="lp-eyebrow" style={{ marginBottom: 10 }}>
            B2B Business Matching
          </p>
          <h2 className="auth-visual-title">
            Find the right business partners, not just more businesses.
          </h2>
          <ul className="auth-benefits">
            {BENEFITS.map((benefit) => (
              <li key={benefit}>
                <Check size={14} /> {benefit}
              </li>
            ))}
          </ul>
          <div className="auth-mock">
            <ProductMock />
          </div>
        </div>
      </aside>
    </div>
  );
}

/** Clerk theming via its supported appearance API (no structural CSS that breaks on Clerk updates). */
export const clerkAppearance = {
  variables: {
    colorBackground: "#0e0e12",
    colorInputBackground: "#15151b",
    colorInputText: "#f5f5f7",
    colorPrimary: "#ffffff",
    colorTextOnPrimaryBackground: "#050505",
    colorText: "#f5f5f7",
    colorTextSecondary: "rgba(245,245,247,0.62)",
    colorNeutral: "#f5f5f7",
    borderRadius: "10px",
    fontSize: "14px",
  },
  elements: {
    rootBox: { width: "100%" },
    cardBox: {
      width: "100%",
      maxWidth: "100%",
      boxShadow: "none",
      border: "none",
      background: "transparent",
    },
    card: { background: "transparent", boxShadow: "none", border: "none", padding: 0 },
    header: { display: "none" },
    footer: { background: "transparent", marginTop: 8 },
    formButtonPrimary: { height: 42, fontSize: 14, fontWeight: 600, boxShadow: "none" },
    socialButtonsBlockButton: {
      height: 42,
      border: "1px solid rgba(255,255,255,0.14)",
      background: "rgba(255,255,255,0.02)",
    },
    formFieldInput: { height: 42, border: "1px solid rgba(255,255,255,0.12)" },
  },
};
