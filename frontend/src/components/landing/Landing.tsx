"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SignOutButton, UserButton, useAuth } from "@clerk/nextjs";
import {
  ArrowRight,
  Handshake,
  LogOut,
  Sparkles,
  Scale,
  FileSearch,
  ShieldCheck,
  SlidersHorizontal,
  MessageSquareText,
  ChevronDown,
  Building2,
  Factory,
  Users,
  MapPin,
  BadgeCheck,
  Package,
  IndianRupee,
  Clock,
  CheckCircle2,
  Send,
  BarChart3,
  Info,
  Play,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import ProductMock from "./ProductMock";
import DealFlowAssistant from "./DealFlowAssistant";
import { resolveLogoDestination } from "@/lib/navigation";
import "./landing.css";

const SIGN_IN_HREF = "/login";
const SIGN_UP_HREF = "/signup";
const DASHBOARD_HREF = "/dashboard";
const LISTINGS_HREF = "/listings";
const MATCHES_HREF = "/matches";
const CONNECTIONS_HREF = "/connections";
const DEMO_HREF = "#walkthrough";
const HAS_CLERK_KEY = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
const COPYRIGHT_YEAR = 2026;

type Visual =
  | "intake"
  | "profile"
  | "scoring"
  | "explanations"
  | "trust"
  | "connections"
  | "constraints"
  | "evaluation";

const FEATURES: { icon: LucideIcon; title: string; body: string; wide?: boolean; visual: Visual }[] = [
  {
    icon: Sparkles,
    title: "Describe your requirement in plain words",
    body: "Write what your business needs or offers in everyday language. QueueFlow organizes the details into editable drafts so you review every field before saving.",
    wide: true,
    visual: "intake",
  },
  {
    icon: Building2,
    title: "Your business profile & listings",
    body: "Use one account to buy products, sell services, or find partners. Keep active listings for what your business needs and what it offers.",
    visual: "profile",
  },
  {
    icon: Scale,
    title: "Clear match scoring",
    body: "Suitable businesses are scored consistently across category fit, pricing, order size, and mutual interest — no guesswork.",
    visual: "scoring",
  },
  {
    icon: FileSearch,
    title: "Why companies match — or do not match",
    body: "See exact reasons why a business fits your needs, and why others were left out along with what would need to change.",
    wide: true,
    visual: "explanations",
  },
  {
    icon: Info,
    title: "Honest business information",
    body: "Shows profile completeness, years in business, and active listings, while clearly marking listed certifications as self-reported.",
    wide: true,
    visual: "trust",
  },
  {
    icon: Send,
    title: "Connect with a business",
    body: "Edit your introduction message, send a connection request with the saved match reasons, and accept or decline requests in your inbox.",
    visual: "connections",
  },
  {
    icon: ShieldCheck,
    title: "Must-have requirement checks",
    body: "Certifications, delivery areas, minimum order size, capacity, and price ranges must fit before a company is shown as a match.",
    visual: "constraints",
  },
  {
    icon: BarChart3,
    title: "Sample match results check",
    body: "Check how accurately the matching system handles our sample dataset — clearly labeled as sample test data, not real-world accuracy.",
    wide: true,
    visual: "evaluation",
  },
];

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: MessageSquareText,
    title: "1. Share What You Need or Offer",
    body: "Set up your business profile, then type your requirement in plain words or fill in the structured form and confirm the details.",
  },
  {
    icon: SlidersHorizontal,
    title: "2. See Suitable Partners & Reasons",
    body: "QueueFlow checks your must-have requirements, ranks matching businesses, and explains why other companies were not matched.",
  },
  {
    icon: Handshake,
    title: "3. Send Connection Requests",
    body: "Write or edit an introduction note, send a connection request, and accept or decline incoming requests in your inbox.",
  },
];

const FAQ = [
  {
    q: "How does QueueFlow help my business?",
    a: "QueueFlow helps businesses find the right companies to work with. Tell us what your business needs or offers, and QueueFlow finds suitable partners and explains why they match.",
  },
  {
    q: "Why does QueueFlow show companies that did not match?",
    a: "Seeing why a business was left out — such as a missing FSSAI certificate or a minimum order that is too large — saves time and helps you trust your shortlist.",
  },
  {
    q: "Can I review what AI writes before anything is saved?",
    a: "Yes. When you describe a need or offer in plain words, QueueFlow creates editable draft cards. Nothing is saved until you check the fields and click Save.",
  },
  {
    q: "Are listed certifications independently verified?",
    a: "No. QueueFlow clearly marks company certifications as self-reported and unverified. We never show fake verification badges or invented reviews.",
  },
  {
    q: "What can I try in the Public Demo?",
    a: "The demo opens a ready-made sample workspace for Sharma Foods using sample business data. You can inspect matches, exclusions, and send or respond to requests without signing up.",
  },
];

const CAPABILITIES = [
  "Plain-English Intake",
  "Review Before Saving",
  "Must-Have Checks",
  "Clear Match Reasons",
  "Honest Business Info",
  "Connection Inbox",
];

interface MatchingCriterion {
  type: string;
  label: string;
  description: string;
  color: string;
  icon: LucideIcon;
  summary: string;
}

const MATCHING_CRITERIA: MatchingCriterion[] = [
  {
    type: "category",
    label: "Product & Service Fit",
    description: "Matches businesses offering what your listing asks for",
    color: "#6366f1",
    icon: Building2,
    summary: "Required + Scored",
  },
  {
    type: "region",
    label: "Delivery Areas",
    description: "Checks that the supplier delivers to your city or state",
    color: "#3b82f6",
    icon: MapPin,
    summary: "Must-Have",
  },
  {
    type: "compliance",
    label: "Listed Certifications",
    description: "Checks FSSAI, ISO, and BIS tags (marked as self-reported)",
    color: "#10b981",
    icon: BadgeCheck,
    summary: "Must-Have",
  },
  {
    type: "moq",
    label: "Minimum Order Size (MOQ)",
    description: "Makes sure a supplier's minimum order fits your volume",
    color: "#818cf8",
    icon: Package,
    summary: "Required + Scored",
  },
  {
    type: "pricing",
    label: "Budget & Price Overlap",
    description: "Compares buyer budget and supplier pricing in INR",
    color: "#34d399",
    icon: IndianRupee,
    summary: "Scored Fit",
  },
  {
    type: "leadtime",
    label: "Matching Units & Terms",
    description: "Flags missing or mismatched units instead of guessing",
    color: "#f59e0b",
    icon: Clock,
    summary: "Strict Check",
  },
  {
    type: "capacity",
    label: "Supply Capacity",
    description: "Checks that stated capacity meets what your business needs",
    color: "#ec4899",
    icon: Factory,
    summary: "Must-Have",
  },
  {
    type: "intent",
    label: "Two-Way Fit Bonus",
    description: "Highlights businesses that can both buy from and sell to you",
    color: "#a78bfa",
    icon: Users,
    summary: "Two-Way",
  },
  {
    type: "explainability",
    label: "Clear Match Notes",
    description: "Shows simple reasons for every match and non-match",
    color: "#38bdf8",
    icon: CheckCircle2,
    summary: "Every Match",
  },
];

export default function Landing() {
  if (!HAS_CLERK_KEY) {
    return <LandingContent isAuthLoaded isSignedIn={false} />;
  }
  return <ClerkAwareLanding />;
}

function ClerkAwareLanding() {
  const { isLoaded, userId } = useAuth();
  return <LandingContent isAuthLoaded={isLoaded} isSignedIn={Boolean(userId)} />;
}

function LandingContent({
  isAuthLoaded,
  isSignedIn,
}: {
  isAuthLoaded: boolean;
  isSignedIn: boolean;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const logoContent = (
    <>
      <span className="lp-logo-mark">
        <Handshake size={13} />
      </span>
      QueueFlow
    </>
  );

  const targetLogoHref = resolveLogoDestination({
    isLoaded: isAuthLoaded,
    isSignedIn,
  });

  const logoElement = !targetLogoHref ? (
    <span className="lp-logo" aria-label="QueueFlow" aria-busy="true">
      {logoContent}
    </span>
  ) : (
    <Link
      href={targetLogoHref}
      className="lp-logo"
      aria-label={targetLogoHref === DASHBOARD_HREF ? "QueueFlow dashboard" : "QueueFlow home"}
    >
      {logoContent}
    </Link>
  );

  return (
    <div className="lp">
      <header className="lp-nav">
        <div className="lp-container lp-nav-inner">
          {logoElement}
          <nav className="lp-nav-links" aria-label="Primary">
            <a href="#features">Features</a>
            <a href="#walkthrough">Example</a>
            <a href="#how">How It Works</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="lp-nav-cta">
            {!isAuthLoaded ? (
              <div className="lp-nav-skeleton" aria-hidden="true" />
            ) : isSignedIn ? (
              <>
                <Link href={MATCHES_HREF} className="lp-link">
                  Matches
                </Link>
                <Link href={DASHBOARD_HREF} className="lp-btn lp-btn-primary lp-btn-sm">
                  Dashboard
                </Link>
                {HAS_CLERK_KEY && <UserButton />}
                {HAS_CLERK_KEY && (
                  <SignOutButton redirectUrl="/">
                    <button type="button" className="lp-link">
                      <LogOut size={13} /> Sign out
                    </button>
                  </SignOutButton>
                )}
              </>
            ) : (
              <>
                <Link href={DEMO_HREF} className="lp-link">
                  Explore Demo
                </Link>
                <Link href={SIGN_IN_HREF} className="lp-link">
                  Sign In
                </Link>
                <Link href={SIGN_UP_HREF} className="lp-btn lp-btn-primary lp-btn-sm">
                  Sign Up
                </Link>
              </>
            )}
            <button
              type="button"
              className="lp-nav-toggle"
              aria-expanded={mobileMenuOpen}
              aria-controls="lp-mobile-nav"
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
            >
              {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
            </button>
          </div>
        </div>
        {mobileMenuOpen && (
          <div id="lp-mobile-nav" className="lp-mobile-menu">
            <nav className="lp-mobile-links" aria-label="Mobile primary">
              <a href="#features" onClick={() => setMobileMenuOpen(false)}>
                Features
              </a>
              <a href="#walkthrough" onClick={() => setMobileMenuOpen(false)}>
                Example
              </a>
              <a href="#how" onClick={() => setMobileMenuOpen(false)}>
                How It Works
              </a>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)}>
                FAQ
              </a>
              {isAuthLoaded && isSignedIn && (
                <>
                  <Link href={DASHBOARD_HREF} onClick={() => setMobileMenuOpen(false)}>
                    Dashboard
                  </Link>
                  <Link href={LISTINGS_HREF} onClick={() => setMobileMenuOpen(false)}>
                    Needs &amp; Offers
                  </Link>
                  <Link href={MATCHES_HREF} onClick={() => setMobileMenuOpen(false)}>
                    Matches
                  </Link>
                  <Link href={CONNECTIONS_HREF} onClick={() => setMobileMenuOpen(false)}>
                    Connections
                  </Link>
                </>
              )}
            </nav>
            <div className="lp-mobile-actions">
              {!isAuthLoaded ? (
                <div className="lp-nav-skeleton" style={{ width: "100%" }} aria-hidden="true" />
              ) : isSignedIn ? (
                <>
                  <Link
                    href={DASHBOARD_HREF}
                    onClick={() => setMobileMenuOpen(false)}
                    className="lp-btn lp-btn-primary lp-btn-sm"
                  >
                    Dashboard
                  </Link>
                  {HAS_CLERK_KEY ? (
                    <SignOutButton redirectUrl="/">
                      <button
                        type="button"
                        onClick={() => setMobileMenuOpen(false)}
                        className="lp-btn lp-btn-ghost lp-btn-sm"
                      >
                        <LogOut size={13} /> Sign out
                      </button>
                    </SignOutButton>
                  ) : (
                    <Link
                      href={DEMO_HREF}
                      onClick={() => setMobileMenuOpen(false)}
                      className="lp-btn lp-btn-ghost lp-btn-sm"
                    >
                      Explore Demo
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link
                    href={DEMO_HREF}
                    onClick={() => setMobileMenuOpen(false)}
                    className="lp-btn lp-btn-ghost lp-btn-sm"
                  >
                    Explore Demo
                  </Link>
                  <Link
                    href={SIGN_IN_HREF}
                    onClick={() => setMobileMenuOpen(false)}
                    className="lp-btn lp-btn-primary lp-btn-sm"
                  >
                    Sign In
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="top">
        {/* Hero */}
        <section className="lp-hero">
          <div className="lp-hero-glow" aria-hidden="true" />
          <div className="lp-container lp-hero-copy">
            <Link href={DEMO_HREF} className="lp-pill">
              <span className="lp-pill-tag">LIVE DEMO</span>
              Try QueueFlow with sample business data — no sign-up needed
              <ArrowRight size={13} />
            </Link>
            <h1>
              Find the <span className="lp-gradient-text">Right Business Partners.</span> Not Just
              More Businesses.
            </h1>
            <p className="lp-lede">
              QueueFlow helps businesses find the right companies to work with. Tell us what your
              business needs or offers, and QueueFlow finds suitable partners and explains why they
              match.
            </p>
            <div className="lp-hero-ctas">
              <Link href={DEMO_HREF} className="lp-btn lp-btn-primary">
                <Play size={15} fill="currentColor" /> Explore Demo
              </Link>
              {isAuthLoaded && (
                <Link
                  href={isSignedIn ? DASHBOARD_HREF : SIGN_UP_HREF}
                  className="lp-btn lp-btn-ghost"
                >
                  {isSignedIn ? "Go to Dashboard" : "Find Business Partners"}{" "}
                  <ArrowRight size={15} />
                </Link>
              )}
              <a href="#walkthrough" className="lp-btn lp-btn-ghost">
                See Example
              </a>
            </div>
            <p className="lp-fineprint">
              <ShieldCheck size={13} /> Clear match reasons · You review every detail before saving
              · No fake verification claims
            </p>
          </div>
          <div id="preview" className="lp-container lp-hero-visual">
            <ProductMock />
          </div>
        </section>

        {/* Capabilities strip */}
        <section className="lp-container lp-powered" aria-label="Core capabilities">
          <span>What QueueFlow Gives You</span>
          <ul>
            {CAPABILITIES.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>

        {/* Features */}
        <section id="features" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">Features</span>
              <h2>From describing a need to connecting with the right business</h2>
              <p>
                Previews below show sample business data. Open the demo or create an account to try
                it with live matching.
              </p>
            </div>
            <div className="lp-bento">
              {FEATURES.map((f) => (
                <article key={f.title} className={`lp-card ${f.wide ? "lp-card-wide" : ""}`}>
                  <FeatureVisual kind={f.visual} />
                  <div className="lp-card-icon">
                    <f.icon size={16} />
                  </div>
                  <h3>{f.title}</h3>
                  <p>{f.body}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Sample Walkthrough */}
        <section id="walkthrough" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">Real Example</span>
              <h2>See how Sharma Foods finds a packaging partner</h2>
              <p>
                Follow a real example from our sample dataset — and test it yourself in the
                interactive demo.
              </p>
            </div>
            <div className="lp-templates">
              <ScenarioCard
                icon={Building2}
                name="1. What Sharma Foods Needs"
                badge="Buyer Need"
                body="Needs 20,000 food-grade printed pouches per month in Madhya Pradesh, ₹2.50–₹4.00/unit, with FSSAI certification."
                chain={[
                  ["20k units/mo", "#6366f1"],
                  ["FSSAI + MP", "#3b82f6"],
                  ["₹2.50–₹4.00", "#10b981"],
                ]}
              />
              <ScenarioCard
                icon={CheckCircle2}
                name="2. Match: Narmada Flexipack"
                badge="Matched · 71%"
                body="Meets all requirements: lists FSSAI, serves Madhya Pradesh, 10,000 minimum order fits the 20,000 need, and pricing overlaps."
                chain={[
                  ["All Rules Pass", "#10b981"],
                  ["Edit Intro Note", "#3b82f6"],
                  ["Send Request", "#a78bfa"],
                ]}
              />
              <ScenarioCard
                icon={ShieldCheck}
                name="3. Not Matched: Coastal Pack"
                badge="Not Matched"
                body="Left out of matches with clear reasons: missing FSSAI certification, serves South India only, and 50,000 minimum order is too high."
                chain={[
                  ["No FSSAI", "#f87171"],
                  ["Wrong Region", "#fbbf24"],
                  ["MOQ > 20k", "#f87171"],
                ]}
              />
            </div>

            <div
              className="lp-card"
              style={{
                marginTop: 18,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 16,
              }}
            >
              <div style={{ flex: "1 1 300px", maxWidth: 680, minWidth: 0 }}>
                <h3 style={{ marginTop: 0 }}>Try Connecting in the Interactive Demo</h3>
                <p>
                  Inspect matches, see why non-matching businesses were left out, send an edited
                  connection request, or respond to an incoming request. Note: sample results use
                  fictional demo companies, not real-world market data.
                </p>
              </div>
              <Link href={DEMO_HREF} className="lp-btn lp-btn-primary lp-walkthrough-cta">
                Explore Demo <ArrowRight size={15} />
              </Link>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">How It Works</span>
              <h2>Describe. Match. Connect.</h2>
            </div>
            <ol className="lp-steps">
              {STEPS.map((s, i) => (
                <li key={s.title} className="lp-step">
                  <div className="lp-step-num">{i + 1}</div>
                  <div className="lp-step-icon">
                    <s.icon size={18} />
                  </div>
                  <h3>{s.title}</h3>
                  <p>{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Matching criteria */}
        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">What QueueFlow Checks</span>
              <h2>{MATCHING_CRITERIA.length} checks behind every match</h2>
            </div>
            <div className="lp-nodes">
              {MATCHING_CRITERIA.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.type} className="lp-node">
                    <span
                      className="lp-node-icon"
                      style={{
                        color: item.color,
                        background: `${item.color}1a`,
                        borderColor: `${item.color}40`,
                      }}
                    >
                      <Icon size={16} />
                    </span>
                    <div className="lp-node-body">
                      <div className="lp-node-head">
                        <strong>{item.label}</strong>
                        <span className="lp-node-io">{item.summary}</span>
                      </div>
                      <small>{item.description}</small>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="lp-section">
          <div className="lp-container lp-faq-wrap">
            <div className="lp-section-head lp-section-head-left">
              <span className="lp-eyebrow">FAQ</span>
              <h2>Common questions</h2>
            </div>
            <div className="lp-faq">
              {FAQ.map((f) => (
                <details key={f.q}>
                  <summary>
                    {f.q}
                    <ChevronDown size={16} />
                  </summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="lp-container lp-final">
          <div className="lp-final-card">
            <h2>Ready to find the right business partners?</h2>
            <p>
              Try the interactive demo right away, or create your account to add what your business
              needs and offers.
            </p>
            <div className="lp-hero-ctas" style={{ marginTop: 0 }}>
              <Link href={DEMO_HREF} className="lp-btn lp-btn-primary">
                Explore Demo <ArrowRight size={16} />
              </Link>
              {isAuthLoaded && (
                <Link
                  href={isSignedIn ? DASHBOARD_HREF : SIGN_UP_HREF}
                  className="lp-btn lp-btn-ghost"
                >
                  {isSignedIn ? "Go to Dashboard" : "Create Your Account"}
                </Link>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <div className="lp-footer-brand">
            {logoElement}
            <p>
              QueueFlow helps businesses find the right companies to work with. Share what you need
              or offer, review transparent match reasons, and connect.
            </p>
          </div>
          <div className="lp-footer-col">
            <h4>Product</h4>
            <ul>
              <li>
                <a href="#how">How It Works</a>
              </li>
              <li>
                <a href="#features">Features</a>
              </li>
              <li>
                <Link href={DEMO_HREF}>Explore Demo</Link>
              </li>
            </ul>
          </div>
          <div className="lp-footer-col">
            <h4>Platform</h4>
            <ul>
              {!isAuthLoaded ? (
                <li>
                  <Link href={DEMO_HREF}>Explore Demo</Link>
                </li>
              ) : isSignedIn ? (
                <>
                  <li>
                    <Link href={DASHBOARD_HREF}>Dashboard</Link>
                  </li>
                  <li>
                    <Link href={MATCHES_HREF}>Matches</Link>
                  </li>
                  <li>
                    <Link href={CONNECTIONS_HREF}>Connections</Link>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <Link href={SIGN_IN_HREF}>Sign In</Link>
                  </li>
                  <li>
                    <Link href={SIGN_UP_HREF}>Sign Up</Link>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>
        <div className="lp-container lp-footer-bottom">
          <span>© {COPYRIGHT_YEAR} QueueFlow. All rights reserved.</span>
          <span>Sample companies and benchmark metrics use synthetic demo data.</span>
        </div>
      </footer>
      <DealFlowAssistant />
    </div>
  );
}

function ScenarioCard({
  icon: Icon,
  name,
  badge,
  body,
  chain,
}: {
  icon: LucideIcon;
  name: string;
  badge: string;
  body: string;
  chain: [string, string][];
}) {
  return (
    <article className="lp-card lp-template">
      <div className="lp-template-top">
        <div className="lp-card-icon">
          <Icon size={16} />
        </div>
        <span className="lp-badge">{badge}</span>
      </div>
      <h3>{name}</h3>
      <p>{body}</p>
      <div className="lp-chain">
        {chain.map(([label, color], i) => (
          <span key={label} style={{ display: "contents" }}>
            <span className="lp-chain-node" style={{ ["--c" as string]: color }}>
              {label}
            </span>
            {i < chain.length - 1 && <span className="lp-chain-wire" />}
          </span>
        ))}
      </div>
    </article>
  );
}

function FeatureVisual({ kind }: { kind: Visual }) {
  if (kind === "intake") {
    return (
      <div className="fv fv-ai" aria-hidden="true">
        <div className="fv-prompt">
          “Need 20k FSSAI pouches/mo in MP; also offer snack co-packing (500 kg min)”
          <span className="fv-caret" />
        </div>
        <div className="fv-chips">
          <span style={{ ["--c" as string]: "#6366f1" }}>Need: Pouches</span>
          <span style={{ ["--c" as string]: "#10b981" }}>Offer: Co-Packing</span>
          <span style={{ ["--c" as string]: "#fbbf24" }}>Review &amp; Edit First</span>
        </div>
      </div>
    );
  }
  if (kind === "profile") {
    return (
      <div className="fv fv-rerun" aria-hidden="true">
        <div className="fv-rr-row fv-rr-reused">
          <span className="fv-dot fv-success" />
          Roles: Buyer · Seller · Collaborator
        </div>
        <div className="fv-rr-row fv-rr-active">
          <span className="fv-dot fv-success" />
          What You Need &amp; Offer
          <span className="fv-rr-btn">Active</span>
        </div>
      </div>
    );
  }
  if (kind === "scoring") {
    return (
      <div className="fv fv-parallel" aria-hidden="true">
        {[80, 73, 84].map((w, i) => (
          <div key={i} className="fv-bar">
            <span style={{ width: `${w}%`, animationDelay: `${i * 0.35}s` }} />
          </div>
        ))}
      </div>
    );
  }
  if (kind === "explanations") {
    const rows: [string, string, string, string][] = [
      ["Narmada Flexipack", "success", "FSSAI · MP · Min 10k · ₹2.8–₹4", "71%"],
      ["Coastal Pack", "partial", "No FSSAI · Wrong Area · Min 50k", "Not Matched"],
    ];
    return (
      <div className="fv fv-history" aria-hidden="true">
        {rows.map(([name, status, meta, score]) => (
          <div key={name} className="fv-run">
            <span className={`fv-dot fv-${status}`} />
            <strong>{name}</strong>
            <span className={`fv-badge fv-${status}`}>
              {status === "success" ? "Matched" : "Filtered"}
            </span>
            <span className="fv-run-meta">{meta}</span>
            <span className="fv-run-time">{score}</span>
          </div>
        ))}
      </div>
    );
  }
  if (kind === "trust") {
    return (
      <div className="fv fv-rerun" aria-hidden="true">
        <div className="fv-rr-row fv-rr-reused">
          <span className="fv-dot fv-success" />
          Profile Completeness: 100% · 9 yrs active
        </div>
        <div className="fv-rr-row fv-rr-active">
          <span className="fv-dot fv-partial" />
          FSSAI listed
          <span className="fv-rr-tag">Self-reported · Unverified</span>
        </div>
      </div>
    );
  }
  if (kind === "connections") {
    return (
      <div className="fv fv-rerun" aria-hidden="true">
        <div className="fv-rr-row fv-rr-reused">
          <span className="fv-dot fv-success" />
          Match reasons saved with intro
          <span className="fv-rr-tag">Pending</span>
        </div>
        <div className="fv-rr-row fv-rr-active">
          <span className="fv-dot fv-success" />
          Connection Inbox
          <span className="fv-rr-btn">Accept / Decline</span>
        </div>
      </div>
    );
  }
  if (kind === "constraints") {
    return (
      <div className="fv fv-wires" aria-hidden="true">
        {[
          ["Certifications & Delivery Area", "#34d399"],
          ["Minimum Order & Units", "#818cf8"],
        ].map(([label, color]) => (
          <div key={label} className="fv-wire-row">
            <span className="fv-port" style={{ background: color }} />
            <span className="fv-line" style={{ background: color }} />
            <span className="fv-port" style={{ background: color }} />
            <span className="fv-wire-label">{label}</span>
          </div>
        ))}
        <div className="fv-refuse">Missing details are never guessed.</div>
      </div>
    );
  }
  return (
    <div className="fv fv-history" aria-hidden="true">
      <div className="fv-run">
        <span className="fv-dot fv-success" />
        <strong>Top-5 Sample Accuracy</strong>
        <span className="fv-run-meta">4 sample queries · Top-1 match</span>
        <span className="fv-run-time">100%</span>
      </div>
      <div className="fv-run">
        <span className="fv-dot fv-success" />
        <strong>Requirement Check Accuracy</strong>
        <span className="fv-run-meta">12 sample cases · 8/8 filtered</span>
        <span className="fv-run-time">100%</span>
      </div>
    </div>
  );
}
