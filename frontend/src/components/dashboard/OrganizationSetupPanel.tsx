"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Building2,
  Loader2,
  MonitorCheck,
  Pencil,
  Plus,
  Save,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { StateNotice, StatusBadge, SurfaceCard } from "@/components/ui/QueuePrimitives";
import {
  BUSINESS_TYPE_OPTIONS,
  type BackendBusinessType,
  type BackendCounterDto,
  type BackendOrganizationProfileDto,
  type BackendServiceDto,
  type BackendStaffProfileDto,
  type BackendStaffRole,
} from "@/lib/backend-types";
import { fetchMyOrganization, updateMyOrganization } from "@/lib/organization-service";
import { INDIAN_MOBILE_ERROR, parseIndianMobile } from "@/lib/phone";
import {
  assignOrgCounterStaffRequest,
  createOrgCounterRequest,
  createOrgServiceRequest,
  createOrgStaffRequest,
  fetchOrgSetupResources,
  updateOrgServiceRequest,
  updateOrgServiceStatusRequest,
  updateOrgStaffRequest,
} from "@/lib/staff-queue-service";

export type AdminSetupMode = "all" | "services" | "staff";

export default function OrganizationSetupPanel({
  organizationId,
  actorStaffId,
  mode = "all",
  getToken,
  onOrganizationUpdated,
  onOpenSection,
}: {
  organizationId: string;
  actorStaffId?: string;
  mode?: AdminSetupMode;
  getToken: () => Promise<string | null>;
  onOrganizationUpdated: () => void;
  onOpenSection?: (section: "overview" | "tokens" | "counters" | "services" | "staff" | "setup") => void;
}) {
  const [orgProfile, setOrgProfile] = useState<BackendOrganizationProfileDto | null>(null);
  const [services, setServices] = useState<BackendServiceDto[]>([]);
  const [deactivatedServices, setDeactivatedServices] = useState<BackendServiceDto[]>([]);
  const [counters, setCounters] = useState<BackendCounterDto[]>([]);
  const [staffList, setStaffList] = useState<BackendStaffProfileDto[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupSuccess, setSetupSuccess] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Org profile fields
  const [orgName, setOrgName] = useState("");
  const [orgType, setOrgType] = useState<BackendBusinessType>("CLINIC");
  const [orgPhone, setOrgPhone] = useState("");
  const [orgAddress, setOrgAddress] = useState("");

  // New service fields
  const [svcName, setSvcName] = useState("");
  const [svcMins, setSvcMins] = useState("10");
  const [svcDesc, setSvcDesc] = useState("");

  // Edit service fields
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editSvcName, setEditSvcName] = useState("");
  const [editSvcMins, setEditSvcMins] = useState("");
  const [editSvcDesc, setEditSvcDesc] = useState("");

  // New counter fields
  const [cntName, setCntName] = useState("");
  const [cntNumber, setCntNumber] = useState("1");
  const [cntServiceId, setCntServiceId] = useState("");
  const [cntStaffId, setCntStaffId] = useState("");

  // New staff fields
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRole, setStaffRole] = useState<BackendStaffRole>("STAFF");
  const [staffClerkId, setStaffClerkId] = useState("");
  const [staffCounterId, setStaffCounterId] = useState("");

  const fetchAndApplySetupData = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setSetupError("Authentication required to manage organization settings.");
      setIsLoading(false);
      return;
    }

    const [org, resources] = await Promise.all([
      fetchMyOrganization(token),
      fetchOrgSetupResources(organizationId, token),
    ]);

    setOrgProfile(org);
    setOrgName(org.name);
    setOrgType(org.businessType);
    setOrgPhone(org.contactPhone);
    setOrgAddress(org.address ?? "");

    setServices(resources.services);
    setCounters(resources.counters);
    setStaffList(resources.staff);

    setCntServiceId((prev) => prev || resources.services[0]?.id || "");
    const maxNum = resources.counters.reduce(
      (max, c) => Math.max(max, c.counterNumber),
      0
    );
    setCntNumber(String(maxNum + 1));
    setSetupError(null);
    setIsLoading(false);
  }, [organizationId, getToken]);

  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        if (!cancelled) {
          await fetchAndApplySetupData();
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setSetupError(err instanceof Error ? err.message : "Could not load organization setup.");
          setIsLoading(false);
        }
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, [fetchAndApplySetupData]);

  const loadSetupData = useCallback(async () => {
    setIsLoading(true);
    setSetupError(null);
    try {
      await fetchAndApplySetupData();
    } catch (err: unknown) {
      setSetupError(err instanceof Error ? err.message : "Could not load organization setup.");
      setIsLoading(false);
    }
  }, [fetchAndApplySetupData]);

  async function runSetupMutation(
    key: string,
    successText: string,
    fn: (token: string) => Promise<void>
  ) {
    if (busyKey) return;
    setSetupError(null);
    setSetupSuccess(null);
    setBusyKey(key);
    try {
      const token = await getToken();
      if (!token) {
        setSetupError("Your session expired. Please sign in again.");
        return;
      }
      await fn(token);
      setSetupSuccess(successText);
      await loadSetupData();
      onOrganizationUpdated();
    } catch (err: unknown) {
      setSetupError(err instanceof Error ? err.message : "Operation failed.");
    } finally {
      setBusyKey(null);
    }
  }

  function handleSaveOrgProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const normalizedPhone = parseIndianMobile(orgPhone);
    if (!normalizedPhone) {
      setSetupError(INDIAN_MOBILE_ERROR);
      return;
    }
    void runSetupMutation("org", "Organization profile updated.", async (token) => {
      await updateMyOrganization(
        {
          name: orgName.trim(),
          businessType: orgType,
          contactPhone: normalizedPhone,
          address: orgAddress.trim() || null,
        },
        token
      );
    });
  }

  function handleCreateService(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedName = svcName.trim();
    const mins = Number(svcMins);
    if (!trimmedName) {
      setSetupError("Service name is required.");
      return;
    }
    if (!Number.isInteger(mins) || mins <= 0) {
      setSetupError("Estimated duration must be a positive whole number of minutes.");
      return;
    }
    void runSetupMutation("create-svc", `Service "${trimmedName}" created.`, async (token) => {
      await createOrgServiceRequest(
        {
          name: trimmedName,
          estimatedServiceMinutes: mins,
          description: svcDesc.trim() || null,
        },
        token
      );
      setSvcName("");
      setSvcMins("10");
      setSvcDesc("");
    });
  }

  function startEditingService(svc: BackendServiceDto) {
    setSetupError(null);
    setSetupSuccess(null);
    setEditingServiceId(svc.id);
    setEditSvcName(svc.name);
    setEditSvcMins(String(svc.estimatedServiceMinutes));
    setEditSvcDesc(svc.description ?? "");
  }

  function cancelEditingService() {
    setEditingServiceId(null);
    setEditSvcName("");
    setEditSvcMins("");
    setEditSvcDesc("");
  }

  function handleSaveServiceEdit(e: FormEvent<HTMLFormElement>, serviceId: string) {
    e.preventDefault();
    const trimmedName = editSvcName.trim();
    const mins = Number(editSvcMins);
    if (!trimmedName) {
      setSetupError("Service name cannot be empty.");
      return;
    }
    if (!Number.isInteger(mins) || mins <= 0) {
      setSetupError("Estimated duration must be a positive whole number of minutes.");
      return;
    }
    void runSetupMutation(`edit-svc-${serviceId}`, `Service "${trimmedName}" updated.`, async (token) => {
      await updateOrgServiceRequest(
        serviceId,
        {
          name: trimmedName,
          estimatedServiceMinutes: mins,
          description: editSvcDesc.trim() || null,
        },
        token
      );
      cancelEditingService();
    });
  }

  function handleToggleServiceStatus(svc: BackendServiceDto) {
    const nextIsActive = !svc.isActive;
    void runSetupMutation(
      `svc-${svc.id}`,
      `Service "${svc.name}" ${nextIsActive ? "activated" : "deactivated"}.`,
      async (token) => {
        const updated = await updateOrgServiceStatusRequest(svc.id, nextIsActive, token);
        setDeactivatedServices((prev) => {
          const withoutCurrent = prev.filter((item) => item.id !== updated.id);
          return updated.isActive ? withoutCurrent : [updated, ...withoutCurrent];
        });
      }
    );
  }

  function handleCreateCounter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const num = Number.parseInt(cntNumber, 10);
    if (!cntName.trim() || !cntServiceId || !Number.isFinite(num) || num <= 0) {
      setSetupError("Enter a counter name, valid counter number, and select a service.");
      return;
    }
    void runSetupMutation("create-cnt", `Counter "${cntName.trim()}" created.`, async (token) => {
      await createOrgCounterRequest(
        {
          name: cntName.trim(),
          counterNumber: num,
          serviceId: cntServiceId,
          assignedStaffId: cntStaffId || null,
        },
        token
      );
      setCntName("");
    });
  }

  function handleCreateStaff(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const trimmedName = staffName.trim();
    const trimmedEmail = staffEmail.trim().toLowerCase();
    if (!trimmedName) {
      setSetupError("Staff member name is required.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setSetupError("Enter a valid email address for the staff member.");
      return;
    }
    const targetCounter = staffCounterId
      ? counters.find((c) => c.id === staffCounterId)
      : undefined;

    void runSetupMutation(
      "create-staff",
      targetCounter
        ? `Added "${trimmedName}" (${staffRole}) and assigned to ${targetCounter.name}.`
        : `Staff member "${trimmedName}" (${staffRole}) added to your organization.`,
      async (token) => {
        const created = await createOrgStaffRequest(
          {
            name: trimmedName,
            email: trimmedEmail,
            role: staffRole,
            clerkUserId: staffClerkId.trim() || null,
          },
          token
        );
        if (targetCounter) {
          try {
            await assignOrgCounterStaffRequest(targetCounter.id, created.id, token);
          } catch (assignErr: unknown) {
            await loadSetupData();
            onOrganizationUpdated();
            throw new Error(
              `Staff "${trimmedName}" was created, but counter assignment failed: ${
                assignErr instanceof Error ? assignErr.message : "Unknown error"
              }`
            );
          }
        }
        setStaffName("");
        setStaffEmail("");
        setStaffClerkId("");
        setStaffCounterId("");
      }
    );
  }

  function handleAssignStaffToCounter(member: BackendStaffProfileDto, nextCounterId: string) {
    const currentCounters = counters.filter((c) => c.assignedStaff?.id === member.id);
    if (!nextCounterId) {
      if (currentCounters.length === 0) return;
      void runSetupMutation(
        `staff-cnt-${member.id}`,
        `Unassigned ${member.name} from ${currentCounters.map((c) => c.name).join(", ")}.`,
        async (token) => {
          await Promise.all(
            currentCounters.map((c) => assignOrgCounterStaffRequest(c.id, null, token))
          );
        }
      );
      return;
    }

    const target = counters.find((c) => c.id === nextCounterId);
    if (!target) return;

    void runSetupMutation(
      `staff-cnt-${member.id}`,
      `Assigned ${member.name} to ${target.name}.`,
      async (token) => {
        await assignOrgCounterStaffRequest(target.id, member.id, token);
      }
    );
  }

  if (isLoading && !orgProfile) {
    return (
      <StateNotice
        kind="loading"
        title="Loading organization configuration"
        message="Fetching services, counters, and team assignments..."
      />
    );
  }

  const visibleServices = [
    ...services,
    ...deactivatedServices.filter((d) => !services.some((s) => s.id === d.id)),
  ];

  const servicesCard = (
    <SurfaceCard>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
          <Wrench size={14} /> Service Management ({services.length} active)
        </div>
        {mode === "services" && onOpenSection && (
          <button
            type="button"
            onClick={() => onOpenSection("setup")}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-300 hover:text-indigo-200"
          >
            Counters &amp; Org Settings <ArrowRight size={12} />
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-white/55">
        Add, edit, or deactivate services offered by your organization. Deactivated services are
        hidden from customer booking and reload lists.
      </p>

      <form
        onSubmit={handleCreateService}
        className="mt-4 space-y-3 rounded-xl border border-white/10 bg-[#15151b] p-3.5"
      >
        <div className="grid gap-2.5 sm:grid-cols-3">
          <input
            type="text"
            aria-label="Service name"
            placeholder="Service name (e.g. General OPD)"
            value={svcName}
            onChange={(e) => setSvcName(e.target.value)}
            className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-3 text-xs text-white sm:col-span-2 focus:border-indigo-400 focus:outline-none"
          />
          <input
            type="number"
            aria-label="Estimated duration in minutes"
            min={1}
            step={1}
            placeholder="Duration (mins)"
            value={svcMins}
            onChange={(e) => setSvcMins(e.target.value)}
            className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            aria-label="Service description"
            placeholder="Optional description (e.g. Doctor consultation & triage)"
            value={svcDesc}
            onChange={(e) => setSvcDesc(e.target.value)}
            className="h-9 flex-1 rounded-lg border border-white/12 bg-[#0e0e12] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busyKey !== null}
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1 rounded-lg bg-white px-3.5 text-xs font-semibold text-[#050505] hover:bg-white/90 disabled:opacity-60"
          >
            {busyKey === "create-svc" ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Plus size={13} />
            )}
            Add Service
          </button>
        </div>
      </form>

      <div className="mt-4 space-y-2">
        {visibleServices.length === 0 ? (
          <StateNotice
            kind="empty"
            title="No services added yet"
            message="Create your first service above (for example: General OPD, Lab Test, or Haircut) so customers can book tokens."
          />
        ) : (
          visibleServices.map((svc) => {
            const isEditing = editingServiceId === svc.id;
            return (
              <div
                key={svc.id}
                className="rounded-xl border border-white/10 bg-[#15151b] px-3.5 py-3"
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => handleSaveServiceEdit(e, svc.id)}
                    className="space-y-2.5"
                  >
                    <div className="grid gap-2 sm:grid-cols-3">
                      <input
                        type="text"
                        aria-label={`Edit name for ${svc.name}`}
                        value={editSvcName}
                        onChange={(e) => setEditSvcName(e.target.value)}
                        placeholder="Service name"
                        className="h-9 rounded-lg border border-white/15 bg-[#0e0e12] px-3 text-xs text-white sm:col-span-2 focus:border-indigo-400 focus:outline-none"
                      />
                      <input
                        type="number"
                        aria-label={`Edit minutes for ${svc.name}`}
                        min={1}
                        step={1}
                        value={editSvcMins}
                        onChange={(e) => setEditSvcMins(e.target.value)}
                        placeholder="Minutes"
                        className="h-9 rounded-lg border border-white/15 bg-[#0e0e12] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
                      />
                    </div>
                    <input
                      type="text"
                      aria-label={`Edit description for ${svc.name}`}
                      value={editSvcDesc}
                      onChange={(e) => setEditSvcDesc(e.target.value)}
                      placeholder="Optional description"
                      className="h-9 w-full rounded-lg border border-white/15 bg-[#0e0e12] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
                    />
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={cancelEditingService}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-white/75 hover:bg-white/10 disabled:opacity-50"
                      >
                        <X size={12} /> Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={busyKey !== null}
                        className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-[#050505] hover:bg-white/90 disabled:opacity-50"
                      >
                        {busyKey === `edit-svc-${svc.id}` ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Save size={12} />
                        )}
                        Save Changes
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-xs font-semibold text-white">
                          {svc.name}
                        </span>
                        <StatusBadge
                          variant={svc.isActive ? "active" : "paused"}
                          label={svc.isActive ? "Active" : "Inactive"}
                        />
                      </div>
                      <div className="mt-0.5 text-[11px] text-white/55">
                        Est. {svc.estimatedServiceMinutes} min
                        {svc.description ? ` · ${svc.description}` : ""}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busyKey !== null || !svc.isActive}
                        title={
                          svc.isActive
                            ? "Edit service"
                            : "Activate service before editing"
                        }
                        onClick={() => startEditingService(svc)}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/80 hover:bg-white/10 disabled:opacity-40"
                      >
                        <Pencil size={11} /> Edit
                      </button>
                      <button
                        type="button"
                        disabled={busyKey !== null}
                        onClick={() => handleToggleServiceStatus(svc)}
                        className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/80 hover:bg-white/10 disabled:opacity-50"
                      >
                        {svc.isActive ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </SurfaceCard>
  );

  const staffCard = (
    <SurfaceCard>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
          <Users size={14} /> Staff Management ({staffList.length})
        </div>
        {mode === "staff" && onOpenSection && (
          <button
            type="button"
            onClick={() => onOpenSection("setup")}
            className="inline-flex items-center gap-1 text-xs font-medium text-indigo-300 hover:text-indigo-200"
          >
            Counters &amp; Org Settings <ArrowRight size={12} />
          </button>
        )}
      </div>
      <p className="mt-1 text-xs text-white/55">
        Add teammates by email (automatically linked when they sign in via Clerk with that verified
        email) or provide their Clerk User ID. Assign roles and counters below.
      </p>

      <form
        onSubmit={handleCreateStaff}
        className="mt-4 grid gap-2.5 rounded-xl border border-white/10 bg-[#15151b] p-3.5 sm:grid-cols-2 lg:grid-cols-6"
      >
        <input
          type="text"
          aria-label="Staff full name"
          placeholder="Full name"
          value={staffName}
          onChange={(e) => setStaffName(e.target.value)}
          className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
        />
        <input
          type="email"
          aria-label="Staff email address"
          placeholder="teammate@clinic.in"
          value={staffEmail}
          onChange={(e) => setStaffEmail(e.target.value)}
          className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
        />
        <select
          aria-label="Staff role"
          value={staffRole}
          onChange={(e) => setStaffRole(e.target.value as BackendStaffRole)}
          className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-2.5 text-xs text-white focus:border-indigo-400 focus:outline-none"
        >
          <option value="STAFF">STAFF</option>
          <option value="ADMIN">ADMIN</option>
        </select>
        <select
          aria-label="Assign counter to new staff"
          value={staffCounterId}
          onChange={(e) => setStaffCounterId(e.target.value)}
          className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-2.5 text-xs text-white focus:border-indigo-400 focus:outline-none"
        >
          <option value="">No counter yet</option>
          {counters.map((cnt) => (
            <option key={cnt.id} value={cnt.id}>
              {cnt.name} (#{cnt.counterNumber})
            </option>
          ))}
        </select>
        <input
          type="text"
          aria-label="Optional Clerk user ID"
          placeholder="Optional Clerk User ID"
          value={staffClerkId}
          onChange={(e) => setStaffClerkId(e.target.value)}
          className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-3 font-mono text-[11px] text-white focus:border-indigo-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={busyKey !== null}
          className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-white px-3 text-xs font-semibold text-[#050505] hover:bg-white/90 disabled:opacity-50"
        >
          {busyKey === "create-staff" ? (
            <Loader2 size={13} className="animate-spin" />
          ) : (
            <Plus size={13} />
          )}
          Add Staff
        </button>
      </form>

      {staffList.length === 0 ? (
        <div className="mt-4">
          <StateNotice
            kind="empty"
            title="No staff members found"
            message="Add your first teammate above using their verified Clerk email address."
          />
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-xl border border-white/10 bg-[#15151b]">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.02] text-[11px] font-semibold uppercase tracking-wider text-white/50">
                <th className="px-4 py-2.5">Member</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">Clerk Link</th>
                <th className="px-4 py-2.5">Role</th>
                <th className="px-4 py-2.5">Counter Assignment</th>
                <th className="px-4 py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {staffList.map((member) => {
                const isSelf = member.id === actorStaffId;
                const assignedCounters = counters.filter(
                  (c) => c.assignedStaff?.id === member.id
                );
                return (
                  <tr key={member.id}>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-white">{member.name}</span>
                        <StatusBadge
                          variant={member.isActive ? "active" : "paused"}
                          label={member.isActive ? "Active" : "Inactive"}
                        />
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-white/75">{member.email}</td>
                    <td className="px-4 py-2.5 text-[11px]">
                      {member.clerkUserId ? (
                        <StatusBadge variant="active" label="Linked" />
                      ) : (
                        <StatusBadge variant="waiting" label="Awaiting Sign-In" />
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {isSelf ? (
                        <span className="font-mono text-[11px] text-indigo-200">
                          {member.role}
                        </span>
                      ) : (
                        <select
                          aria-label={`Change role for ${member.name}`}
                          value={member.role}
                          disabled={busyKey !== null}
                          onChange={(e) => {
                            const nextRole = e.target.value as BackendStaffRole;
                            void runSetupMutation(
                              `staff-role-${member.id}`,
                              `Updated ${member.name}'s role to ${nextRole}.`,
                              async (token) => {
                                await updateOrgStaffRequest(
                                  member.id,
                                  { role: nextRole },
                                  token
                                );
                              }
                            );
                          }}
                          className="h-8 rounded-lg border border-white/12 bg-[#0e0e12] px-2 font-mono text-[11px] text-indigo-200 focus:border-indigo-400 focus:outline-none disabled:opacity-50"
                        >
                          <option value="STAFF">STAFF</option>
                          <option value="ADMIN">ADMIN</option>
                        </select>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {counters.length === 0 ? (
                        <span className="text-[11px] text-white/45">No active counters</span>
                      ) : (
                        <div className="space-y-1">
                          <select
                            aria-label={`Assign counter for ${member.name}`}
                            value={assignedCounters[0]?.id ?? ""}
                            disabled={busyKey !== null || !member.isActive}
                            title={
                              member.isActive
                                ? "Assign an active counter"
                                : "Activate staff before assigning a counter"
                            }
                            onChange={(e) => handleAssignStaffToCounter(member, e.target.value)}
                            className="h-8 rounded-lg border border-white/12 bg-[#0e0e12] px-2 text-[11px] text-white focus:border-indigo-400 focus:outline-none disabled:opacity-45"
                          >
                            <option value="">Unassigned</option>
                            {counters.map((cnt) => (
                              <option key={cnt.id} value={cnt.id}>
                                {cnt.name} (#{cnt.counterNumber})
                              </option>
                            ))}
                          </select>
                          {assignedCounters.length > 1 && (
                            <div className="text-[10px] text-white/50">
                              Also: {assignedCounters.slice(1).map((c) => c.name).join(", ")}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {isSelf ? (
                        <span className="text-[11px] text-white/45">Current Admin</span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyKey !== null}
                          onClick={() =>
                            void runSetupMutation(
                              `staff-${member.id}`,
                              `${member.name} ${member.isActive ? "deactivated" : "activated"}.`,
                              async (token) => {
                                await updateOrgStaffRequest(
                                  member.id,
                                  { isActive: !member.isActive },
                                  token
                                );
                              }
                            )
                          }
                          className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-white/80 hover:bg-white/10 disabled:opacity-50"
                        >
                          {member.isActive ? "Deactivate" : "Activate"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SurfaceCard>
  );

  return (
    <div className="space-y-6">
      {setupError && <StateNotice kind="error" title="Setup action failed" message={setupError} />}
      {setupSuccess && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs font-medium text-emerald-200"
        >
          {setupSuccess}
        </div>
      )}

      {mode === "services" && servicesCard}
      {mode === "staff" && staffCard}

      {mode === "all" && (
        <>
          {/* 1. Organization Profile */}
          <SurfaceCard>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
              <Building2 size={14} /> Organization Profile
            </div>
            <form onSubmit={handleSaveOrgProfile} className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-white/75">Organization Name</label>
                <input
                  type="text"
                  required
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="h-9 w-full rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-white/75">Business Type</label>
                <select
                  value={orgType}
                  onChange={(e) => setOrgType(e.target.value as BackendBusinessType)}
                  className="h-9 w-full rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
                >
                  {BUSINESS_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-white/75">Contact Phone</label>
                <input
                  type="tel"
                  required
                  value={orgPhone}
                  onChange={(e) => setOrgPhone(e.target.value)}
                  className="h-9 w-full rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-white/75">Address / Branch</label>
                <input
                  type="text"
                  value={orgAddress}
                  onChange={(e) => setOrgAddress(e.target.value)}
                  placeholder="e.g. Sector 4, Main Medical Wing"
                  className="h-9 w-full rounded-xl border border-white/12 bg-[#15151b] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between gap-3 sm:col-span-2">
                <span className="font-mono text-[11px] text-white/50">
                  Slug: {orgProfile?.slug} · Booking URL: /book?org={orgProfile?.slug}
                </span>
                <button
                  type="submit"
                  disabled={busyKey !== null}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#050505] hover:bg-white/90 disabled:opacity-60"
                >
                  {busyKey === "org" ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    <Save size={13} />
                  )}
                  Save Profile
                </button>
              </div>
            </form>
          </SurfaceCard>

          {/* 2. Services & Counters */}
          <div className="grid gap-6 lg:grid-cols-2">
            {servicesCard}

            <SurfaceCard>
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                <MonitorCheck size={14} /> Counters &amp; Staff Assignment ({counters.length})
              </div>
              <p className="mt-1 text-xs text-white/55">
                Create counters for your services and assign staff operators.
              </p>

              <form onSubmit={handleCreateCounter} className="mt-4 space-y-3 rounded-xl border border-white/10 bg-[#15151b] p-3.5">
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <input
                    type="text"
                    placeholder="Counter name (e.g. Room 101)"
                    value={cntName}
                    onChange={(e) => setCntName(e.target.value)}
                    className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-3 text-xs text-white sm:col-span-2 focus:border-indigo-400 focus:outline-none"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="No."
                    value={cntNumber}
                    onChange={(e) => setCntNumber(e.target.value)}
                    className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-3 text-xs text-white focus:border-indigo-400 focus:outline-none"
                  />
                </div>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <select
                    value={cntServiceId}
                    onChange={(e) => setCntServiceId(e.target.value)}
                    className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-2.5 text-xs text-white focus:border-indigo-400 focus:outline-none"
                  >
                    <option value="">Select service...</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={cntStaffId}
                    onChange={(e) => setCntStaffId(e.target.value)}
                    className="h-9 rounded-lg border border-white/12 bg-[#0e0e12] px-2.5 text-xs text-white focus:border-indigo-400 focus:outline-none"
                  >
                    <option value="">Unassigned staff</option>
                    {staffList
                      .filter((st) => st.isActive)
                      .map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name}
                        </option>
                      ))}
                  </select>
                  <button
                    type="submit"
                    disabled={busyKey !== null || services.length === 0}
                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-white px-3 text-xs font-semibold text-[#050505] hover:bg-white/90 disabled:opacity-50"
                  >
                    <Plus size={13} /> Add Counter
                  </button>
                </div>
              </form>

              <div className="mt-4 space-y-2">
                {counters.length === 0 ? (
                  <p className="text-xs text-white/50">No active counters yet. Create a service first, then add a counter.</p>
                ) : (
                  counters.map((cnt) => (
                    <div
                      key={cnt.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#15151b] px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white">
                          {cnt.name} (#{cnt.counterNumber})
                        </div>
                        <div className="text-[11px] text-white/55">
                          {cnt.service?.name ?? "Service"}
                        </div>
                      </div>
                      <select
                        aria-label={`Assign staff for ${cnt.name}`}
                        value={cnt.assignedStaff?.id ?? ""}
                        disabled={busyKey !== null}
                        onChange={(e) => {
                          const nextStaffId = e.target.value || null;
                          void runSetupMutation(
                            `assign-${cnt.id}`,
                            `Updated staff assignment for ${cnt.name}.`,
                            async (token) => {
                              await assignOrgCounterStaffRequest(cnt.id, nextStaffId, token);
                            }
                          );
                        }}
                        className="h-8 rounded-lg border border-white/12 bg-[#0e0e12] px-2.5 text-[11px] text-white focus:border-indigo-400 focus:outline-none"
                      >
                        <option value="">Unassigned</option>
                        {staffList
                          .filter((st) => st.isActive)
                          .map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.name}
                            </option>
                          ))}
                      </select>
                    </div>
                  ))
                )}
              </div>
            </SurfaceCard>
          </div>

          {/* 3. Team & Staff Management */}
          {staffCard}
        </>
      )}
    </div>
  );
}
