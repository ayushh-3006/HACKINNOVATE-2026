"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SignOutButton, UserButton, useAuth } from "@clerk/nextjs";
import {
  ArrowRight,
  LogOut,
  Ticket,
  Timer,
  MonitorCheck,
  ShieldCheck,
  SlidersHorizontal,
  BellRing,
  ChevronDown,
  Building2,
  Users,
  Clock,
  CheckCircle2,
  BarChart3,
  Layers,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import ProductMock from "./ProductMock";
import QueueFlowAssistant from "./DealFlowAssistant";
import { isValidClerkPublishableKey } from "@/lib/clerk-config";
import { resolveLogoDestination } from "@/lib/navigation";
import "./landing.css";

const SIGN_IN_HREF = "/sign-in";
const SIGN_UP_HREF = "/sign-up";
const DASHBOARD_HREF = "/dashboard";
const BOOK_HREF = "/book";
const QUEUE_HREF = "/queue";
const TRACK_SAMPLE_HREF = "/track";
const EXPLORE_HREF = "#features";
const WALKTHROUGH_HREF = "#walkthrough";
const HAS_CLERK_KEY = isValidClerkPublishableKey(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);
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
    icon: Ticket,
    title: "Digital Token Generation",
    body: "Get a digital token from your phone without standing in a physical line at a clinic, salon, or service desk.",
    wide: true,
    visual: "intake",
  },
  {
    icon: Users,
    title: "Live Queue Tracking",
    body: "Know how many people are ahead of you and which token is currently being served at your counter.",
    visual: "profile",
  },
  {
    icon: Timer,
    title: "Estimated Waiting Time",
    body: "Check your expected waiting time based on active queue depth and counter speed so you can plan when to arrive.",
    visual: "scoring",
  },
  {
    icon: MonitorCheck,
    title: "Staff Dashboard",
    body: "Staff can view waiting customers, call the next token, and mark each turn as completed or skipped cleanly.",
    wide: true,
    visual: "explanations",
  },
  {
    icon: SlidersHorizontal,
    title: "Counter Management",
    body: "Create services, open or pause individual counters, and assign the right staff operators to each desk.",
    wide: true,
    visual: "trust",
  },
  {
    icon: BarChart3,
    title: "Business Dashboard",
    body: "Monitor today's total tokens, waiting counts, completed visits, and skipped turns across all counters.",
    visual: "connections",
  },
  {
    icon: Building2,
    title: "Multi-Industry Support",
    body: "Built for clinics, hospitals, salons, parlours, banks, government service centers, and other service businesses.",
    visual: "constraints",
  },
  {
    icon: ShieldCheck,
    title: "Private Business Workspaces",
    body: "Each registered business manages its own services, counters, staff team, and customer queues separately.",
    wide: true,
    visual: "evaluation",
  },
];

const CUSTOMER_STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Building2,
    title: "Choose a Business",
    body: "Select the clinic, hospital, salon, or service center you want to visit.",
  },
  {
    icon: Layers,
    title: "Select a Service",
    body: "Choose the service you need.",
  },
  {
    icon: Ticket,
    title: "Get Your Digital Token",
    body: "Receive your token without standing in a physical queue.",
  },
  {
    icon: Clock,
    title: "Track Your Turn",
    body: "Check your queue position and estimated waiting time.",
  },
  {
    icon: CheckCircle2,
    title: "Visit When Your Turn Comes",
    body: "Reach the counter when your token is called.",
  },
];

const STAFF_STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: MonitorCheck,
    title: "Staff Opens the Dashboard",
    body: "Sign in to open your business workspace and view today's live activity.",
  },
  {
    icon: Users,
    title: "Staff Views Waiting Customers",
    body: "See waiting tokens in order for each assigned service counter.",
  },
  {
    icon: BellRing,
    title: "Staff Calls the Next Token",
    body: "Call the next customer cleanly with one click.",
  },
  {
    icon: CheckCircle2,
    title: "Complete or Skip the Token",
    body: "Mark a visit completed after serving, or skip when someone is unavailable.",
  },
  {
    icon: BarChart3,
    title: "Admin Monitors Operations",
    body: "Track active counters, manage services and staff, and watch daily queue flow.",
  },
];

const FAQ = [
  {
    q: "How does QueueFlow help customers avoid waiting in line?",
    a: "Instead of standing in a crowded waiting area, customers choose a business, get a digital token online, and watch their live queue position and estimated wait time from their phone.",
  },
  {
    q: "Which types of businesses can use QueueFlow?",
    a: "QueueFlow works for clinics, hospitals, salons, parlours, banks, government service centers, and any other business that serves customers through counters.",
  },
  {
    q: "How does a business get started on QueueFlow?",
    a: "A business owner signs up, registers their organization, and immediately unlocks their dashboard to add services, create counters, and invite staff members.",
  },
  {
    q: "What can staff members do on the dashboard?",
    a: "Staff can see waiting customers at their assigned counters, call the next token in order, and mark each active token as completed or skipped.",
  },
  {
    q: "Does each business keep its own separate data?",
    a: "Yes. Every registered organization has its own isolated services, counters, staff accounts, and customer queues.",
  },
];

const CAPABILITIES = [
  "Clinics & Hospitals",
  "Salons & Parlours",
  "Banks & Finance",
  "Government Desks",
  "Live Token Tracking",
  "Counter Management",
];

interface QueueModule {
  type: string;
  label: string;
  description: string;
  color: string;
  icon: LucideIcon;
  summary: string;
}

const QUEUE_MODULES: QueueModule[] = [
  {
    type: "organizations",
    label: "Business Registration",
    description: "Register your clinic, salon, bank, or service center in minutes",
    color: "#6366f1",
    icon: Building2,
    summary: "Self-Serve",
  },
  {
    type: "tokens",
    label: "Digital Token Generation",
    description: "Create unique daily counter tokens without standing in line",
    color: "#3b82f6",
    icon: Ticket,
    summary: "Instant",
  },
  {
    type: "position",
    label: "Live Queue Tracking",
    description: "See the active token and how many customers are ahead of you",
    color: "#10b981",
    icon: Users,
    summary: "Live",
  },
  {
    type: "waittime",
    label: "Estimated Waiting Time",
    description: "Calculates wait time from queue depth and counter service speed",
    color: "#818cf8",
    icon: Timer,
    summary: "Clear ETA",
  },
  {
    type: "counters",
    label: "Counter Management",
    description: "Organize services, create counters, and pause or resume desks",
    color: "#34d399",
    icon: SlidersHorizontal,
    summary: "Organized",
  },
  {
    type: "staff",
    label: "Staff Dashboard",
    description: "Call the next token and mark visits as completed or skipped",
    color: "#f59e0b",
    icon: MonitorCheck,
    summary: "Counter Ops",
  },
  {
    type: "team",
    label: "Staff Assignment",
    description: "Add teammates and assign operators to specific counters",
    color: "#ec4899",
    icon: ShieldCheck,
    summary: "Role Safe",
  },
  {
    type: "board",
    label: "Public Queue Board",
    description: "Share a live now-serving display for any selected business",
    color: "#a78bfa",
    icon: Clock,
    summary: "Display",
  },
  {
    type: "analytics",
    label: "Business Dashboard",
    description: "Monitor waiting, serving, completed, and skipped tokens daily",
    color: "#38bdf8",
    icon: BarChart3,
    summary: "Overview",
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
        <Ticket size={13} />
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
            <Link href={BOOK_HREF}>Book &amp; Token</Link>
            <Link href={QUEUE_HREF}>Live Queue</Link>
            <a href="#how">How It Works</a>
            <a href="#faq">FAQ</a>
          </nav>
          <div className="lp-nav-cta">
            {!isAuthLoaded ? (
              <div className="lp-nav-skeleton" aria-hidden="true" />
            ) : isSignedIn ? (
              <>
                <Link href={QUEUE_HREF} className="lp-link">
                  Live Queue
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
                <Link href={TRACK_SAMPLE_HREF} className="lp-link">
                  Track Token
                </Link>
                <Link href={SIGN_IN_HREF} className="lp-link">
                  Staff Login
                </Link>
                <Link href={SIGN_UP_HREF} className="lp-btn lp-btn-primary lp-btn-sm">
                  Get Started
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
              <Link href={BOOK_HREF} onClick={() => setMobileMenuOpen(false)}>
                Book &amp; Token
              </Link>
              <Link href={QUEUE_HREF} onClick={() => setMobileMenuOpen(false)}>
                Live Queue
              </Link>
              <Link href={TRACK_SAMPLE_HREF} onClick={() => setMobileMenuOpen(false)}>
                Track Token
              </Link>
              <a href="#how" onClick={() => setMobileMenuOpen(false)}>
                How It Works
              </a>
              <a href="#faq" onClick={() => setMobileMenuOpen(false)}>
                FAQ
              </a>
              {isAuthLoaded && isSignedIn && (
                <Link href={DASHBOARD_HREF} onClick={() => setMobileMenuOpen(false)}>
                  Staff Dashboard
                </Link>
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
                    <a
                      href={EXPLORE_HREF}
                      onClick={() => setMobileMenuOpen(false)}
                      className="lp-btn lp-btn-ghost lp-btn-sm"
                    >
                      Explore Platform
                    </a>
                  )}
                </>
              ) : (
                <>
                  <a
                    href={EXPLORE_HREF}
                    onClick={() => setMobileMenuOpen(false)}
                    className="lp-btn lp-btn-ghost lp-btn-sm"
                  >
                    Explore Platform
                  </a>
                  <Link
                    href={SIGN_UP_HREF}
                    onClick={() => setMobileMenuOpen(false)}
                    className="lp-btn lp-btn-primary lp-btn-sm"
                  >
                    Get Started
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
            <a href={WALKTHROUGH_HREF} className="lp-pill">
              <span className="lp-pill-tag">QUEUEFLOW</span>
              Digital Queue Platform for Clinics, Salons, Banks &amp; Service Centers
              <ArrowRight size={13} />
            </a>
            <h1>
              Skip the Waiting Line.{" "}
              <span className="lp-gradient-text">Know Exactly When It&apos;s Your Turn.</span>
            </h1>
            <p className="lp-lede">
              Customers pick a business, get a digital token from their phone, and track their live
              wait time—whether visiting a hospital, clinic, salon, parlour, bank, or government
              service center.
            </p>
            <div className="lp-hero-ctas">
              <Link href={BOOK_HREF} className="lp-btn lp-btn-primary">
                Get a Digital Token <ArrowRight size={15} />
              </Link>
              {isAuthLoaded && (
                <Link
                  href={isSignedIn ? DASHBOARD_HREF : SIGN_UP_HREF}
                  className="lp-btn lp-btn-ghost"
                >
                  {isSignedIn ? "Open Business Dashboard" : "Register Your Business"}
                </Link>
              )}
            </div>
            <p className="lp-fineprint">
              <ShieldCheck size={13} /> Digital tokens &amp; live wait times · Works for any
              service counter · Separate dashboard for every business
            </p>
          </div>
          <div id="preview" className="lp-container lp-hero-visual">
            <ProductMock />
          </div>
        </section>

        {/* Industries strip */}
        <section className="lp-container lp-powered" aria-label="Supported industries">
          <span>Built for Service Businesses</span>
          <ul>
            {CAPABILITIES.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </section>

        {/* Audience clarity: For Customers & For Businesses */}
        <section className="lp-section" style={{ paddingTop: 56 }}>
          <div className="lp-container">
            <div className="grid gap-4 md:grid-cols-2">
              <article className="lp-card flex flex-col justify-between gap-4">
                <div>
                  <span className="lp-badge">For Customers</span>
                  <h3>No more standing in crowded queues</h3>
                  <p>
                    Skip the physical queue. Get your digital token and track your turn from your
                    phone.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link href={BOOK_HREF} className="lp-btn lp-btn-primary lp-btn-sm">
                    Get Your Token <ArrowRight size={14} />
                  </Link>
                  <Link href={QUEUE_HREF} className="lp-btn lp-btn-ghost lp-btn-sm">
                    View Live Queue
                  </Link>
                </div>
              </article>

              <article className="lp-card flex flex-col justify-between gap-4">
                <div>
                  <span className="lp-badge">For Businesses</span>
                  <h3>Keep counters organized and calm</h3>
                  <p>
                    Manage customer queues, organize service counters and help customers spend less
                    time waiting.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={isSignedIn ? DASHBOARD_HREF : "/register-organization"}
                    className="lp-btn lp-btn-primary lp-btn-sm"
                  >
                    {isSignedIn ? "Open Dashboard" : "Register Your Organization"}{" "}
                    <ArrowRight size={14} />
                  </Link>
                  <Link href={SIGN_IN_HREF} className="lp-btn lp-btn-ghost lp-btn-sm">
                    Staff Sign In
                  </Link>
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">Features</span>
              <h2>Simple tools for customers, counter staff, and business owners</h2>
              <p>
                Everything you need to issue digital tokens, share live wait times, and manage
                service counters across clinics, salons, banks, and offices.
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

        {/* Example Walkthrough */}
        <section id="walkthrough" className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">Real Example · CityCare Clinic</span>
              <h2>See how a clinic visit flows with QueueFlow</h2>
              <p>
                Whether you run a clinic, hospital, salon, or bank counter, every visit follows
                the same clear path.
              </p>
            </div>
            <div className="lp-templates">
              <ScenarioCard
                icon={Ticket}
                name="1. Get Your Digital Token"
                badge="Patient"
                body="A visitor chooses CityCare Clinic, selects General Consultation, and gets token #C1-004 from their phone."
                chain={[
                  ["CityCare Clinic", "#6366f1"],
                  ["Token #C1-004", "#3b82f6"],
                  ["Est. 8 min", "#10b981"],
                ]}
              />
              <ScenarioCard
                icon={Clock}
                name="2. Track Your Turn"
                badge="Live Status"
                body="They see Counter 1 is currently serving #C1-002, with 1 person ahead and an updated waiting time."
                chain={[
                  ["Serving #C1-002", "#10b981"],
                  ["Position #2", "#3b82f6"],
                  ["Counter 1", "#a78bfa"],
                ]}
              />
              <ScenarioCard
                icon={MonitorCheck}
                name="3. Staff Calls Next Token"
                badge="Counter Staff"
                body="Reception clicks Call Next on Counter 1, #C1-004 is called to the desk, and staff marks the visit complete."
                chain={[
                  ["Call Next", "#34d399"],
                  ["Called #C1-004", "#818cf8"],
                  ["Completed", "#10b981"],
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
                <h3 style={{ marginTop: 0 }}>Try the Live Booking &amp; Queue Pages</h3>
                <p>
                  Select any registered business, generate a real token, and watch its queue
                  position update live.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link href={QUEUE_HREF} className="lp-btn lp-btn-ghost lp-walkthrough-cta">
                  Live Queue Display
                </Link>
                <Link href={BOOK_HREF} className="lp-btn lp-btn-primary lp-walkthrough-cta">
                  Book &amp; Get Token <ArrowRight size={15} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="lp-section">
          <div className="lp-container space-y-10">
            <div className="lp-section-head" style={{ marginBottom: 28 }}>
              <span className="lp-eyebrow">How It Works</span>
              <h2>Clear steps for customers and staff</h2>
              <p>
                Simple to follow for first-time visitors and quick to run for front-desk teams.
              </p>
            </div>

            <div>
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-indigo-300">
                Customer Journey
              </h3>
              <ol className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
                {CUSTOMER_STEPS.map((s, i) => (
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

            <div>
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-emerald-300">
                Staff &amp; Business Workflow
              </h3>
              <ol className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
                {STAFF_STEPS.map((s, i) => (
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
          </div>
        </section>

        {/* Platform Capabilities Grid */}
        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">What&apos;s Included</span>
              <h2>Everything ready for your counters and customers</h2>
            </div>
            <div className="lp-nodes">
              {QUEUE_MODULES.map((item) => {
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
            <h2>Ready to skip crowded waiting rooms?</h2>
            <p>
              Register your clinic, salon, bank, or service center in minutes—or grab a digital
              token right now.
            </p>
            <div className="lp-hero-ctas" style={{ marginTop: 0 }}>
              {isAuthLoaded && (
                <Link
                  href={isSignedIn ? DASHBOARD_HREF : SIGN_UP_HREF}
                  className="lp-btn lp-btn-primary"
                >
                  {isSignedIn ? "Open Business Dashboard" : "Register Your Business"}{" "}
                  <ArrowRight size={16} />
                </Link>
              )}
              <Link href={BOOK_HREF} className="lp-btn lp-btn-ghost">
                Get a Digital Token
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <div className="lp-footer-brand">
            {logoElement}
            <p>
              QueueFlow is a smart digital queue and appointment management platform for streamlined
              check-ins, live wait-time visibility, and organized service counters.
            </p>
          </div>
          <div className="lp-footer-col">
            <h4>Customer Portal</h4>
            <ul>
              <li>
                <Link href={BOOK_HREF}>Book &amp; Get Token</Link>
              </li>
              <li>
                <Link href={QUEUE_HREF}>Live Queue Display</Link>
              </li>
              <li>
                <Link href={TRACK_SAMPLE_HREF}>Track Token</Link>
              </li>
            </ul>
          </div>
          <div className="lp-footer-col">
            <h4>Staff &amp; Platform</h4>
            <ul>
              {!isAuthLoaded ? (
                <li>
                  <a href={EXPLORE_HREF}>Explore Platform</a>
                </li>
              ) : isSignedIn ? (
                <>
                  <li>
                    <Link href={DASHBOARD_HREF}>Staff Dashboard</Link>
                  </li>
                  <li>
                    <Link href={QUEUE_HREF}>Live Queue</Link>
                  </li>
                  <li>
                    <Link href={BOOK_HREF}>Book &amp; Token</Link>
                  </li>
                </>
              ) : (
                <>
                  <li>
                    <Link href={SIGN_IN_HREF}>Staff Login</Link>
                  </li>
                  <li>
                    <Link href={SIGN_UP_HREF}>Register Organization</Link>
                  </li>
                  <li>
                    <Link href={DASHBOARD_HREF}>Staff Dashboard</Link>
                  </li>
                </>
              )}
            </ul>
          </div>
        </div>
        <div className="lp-container lp-footer-bottom">
          <span>© {COPYRIGHT_YEAR} QueueFlow. All rights reserved.</span>
          <span>PS 1.11 · Smart Digital Queue &amp; Appointment Management</span>
        </div>
      </footer>
      <QueueFlowAssistant />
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
          “CityCare Clinic · Token #C1-004 · General Consultation · Est. 8 min wait”
          <span className="fv-caret" />
        </div>
        <div className="fv-chips">
          <span style={{ ["--c" as string]: "#6366f1" }}>Digital Token Issued</span>
          <span style={{ ["--c" as string]: "#10b981" }}>Counter 1 Assigned</span>
          <span style={{ ["--c" as string]: "#fbbf24" }}>Live Status Ready</span>
        </div>
      </div>
    );
  }
  if (kind === "profile") {
    return (
      <div className="fv fv-rerun" aria-hidden="true">
        <div className="fv-rr-row fv-rr-reused">
          <span className="fv-dot fv-success" />
          Counter 1 · Now Serving #C1-002
        </div>
        <div className="fv-rr-row fv-rr-active">
          <span className="fv-dot fv-success" />
          Your Token #C1-004 · 1 ahead
          <span className="fv-rr-btn">Position #2</span>
        </div>
      </div>
    );
  }
  if (kind === "scoring") {
    return (
      <div className="fv fv-parallel" aria-hidden="true">
        {[80, 62, 44].map((w, i) => (
          <div key={i} className="fv-bar">
            <span style={{ width: `${w}%`, animationDelay: `${i * 0.35}s` }} />
          </div>
        ))}
      </div>
    );
  }
  if (kind === "explanations") {
    const rows: [string, string, string, string][] = [
      ["Token #C1-002", "success", "Counter 1 · Serving now", "Complete"],
      ["Token #C1-003", "partial", "Counter 1 · Next in queue", "Call Next"],
    ];
    return (
      <div className="fv fv-history" aria-hidden="true">
        {rows.map(([name, status, meta, score]) => (
          <div key={name} className="fv-run">
            <span className={`fv-dot fv-${status}`} />
            <strong>{name}</strong>
            <span className={`fv-badge fv-${status}`}>
              {status === "success" ? "Called" : "Waiting"}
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
          Counter 1 · General OPD · Active
        </div>
        <div className="fv-rr-row fv-rr-active">
          <span className="fv-dot fv-partial" />
          Counter 2 · Billing Desk
          <span className="fv-rr-tag">Pause / Resume</span>
        </div>
      </div>
    );
  }
  if (kind === "connections") {
    return (
      <div className="fv fv-rerun" aria-hidden="true">
        <div className="fv-rr-row fv-rr-reused">
          <span className="fv-dot fv-success" />
          Today&apos;s Tokens · Waiting &amp; Serving
          <span className="fv-rr-tag">Live</span>
        </div>
        <div className="fv-rr-row fv-rr-active">
          <span className="fv-dot fv-success" />
          Completed &amp; Skipped Totals
          <span className="fv-rr-btn">Overview</span>
        </div>
      </div>
    );
  }
  if (kind === "constraints") {
    return (
      <div className="fv fv-wires" aria-hidden="true">
        {[
          ["Clinics & Hospitals", "#34d399"],
          ["Salons, Banks & Service Desks", "#818cf8"],
        ].map(([label, color]) => (
          <div key={label} className="fv-wire-row">
            <span className="fv-port" style={{ background: color }} />
            <span className="fv-line" style={{ background: color }} />
            <span className="fv-port" style={{ background: color }} />
            <span className="fv-wire-label">{label}</span>
          </div>
        ))}
        <div className="fv-refuse">Works across healthcare, grooming, finance &amp; civic desks.</div>
      </div>
    );
  }
  return (
    <div className="fv fv-history" aria-hidden="true">
      <div className="fv-run">
        <span className="fv-dot fv-success" />
        <strong>CityCare Clinic</strong>
        <span className="fv-run-meta">Private services, counters &amp; staff</span>
        <span className="fv-run-time">Isolated</span>
      </div>
      <div className="fv-run">
        <span className="fv-dot fv-success" />
        <strong>Apex Salon</strong>
        <span className="fv-run-meta">Separate workspace &amp; live queue</span>
        <span className="fv-run-time">Isolated</span>
      </div>
    </div>
  );
}
