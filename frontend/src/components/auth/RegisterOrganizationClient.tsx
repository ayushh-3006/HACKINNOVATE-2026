"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Stethoscope,
  User,
} from "lucide-react";
import PublicShell from "@/components/layout/PublicShell";
import { StateNotice, SurfaceCard } from "@/components/ui/QueuePrimitives";
import { ApiError, IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import { isValidClerkPublishableKey } from "@/lib/clerk-config";
import {
  BUSINESS_TYPE_LABELS,
  BUSINESS_TYPE_OPTIONS,
  type BackendBusinessType,
  type BackendStaffProfileDto,
} from "@/lib/backend-types";
import {
  registerOrganizationRequest,
  slugifyOrganizationName,
} from "@/lib/organization-service";
import { INDIAN_MOBILE_ERROR, parseIndianMobile } from "@/lib/phone";

const HAS_CLERK_KEY = isValidClerkPublishableKey(
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
);
const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export default function RegisterOrganizationClient({
  serverClerkConfigured = HAS_CLERK_KEY,
  missingClerkKeys = [],
}: {
  serverClerkConfigured?: boolean;
  missingClerkKeys?: string[];
} = {}) {
  if (!HAS_CLERK_KEY || !serverClerkConfigured) {
    const missingDesc =
      missingClerkKeys.length > 0
        ? `Missing or placeholder Clerk environment variable(s): ${missingClerkKeys.join(", ")}.`
        : "Set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY in frontend/.env.local (or deployment environment settings) and restart Next.js.";
    return (
      <PublicShell>
        <StateNotice
          kind="error"
          title="Clerk authentication is not configured"
          message={`${missingDesc} Organization registration requires verified Clerk authentication.`}
          action={
            <Link
              href="/"
              className="rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505]"
            >
              Return Home
            </Link>
          }
        />
      </PublicShell>
    );
  }

  return <ClerkOrganizationRegistration />;
}

function ClerkOrganizationRegistration() {
  const router = useRouter();
  const { isLoaded, userId, getToken } = useAuth();
  const { user } = useUser();

  const [checkingMembership, setCheckingMembership] = useState(true);
  const [existingMembership, setExistingMembership] = useState<BackendStaffProfileDto | null>(null);
  const [membershipCheckError, setMembershipCheckError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [businessType, setBusinessType] = useState<BackendBusinessType>("CLINIC");
  const [ownerNameInput, setOwnerNameInput] = useState<string | null>(null);
  const [businessEmailInput, setBusinessEmailInput] = useState<string | null>(null);
  const [contactPhone, setContactPhone] = useState("");
  const [address, setAddress] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const ownerName = ownerNameInput ?? user?.fullName ?? user?.firstName ?? "";
  const businessEmail =
    businessEmailInput ?? user?.primaryEmailAddress?.emailAddress ?? "";

  // Verify whether user already belongs to an organization
  useEffect(() => {
    if (!isLoaded || !userId || !IS_BACKEND_CONFIGURED) {
      return;
    }

    let cancelled = false;
    async function checkExistingStaff() {
      try {
        const token = await getToken();
        if (!token) {
          if (!cancelled) {
            setMembershipCheckError("Authentication session is unavailable. Please sign in again.");
          }
          return;
        }
        const staff = await apiClient.get<BackendStaffProfileDto>("/api/staff/me", {
          token,
        });
        if (!cancelled) {
          setExistingMembership(staff);
          setMembershipCheckError(null);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          if (err instanceof ApiError && err.status === 403 && err.code === "STAFF_NOT_REGISTERED") {
            setExistingMembership(null);
            setMembershipCheckError(null);
          } else {
            setExistingMembership(null);
            setMembershipCheckError(
              err instanceof Error
                ? err.message
                : "Could not verify current organization membership."
            );
          }
        }
      } finally {
        if (!cancelled) {
          setCheckingMembership(false);
        }
      }
    }

    void checkExistingStaff();
    return () => {
      cancelled = true;
    };
  }, [isLoaded, userId, getToken]);

  useEffect(() => {
    if (existingMembership) {
      router.replace("/dashboard");
    }
  }, [existingMembership, router]);

  const isMembershipPending =
    !isLoaded || (Boolean(userId && IS_BACKEND_CONFIGURED) && checkingMembership);

  function handleNameChange(value: string) {
    setName(value);
    if (!slugTouched) {
      setSlug(slugifyOrganizationName(value));
    }
    setFieldErrors((prev) => ({ ...prev, name: "", slug: "" }));
  }

  function validateForm(): Record<string, string> {
    const errors: Record<string, string> = {};
    const trimmedName = name.trim();
    const cleanSlug = (slug.trim() || slugifyOrganizationName(trimmedName)).toLowerCase();

    if (trimmedName.length < 2) {
      errors.name = "Organization name must be at least 2 characters.";
    }
    if (!SLUG_REGEX.test(cleanSlug) || cleanSlug.length < 2) {
      errors.slug = "Use lowercase letters, numbers, and hyphens (at least 2 characters).";
    }
    if (ownerName.trim().length < 2) {
      errors.ownerName = "Owner full name is required.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(businessEmail.trim())) {
      errors.businessEmail = "Enter a valid business email address.";
    }
    if (!parseIndianMobile(contactPhone)) {
      errors.contactPhone = INDIAN_MOBILE_ERROR;
    }

    return errors;
  }

  function handlePhoneChange(value: string) {
    setContactPhone(value);
    if (!value.trim()) {
      setFieldErrors((prev) => ({ ...prev, contactPhone: "" }));
      return;
    }
    setFieldErrors((prev) => ({
      ...prev,
      contactPhone: parseIndianMobile(value) ? "" : INDIAN_MOBILE_ERROR,
    }));
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isSubmitting) return;

    const errors = validateForm();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setSubmitError("Please fix the highlighted organization fields before submitting.");
      return;
    }

    if (!IS_BACKEND_CONFIGURED) {
      setSubmitError("NEXT_PUBLIC_API_URL is not configured.");
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const authToken = await getToken();
      if (!authToken) {
        throw new ApiError("Your Clerk session expired. Please sign in again.", 401);
      }

      const resolvedSlug = (slug.trim() || slugifyOrganizationName(name)).toLowerCase();
      const normalizedPhone = parseIndianMobile(contactPhone);
      if (!normalizedPhone) {
        setFieldErrors((prev) => ({ ...prev, contactPhone: INDIAN_MOBILE_ERROR }));
        setSubmitError(INDIAN_MOBILE_ERROR);
        setIsSubmitting(false);
        return;
      }

      await registerOrganizationRequest(
        {
          name: name.trim(),
          slug: resolvedSlug,
          businessType,
          ownerName: ownerName.trim(),
          businessEmail: businessEmail.trim().toLowerCase(),
          contactPhone: normalizedPhone,
          address: address.trim() ? address.trim() : null,
        },
        authToken
      );

      router.push("/dashboard?section=services");
    } catch (err: unknown) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Unable to register organization right now. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <PublicShell>
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/35 bg-indigo-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
            <Building2 size={12} /> Organization Onboarding
          </span>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Register Your Clinic, Hospital, or Service Center
          </h1>
          <p className="mt-1.5 text-sm text-white/65">
            Create an isolated QueueFlow workspace, become its organization Admin, and configure
            your own services, counters, and staff team.
          </p>
        </div>

        {!IS_BACKEND_CONFIGURED ? (
          <StateNotice
            kind="error"
            title="Backend API URL not configured"
            message="Set NEXT_PUBLIC_API_URL in frontend/.env.local to register an organization."
          />
        ) : isMembershipPending ? (
          <StateNotice
            kind="loading"
            title="Checking account status"
            message="Verifying your Clerk session and organization membership..."
          />
        ) : !userId ? (
          <SurfaceCard>
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  <Lock size={14} /> Clerk Sign-In Required
                </div>
                <h2 className="text-lg font-semibold text-white">
                  Create or sign in to your owner account first
                </h2>
                <p className="text-sm text-white/65">
                  Your Clerk identity is securely linked as the initial ADMIN owner of your
                  registered organization.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/sign-up"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#050505] hover:bg-white/90"
                >
                  Sign Up with Clerk <ArrowRight size={13} />
                </Link>
                <Link
                  href="/sign-in?redirect_url=/register-organization"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white/85 hover:bg-white/10"
                >
                  Sign In
                </Link>
              </div>
            </div>
          </SurfaceCard>
        ) : existingMembership ? (
          <SurfaceCard className="border-emerald-400/30">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
                  <CheckCircle2 size={14} /> Organization Workspace Active
                </div>
                <h2 className="text-lg font-semibold text-white">
                  You already belong to{" "}
                  {existingMembership.organization?.name ?? "an organization"}
                </h2>
                <p className="text-sm text-white/65">
                  Signed in as <strong>{existingMembership.name}</strong> (Role:{" "}
                  {existingMembership.role}
                  {existingMembership.organization
                    ? ` · ${BUSINESS_TYPE_LABELS[existingMembership.organization.businessType]}`
                    : ""}
                  ).
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#050505] hover:bg-white/90"
                >
                  Open Staff Dashboard <ArrowRight size={13} />
                </Link>
                {existingMembership.organization && (
                  <Link
                    href={`/queue?org=${encodeURIComponent(existingMembership.organization.slug)}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-white/85 hover:bg-white/10"
                  >
                    Live Queue
                  </Link>
                )}
              </div>
            </div>
          </SurfaceCard>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="grid gap-6 lg:grid-cols-3">
            <SurfaceCard className="space-y-5 lg:col-span-2">
              {membershipCheckError && !submitError && (
                <StateNotice
                  kind="error"
                  title="Server connection warning"
                  message={membershipCheckError}
                />
              )}
              {submitError && (
                <StateNotice
                  kind="error"
                  title="Registration could not be completed"
                  message={submitError}
                />
              )}

              <div>
                <span className="mb-2 block text-xs font-medium text-white/80">
                  Business Type *
                </span>
                <div className="grid gap-2 sm:grid-cols-2">
                  {BUSINESS_TYPE_OPTIONS.map((opt) => {
                    const selected = businessType === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setBusinessType(opt.value)}
                        className={`rounded-xl border p-3 text-left transition ${
                          selected
                            ? "border-indigo-400 bg-indigo-500/15"
                            : "border-white/10 bg-[#15151b] hover:border-white/25"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">{opt.label}</span>
                          {opt.value === "CLINIC" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-200">
                              <Stethoscope size={10} /> Popular
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-[11px] text-white/55">{opt.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="org-name"
                    className="mb-1.5 block text-xs font-medium text-white/80"
                  >
                    Organization Name *
                  </label>
                  <div className="relative">
                    <Building2
                      size={14}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                    />
                    <input
                      id="org-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => handleNameChange(e.target.value)}
                      placeholder="CityCare Clinic"
                      className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                    />
                  </div>
                  {fieldErrors.name && (
                    <p className="mt-1 text-xs text-rose-300">{fieldErrors.name}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="org-slug"
                    className="mb-1.5 block text-xs font-medium text-white/80"
                  >
                    Workspace Slug *
                  </label>
                  <input
                    id="org-slug"
                    type="text"
                    required
                    value={slug}
                    onChange={(e) => {
                      setSlugTouched(true);
                      setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                      setFieldErrors((prev) => ({ ...prev, slug: "" }));
                    }}
                    placeholder="citycare-clinic"
                    className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] px-3 font-mono text-xs text-white placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                  />
                  {fieldErrors.slug ? (
                    <p className="mt-1 text-xs text-rose-300">{fieldErrors.slug}</p>
                  ) : (
                    <p className="mt-1 truncate text-[11px] text-white/45">
                      Booking link: /book?org={slug || "citycare-clinic"}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="org-owner-name"
                    className="mb-1.5 block text-xs font-medium text-white/80"
                  >
                    Owner Full Name *
                  </label>
                  <div className="relative">
                    <User
                      size={14}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                    />
                    <input
                      id="org-owner-name"
                      type="text"
                      required
                      value={ownerName}
                      onChange={(e) => {
                        setOwnerNameInput(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, ownerName: "" }));
                      }}
                      placeholder="Dr. Aditi Sharma"
                      className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                    />
                  </div>
                  {fieldErrors.ownerName && (
                    <p className="mt-1 text-xs text-rose-300">{fieldErrors.ownerName}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="org-email"
                    className="mb-1.5 block text-xs font-medium text-white/80"
                  >
                    Business Email *
                  </label>
                  <div className="relative">
                    <Mail
                      size={14}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                    />
                    <input
                      id="org-email"
                      type="email"
                      required
                      value={businessEmail}
                      onChange={(e) => {
                        setBusinessEmailInput(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, businessEmail: "" }));
                      }}
                      placeholder="desk@citycareclinic.in"
                      className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                    />
                  </div>
                  {fieldErrors.businessEmail && (
                    <p className="mt-1 text-xs text-rose-300">{fieldErrors.businessEmail}</p>
                  )}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="org-phone"
                    className="mb-1.5 block text-xs font-medium text-white/80"
                  >
                    Contact Number *
                  </label>
                  <div className="relative">
                    <Phone
                      size={14}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                    />
                    <input
                      id="org-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={contactPhone}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      onBlur={() => {
                        if (contactPhone.trim()) {
                          handlePhoneChange(contactPhone);
                        }
                      }}
                      placeholder="9876543210 or +91 98765 43210"
                      aria-invalid={Boolean(fieldErrors.contactPhone)}
                      className={`h-10 w-full rounded-xl border bg-[#15151b] pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus:outline-none ${
                        fieldErrors.contactPhone
                          ? "border-rose-400/70 focus:border-rose-400"
                          : "border-white/12 focus:border-indigo-400"
                      }`}
                    />
                  </div>
                  {fieldErrors.contactPhone ? (
                    <p className="mt-1 text-xs text-rose-300">{fieldErrors.contactPhone}</p>
                  ) : (
                    <p className="mt-1 text-[11px] text-white/45">
                      10-digit Indian mobile number (optional +91 prefix)
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="org-address"
                    className="mb-1.5 block text-xs font-medium text-white/80"
                  >
                    Address / Branch (optional)
                  </label>
                  <div className="relative">
                    <MapPin
                      size={14}
                      className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-white/40"
                    />
                    <input
                      id="org-address"
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Sector 4, Main Medical Block"
                      className="h-10 w-full rounded-xl border border-white/12 bg-[#15151b] pl-9 pr-3 text-sm text-white placeholder:text-white/35 focus:border-indigo-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
                <span className="text-xs text-white/55">
                  Creates an isolated tenant and links your Clerk account as ADMIN.
                </span>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-semibold text-[#050505] transition hover:bg-white/90 disabled:opacity-60"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" /> Creating Workspace...
                    </>
                  ) : (
                    <>
                      Create Organization &amp; Continue <ArrowRight size={14} />
                    </>
                  )}
                </button>
              </div>
            </SurfaceCard>

            <SurfaceCard className="h-fit space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                What happens next
              </div>
              <ol className="space-y-3 text-xs text-white/70">
                <li className="rounded-xl border border-white/10 bg-[#15151b] p-3">
                  <strong className="text-white">1. Isolated Tenant Created</strong>
                  <p className="mt-1 text-white/55">
                    Your services, counters, tokens, and staff live in a private organization
                    tenant.
                  </p>
                </li>
                <li className="rounded-xl border border-white/10 bg-[#15151b] p-3">
                  <strong className="text-white">2. Add Services &amp; Counters</strong>
                  <p className="mt-1 text-white/55">
                    Inside your dashboard Setup tab, configure consultation desks, bank counters,
                    or salon chairs.
                  </p>
                </li>
                <li className="rounded-xl border border-white/10 bg-[#15151b] p-3">
                  <strong className="text-white">3. Invite Counter Staff</strong>
                  <p className="mt-1 text-white/55">
                    Add staff emails and assign them to specific counters—only authorized staff can
                    operate queues.
                  </p>
                </li>
              </ol>
            </SurfaceCard>
          </form>
        )}
      </div>
    </PublicShell>
  );
}
