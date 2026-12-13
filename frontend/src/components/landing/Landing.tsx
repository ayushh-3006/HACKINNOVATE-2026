"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { SignOutButton, UserButton, useAuth } from "@clerk/nextjs";
import {
  ArrowRight,
  CalendarClock,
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
import { resolveLogoDestination } from "@/lib/navigation";
import "./landing.css";

const SIGN_IN_HREF = "/login";
const SIGN_UP_HREF = "/signup";
const DASHBOARD_HREF = "/dashboard";
const BOOK_HREF = "/book";
const QUEUE_HREF = "/queue";
const TRACK_SAMPLE_HREF = "/track/A-104";
const EXPLORE_HREF = "#features";
const WALKTHROUGH_HREF = "#walkthrough";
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
    icon: Ticket,
    title: "Instant digital tokens & slot booking",
    body: "Visitors can book an appointment window in advance or generate a digital walk-in token from any device without standing in physical lines.",
    wide: true,
    visual: "intake",
  },
  {
    icon: Building2,
    title: "Multi-counter service routing",
    body: "Organize clinics, banks, offices, or service centers into dedicated counters with clear service categories and active status.",
    visual: "profile",
  },
  {
    icon: Timer,
    title: "Live estimated wait times",
    body: "QueueFlow estimates waiting time from active queue depth and counter pace so visitors always know when their turn is approaching.",
    visual: "scoring",
  },
  {
    icon: MonitorCheck,
    title: "Real-time queue position & counter display",
    body: "Customers see their exact position in line, the token currently being served, and which counter to approach next.",
    wide: true,
    visual: "explanations",
  },
  {
    icon: SlidersHorizontal,
    title: "Staff counter management console",
    body: "Call the next token, mark appointments as served, pause a counter for breaks, or manage walk-in and priority visitors cleanly.",
    wide: true,
    visual: "trust",
  },
  {
    icon: BellRing,
    title: "Check-in & arrival confirmations",
    body: "Confirm visitor arrivals, handle missed turns gracefully, and keep service lanes moving without manual roll calls.",
    visual: "connections",
  },
  {
    icon: ShieldCheck,
    title: "Slot capacity & lane rules",
    body: "Prevent crowding with configurable time-slot limits, buffer windows, and separate lanes for scheduled appointments and walk-ins.",
    visual: "constraints",
  },
  {
    icon: BarChart3,
    title: "Service flow & wait-time visibility",
    body: "Track average wait duration, tokens served, and peak service hours across counters to keep daily operations running smoothly.",
    wide: true,
    visual: "evaluation",
  },
];

const STEPS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: CalendarClock,
    title: "1. Choose a Service or Time Slot",
    body: "Visitors select a service category, book an upcoming appointment window, or join the live walk-in queue in seconds.",
  },
  {
    icon: Ticket,
    title: "2. Receive a Digital Token",
    body: "QueueFlow issues a unique digital token with live queue position, active counter details, and an estimated waiting time.",
  },
  {
    icon: MonitorCheck,
    title: "3. Call & Serve at the Counter",
    body: "Staff call the next token from their counter console, keeping every visitor informed without crowded waiting rooms.",
  },
];

const FAQ = [
  {
    q: "How does QueueFlow reduce physical waiting lines?",
    a: "QueueFlow replaces crowded physical lines with digital tokens and scheduled time slots. Visitors can check in remotely and arrive right when their turn approaches.",
  },
  {
    q: "Can customers both book appointments and join walk-in queues?",
    a: "Yes. Organizations can offer pre-booked appointment slots alongside live walk-in digital tokens, keeping both lanes organized at the counter.",
  },
  {
    q: "How do visitors track their queue position and wait time?",
    a: "Each digital token displays the currently serving number, how many people are ahead in the queue, the assigned counter, and an estimated wait time.",
  },
  {
    q: "What controls do staff members have at service counters?",
    a: "Counter staff can call the next token in order, mark visits as completed, pause or resume a counter, and reassign pending tokens when needed.",
  },
  {
    q: "Which organizations can use QueueFlow?",
    a: "QueueFlow is built for clinics, hospitals, banks, government service desks, campus offices, and any service center that manages visitor queues and appointments.",
  },
];

const CAPABILITIES = [
  "Digital Token Generation",
  "Appointment Booking",
  "Live Queue Position",
  "Estimated Wait Times",
  "Multi-Counter Control",
  "Walk-In & Priority Lanes",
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
    type: "tokens",
    label: "Digital Token Generation",
    description: "Issues unique queue numbers for walk-ins and online check-ins",
    color: "#6366f1",
    icon: Ticket,
    summary: "Instant",
  },
  {
    type: "appointments",
    label: "Appointment Scheduling",
    description: "Lets visitors reserve available time slots before arriving",
    color: "#3b82f6",
    icon: CalendarClock,
    summary: "Time-Slotted",
  },
  {
    type: "position",
    label: "Live Queue Position",
    description: "Shows exact spot in line and currently serving token numbers",
    color: "#10b981",
    icon: Users,
    summary: "Real-Time",
  },
  {
    type: "waittime",
    label: "Estimated Wait Time",
    description: "Calculates expected wait duration from active counter pace",
    color: "#818cf8",
    icon: Timer,
    summary: "Dynamic",
  },
  {
    type: "counters",
    label: "Multi-Counter Routing",
    description: "Directs visitors to the right desk or service counter",
    color: "#34d399",
    icon: Building2,
    summary: "Organized",
  },
  {
    type: "staff",
    label: "Staff Counter Console",
    description: "Call next token, complete visits, or pause a counter cleanly",
    color: "#f59e0b",
    icon: MonitorCheck,
    summary: "Counter Ops",
  },
  {
    type: "priority",
    label: "Walk-In & Priority Lanes",
    description: "Supports urgent cases and scheduled arrivals without confusion",
    color: "#ec4899",
    icon: Layers,
    summary: "Flexible",
  },
  {
    type: "checkin",
    label: "Arrival Check-In",
    description: "Confirms visitor readiness before calling them to the desk",
    color: "#a78bfa",
    icon: Clock,
    summary: "On Time",
  },
  {
    type: "analytics",
    label: "Queue Flow Metrics",
    description: "Tracks served tokens, wait times, and daily counter throughput",
    color: "#38bdf8",
    icon: CheckCircle2,
    summary: "Insights",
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
              Smart Digital Queue &amp; Appointment Management
              <ArrowRight size={13} />
            </a>
            <h1>
              Skip the Waiting.{" "}
              <span className="lp-gradient-text">Experience Smarter Queues.</span>
            </h1>
            <p className="lp-lede">
              Book appointments, generate digital tokens and track your live queue position.
              QueueFlow makes service experiences faster and simpler.
            </p>
            <div className="lp-hero-ctas">
              {isAuthLoaded && (
                <Link
                  href={isSignedIn ? DASHBOARD_HREF : SIGN_UP_HREF}
                  className="lp-btn lp-btn-primary"
                >
                  {isSignedIn ? "Go to Dashboard" : "Get Started"} <ArrowRight size={15} />
                </Link>
              )}
              <a href={EXPLORE_HREF} className="lp-btn lp-btn-ghost">
                Explore Platform
              </a>
            </div>
            <p className="lp-fineprint">
              <ShieldCheck size={13} /> Digital tokens &amp; appointments · Live queue position
              &amp; wait times · Built for visitors and service counters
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
              <h2>From booking a slot to calling the next token at the counter</h2>
              <p>
                Built for both visitors and service staff — clear queue visibility, digital tokens,
                and organized counter operations in one platform.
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
              <span className="lp-eyebrow">Platform Walkthrough</span>
              <h2>See how a visitor moves through QueueFlow</h2>
              <p>
                Follow a complete queue journey from digital token generation to counter service.
              </p>
            </div>
            <div className="lp-templates">
              <ScenarioCard
                icon={Ticket}
                name="1. Book or Generate Token"
                badge="Visitor"
                body="A visitor books General Consultation for 10:30 AM or joins the walk-in queue to receive digital token #A-104."
                chain={[
                  ["Select Service", "#6366f1"],
                  ["Token #A-104", "#3b82f6"],
                  ["Est. 6 min", "#10b981"],
                ]}
              />
              <ScenarioCard
                icon={Clock}
                name="2. Track Live Position"
                badge="Live Status"
                body="The visitor sees Counter 2 is currently serving #A-102, with 2 people ahead and an updated wait-time estimate."
                chain={[
                  ["Serving #A-102", "#10b981"],
                  ["2 Ahead", "#3b82f6"],
                  ["Counter 2", "#a78bfa"],
                ]}
              />
              <ScenarioCard
                icon={MonitorCheck}
                name="3. Staff Calls Next Token"
                badge="Counter Staff"
                body="Staff clicks Call Next on Counter 2. Token #A-104 becomes active, the visitor walks up to the desk, and the queue advances."
                chain={[
                  ["Call Next", "#34d399"],
                  ["Serving #A-104", "#818cf8"],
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
                <h3 style={{ marginTop: 0 }}>Built for Smooth Customer &amp; Staff Experiences</h3>
                <p>
                  QueueFlow keeps waiting rooms calm and service counters predictable with clear
                  digital tokens, appointment time slots, and real-time queue updates.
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
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">How It Works</span>
              <h2>Book. Track. Serve.</h2>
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

        {/* Platform Capabilities Grid */}
        <section className="lp-section">
          <div className="lp-container">
            <div className="lp-section-head">
              <span className="lp-eyebrow">Platform Capabilities</span>
              <h2>{QUEUE_MODULES.length} building blocks behind every smooth queue</h2>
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
            <h2>Ready to replace crowded waiting rooms?</h2>
            <p>
              Create your QueueFlow account to explore digital tokens, appointment scheduling, and
              organized counter management.
            </p>
            <div className="lp-hero-ctas" style={{ marginTop: 0 }}>
              {isAuthLoaded && (
                <Link
                  href={isSignedIn ? DASHBOARD_HREF : SIGN_UP_HREF}
                  className="lp-btn lp-btn-primary"
                >
                  {isSignedIn ? "Go to Dashboard" : "Get Started"} <ArrowRight size={16} />
                </Link>
              )}
              <a href={EXPLORE_HREF} className="lp-btn lp-btn-ghost">
                Explore Platform
              </a>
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
                <Link href={TRACK_SAMPLE_HREF}>Track Token (#A-104)</Link>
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
                    <Link href={DASHBOARD_HREF}>Staff Dashboard Preview</Link>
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
          “Token #A-104 · General Consultation · 10:30 AM Slot · Est. 6 min wait”
          <span className="fv-caret" />
        </div>
        <div className="fv-chips">
          <span style={{ ["--c" as string]: "#6366f1" }}>Digital Token Issued</span>
          <span style={{ ["--c" as string]: "#10b981" }}>Counter 2 Assigned</span>
          <span style={{ ["--c" as string]: "#fbbf24" }}>Live Updates On</span>
        </div>
      </div>
    );
  }
  if (kind === "profile") {
    return (
      <div className="fv fv-rerun" aria-hidden="true">
        <div className="fv-rr-row fv-rr-reused">
          <span className="fv-dot fv-success" />
          Counter 1 · Registration — Serving #A-101
        </div>
        <div className="fv-rr-row fv-rr-active">
          <span className="fv-dot fv-success" />
          Counter 2 · Consultation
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
      ["Token #A-104", "success", "Counter 2 · 2 ahead · Est. 6 min", "Next Up"],
      ["Token #B-209", "partial", "Counter 1 · Scheduled 11:15 AM", "Waiting"],
    ];
    return (
      <div className="fv fv-history" aria-hidden="true">
        {rows.map(([name, status, meta, score]) => (
          <div key={name} className="fv-run">
            <span className={`fv-dot fv-${status}`} />
            <strong>{name}</strong>
            <span className={`fv-badge fv-${status}`}>
              {status === "success" ? "Active" : "Queued"}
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
          Counter 2 · Serving #A-103 · 14 served today
        </div>
        <div className="fv-rr-row fv-rr-active">
          <span className="fv-dot fv-partial" />
          Next in queue: #A-104
          <span className="fv-rr-tag">Call Next</span>
        </div>
      </div>
    );
  }
  if (kind === "connections") {
    return (
      <div className="fv fv-rerun" aria-hidden="true">
        <div className="fv-rr-row fv-rr-reused">
          <span className="fv-dot fv-success" />
          Visitor #A-104 checked in on time
          <span className="fv-rr-tag">Ready</span>
        </div>
        <div className="fv-rr-row fv-rr-active">
          <span className="fv-dot fv-success" />
          Arrival Confirmation
          <span className="fv-rr-btn">Confirmed</span>
        </div>
      </div>
    );
  }
  if (kind === "constraints") {
    return (
      <div className="fv fv-wires" aria-hidden="true">
        {[
          ["Appointment Slots & Buffers", "#34d399"],
          ["Walk-In & Priority Lanes", "#818cf8"],
        ].map(([label, color]) => (
          <div key={label} className="fv-wire-row">
            <span className="fv-port" style={{ background: color }} />
            <span className="fv-line" style={{ background: color }} />
            <span className="fv-port" style={{ background: color }} />
            <span className="fv-wire-label">{label}</span>
          </div>
        ))}
        <div className="fv-refuse">Balanced slots prevent counter overbooking.</div>
      </div>
    );
  }
  return (
    <div className="fv fv-history" aria-hidden="true">
      <div className="fv-run">
        <span className="fv-dot fv-success" />
        <strong>Average Wait Time</strong>
        <span className="fv-run-meta">Counters 1 &amp; 2 · Today</span>
        <span className="fv-run-time">6 min</span>
      </div>
      <div className="fv-run">
        <span className="fv-dot fv-success" />
        <strong>On-Time Check-Ins</strong>
        <span className="fv-run-meta">Scheduled appointments · Today</span>
        <span className="fv-run-time">94%</span>
      </div>
    </div>
  );
}
