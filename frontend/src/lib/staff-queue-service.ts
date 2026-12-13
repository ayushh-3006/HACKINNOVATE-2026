import { IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import {
  BUSINESS_TYPE_LABELS,
  mapBackendTokenStatus,
  type BackendBusinessType,
  type BackendCounterDto,
  type BackendDashboardCounterSnapshotDto,
  type BackendDashboardCountersDto,
  type BackendDashboardOverviewDto,
  type BackendDashboardRecentTokensDto,
  type BackendServiceDto,
  type BackendStaffProfileDto,
  type BackendStaffRole,
  type BackendTokenDto,
  type BackendTokenStatus,
} from "@/lib/backend-types";
import {
  INITIAL_COUNTERS,
  INITIAL_TOKENS,
  SERVICES,
  type TokenStatus,
} from "@/lib/queue-mock";

export interface StaffProfileInfo {
  id?: string;
  organizationId?: string;
  name: string;
  email?: string;
  role: BackendStaffRole | string;
  initials: string;
  organization?: {
    id: string;
    name: string;
    slug: string;
    businessType: BackendBusinessType;
    businessTypeLabel: string;
    isActive: boolean;
  };
}

export interface StaffDashboardOverview {
  dateRange: { from: string; to: string };
  totalTokens: number;
  waitingTokens: number;
  servingTokens: number;
  completedTokens: number;
  skippedTokens: number;
  activeServices: number;
  activeCounters: number;
  activeStaff: number;
}

export interface StaffCounterSnapshot {
  counterId: string;
  counterName: string;
  counterNumber: number;
  serviceName: string;
  assignedStaffName: string | null;
  currentCalledToken: {
    id: string;
    tokenNumber: number;
    displayToken: string;
    customerName: string;
    status: TokenStatus;
    calledAt: string | null;
  } | null;
  waitingTokens: number;
  completedTokens: number;
  skippedTokens: number;
  averageServiceMinutes: number;
  isActive: boolean;
}

export interface StaffRecentTokenItem {
  id: string;
  displayToken: string;
  customerName: string;
  status: TokenStatus;
  backendStatus: BackendTokenStatus;
  serviceName: string;
  counterName: string;
  createdAt: string;
}

export interface StaffRecentTokensPage {
  items: StaffRecentTokenItem[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface StaffServiceOption {
  id: string;
  name: string;
}

export interface RecentTokensFilterParams {
  page?: number;
  limit?: number;
  status?: BackendTokenStatus | "ALL";
  counterId?: string;
  serviceId?: string;
}

export interface StaffDashboardBundle {
  staffProfile: StaffProfileInfo | null;
  overview: StaffDashboardOverview;
  counters: StaffCounterSnapshot[];
  recentTokens: StaffRecentTokensPage;
  services: StaffServiceOption[];
  dataSource: "api" | "mock";
}

export const DEFAULT_STAFF_PROFILE: StaffProfileInfo = {
  name: "Staff Member",
  role: "STAFF",
  initials: "SM",
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const formatStaffInitials = getInitials;

function mapCounterSnapshot(dto: BackendDashboardCounterSnapshotDto): StaffCounterSnapshot {
  return {
    counterId: dto.counterId,
    counterName: dto.counterName,
    counterNumber: dto.counterNumber,
    serviceName: dto.serviceName,
    assignedStaffName: dto.assignedStaffName,
    currentCalledToken: dto.currentCalledToken
      ? {
          ...dto.currentCalledToken,
          status: mapBackendTokenStatus(dto.currentCalledToken.status),
        }
      : null,
    waitingTokens: dto.waitingTokens,
    completedTokens: dto.completedTokens,
    skippedTokens: dto.skippedTokens,
    averageServiceMinutes: dto.averageServiceMinutes,
    isActive: true,
  };
}

function buildRecentTokensQueryString(params: RecentTokensFilterParams): string {
  const search = new URLSearchParams();
  search.set("page", String(params.page ?? 1));
  search.set("limit", String(params.limit ?? 10));
  if (params.status && params.status !== "ALL") search.set("status", params.status);
  if (params.counterId && params.counterId !== "all") search.set("counterId", params.counterId);
  if (params.serviceId && params.serviceId !== "all") search.set("serviceId", params.serviceId);
  return `?${search.toString()}`;
}

export async function fetchStaffProfile(
  authToken: string | null | undefined
): Promise<StaffProfileInfo | null> {
  if (!IS_BACKEND_CONFIGURED) {
    return {
      name: "Raghav Rao",
      role: "STAFF",
      initials: "RR",
    };
  }

  const dto = await apiClient.get<BackendStaffProfileDto>("/api/staff/me", {
    token: authToken,
  });

  return {
    id: dto.id,
    organizationId: dto.organizationId,
    name: dto.name,
    email: dto.email,
    role: dto.role,
    initials: getInitials(dto.name),
    organization: dto.organization
      ? {
          id: dto.organization.id,
          name: dto.organization.name,
          slug: dto.organization.slug,
          businessType: dto.organization.businessType,
          businessTypeLabel: BUSINESS_TYPE_LABELS[dto.organization.businessType],
          isActive: dto.organization.isActive,
        }
      : undefined,
  };
}

export async function fetchRecentTokensPage(
  params: RecentTokensFilterParams,
  authToken: string | null | undefined
): Promise<StaffRecentTokensPage> {
  if (IS_BACKEND_CONFIGURED) {
    const qs = buildRecentTokensQueryString(params);
    const dto = await apiClient.get<BackendDashboardRecentTokensDto>(
      `/api/dashboard/recent-tokens${qs}`,
      { token: authToken }
    );

    return {
      items: dto.items.map((item) => ({
        id: item.id,
        displayToken: item.displayToken,
        customerName: item.customerName,
        status: mapBackendTokenStatus(item.status),
        backendStatus: item.status,
        serviceName: item.serviceName,
        counterName: item.counterName,
        createdAt: item.createdAt,
      })),
      pagination: dto.pagination,
    };
  }

  const mapped: StaffRecentTokenItem[] = INITIAL_TOKENS.map((t) => {
    const backendStatus: BackendTokenStatus =
      t.status === "called" || t.status === "serving"
        ? "CALLED"
        : t.status === "completed"
          ? "COMPLETED"
          : t.status === "skipped" || t.status === "cancelled"
            ? "SKIPPED"
            : "WAITING";

    return {
      id: t.tokenId,
      displayToken: t.tokenId,
      customerName: t.visitorName,
      status: mapBackendTokenStatus(backendStatus),
      backendStatus,
      serviceName: t.serviceName,
      counterName: t.counterName,
      createdAt: new Date().toISOString(),
    };
  });

  const filtered = mapped.filter((item) => {
    if (params.status && params.status !== "ALL" && item.backendStatus !== params.status) {
      return false;
    }
    if (params.counterId && params.counterId !== "all") {
      const counter = INITIAL_COUNTERS.find((c) => c.id === params.counterId);
      if (counter && item.counterName !== counter.name) return false;
    }
    if (params.serviceId && params.serviceId !== "all") {
      const service = SERVICES.find((s) => s.id === params.serviceId);
      if (service && item.serviceName !== service.name) return false;
    }
    return true;
  });

  const limit = params.limit ?? 10;
  const page = params.page ?? 1;
  const totalItems = filtered.length;
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / limit);
  const start = (page - 1) * limit;

  return {
    items: filtered.slice(start, start + limit),
    pagination: { page, limit, totalItems, totalPages },
  };
}

export async function fetchStaffDashboardBundle(
  filters: RecentTokensFilterParams,
  authToken: string | null | undefined,
  dateRange?: { from?: string; to?: string }
): Promise<StaffDashboardBundle> {
  if (IS_BACKEND_CONFIGURED) {
    const rangeParams = new URLSearchParams();
    if (dateRange?.from) rangeParams.set("from", dateRange.from);
    if (dateRange?.to) rangeParams.set("to", dateRange.to);
    const rangeSuffix = rangeParams.toString() ? `?${rangeParams.toString()}` : "";

    const [staffProfile, overviewDto, countersDto, recentTokens] =
      await Promise.all([
        fetchStaffProfile(authToken),
        apiClient.get<BackendDashboardOverviewDto>(
          `/api/dashboard/overview${rangeSuffix}`,
          { token: authToken }
        ),
        apiClient.get<BackendDashboardCountersDto>(
          `/api/dashboard/counters${rangeSuffix}`,
          { token: authToken }
        ),
        fetchRecentTokensPage(filters, authToken),
      ]);

    const servicesDto = staffProfile?.organizationId
      ? await apiClient
          .get<BackendServiceDto[]>(
            `/api/services?organizationId=${encodeURIComponent(staffProfile.organizationId)}`
          )
          .catch(() => [])
      : [];

    return {
      staffProfile,
      overview: overviewDto,
      counters: countersDto.counters.map(mapCounterSnapshot),
      recentTokens,
      services: servicesDto.map((s) => ({ id: s.id, name: s.name })),
      dataSource: "api",
    };
  }

  await new Promise((resolve) => setTimeout(resolve, 250));
  const today = new Date().toISOString().slice(0, 10);
  const recentTokens = await fetchRecentTokensPage(filters, null);

  return {
    staffProfile: {
      name: "Raghav Rao",
      role: "STAFF",
      initials: "RR",
    },
    overview: {
      dateRange: { from: today, to: today },
      totalTokens: INITIAL_TOKENS.length,
      waitingTokens: INITIAL_TOKENS.filter((t) => t.status === "waiting" || t.status === "next")
        .length,
      servingTokens: INITIAL_TOKENS.filter(
        (t) => t.status === "called" || t.status === "serving"
      ).length,
      completedTokens: INITIAL_TOKENS.filter((t) => t.status === "completed").length,
      skippedTokens: INITIAL_TOKENS.filter((t) => t.status === "skipped").length,
      activeServices: SERVICES.length,
      activeCounters: INITIAL_COUNTERS.filter((c) => c.status === "active").length,
      activeStaff: 4,
    },
    counters: INITIAL_COUNTERS.map((c, idx) => {
      const serving = INITIAL_TOKENS.find(
        (t) => t.counterId === c.id && (t.status === "serving" || t.status === "called")
      );
      return {
        counterId: c.id,
        counterName: c.name,
        counterNumber: idx + 1,
        serviceName: c.serviceName,
        assignedStaffName: c.staffName,
        currentCalledToken: serving
          ? {
              id: serving.tokenId,
              tokenNumber: idx + 101,
              displayToken: serving.tokenId,
              customerName: serving.visitorName,
              status: "called",
              calledAt: new Date().toISOString(),
            }
          : null,
        waitingTokens: c.waitingCount,
        completedTokens: c.servedToday,
        skippedTokens: 0,
        averageServiceMinutes: c.avgServiceMins,
        isActive: c.status === "active",
      };
    }),
    recentTokens,
    services: SERVICES.map((s) => ({ id: s.id, name: s.name })),
    dataSource: "mock",
  };
}

export async function requestCallNextToken(
  counterId: string,
  authToken: string | null | undefined
): Promise<BackendTokenDto | null> {
  if (!IS_BACKEND_CONFIGURED) return null;
  return apiClient.post<BackendTokenDto>(
    `/api/counters/${encodeURIComponent(counterId)}/call-next`,
    undefined,
    { token: authToken }
  );
}

export async function requestCompleteToken(
  tokenId: string,
  authToken: string | null | undefined
): Promise<BackendTokenDto | null> {
  if (!IS_BACKEND_CONFIGURED) return null;
  return apiClient.post<BackendTokenDto>(
    `/api/tokens/${encodeURIComponent(tokenId)}/complete`,
    undefined,
    { token: authToken }
  );
}

export async function requestSkipToken(
  tokenId: string,
  authToken: string | null | undefined
): Promise<BackendTokenDto | null> {
  if (!IS_BACKEND_CONFIGURED) return null;
  return apiClient.post<BackendTokenDto>(
    `/api/tokens/${encodeURIComponent(tokenId)}/skip`,
    undefined,
    { token: authToken }
  );
}

export async function requestCancelToken(
  tokenId: string,
  authToken: string | null | undefined
): Promise<BackendTokenDto | null> {
  if (!IS_BACKEND_CONFIGURED) return null;
  return apiClient.post<BackendTokenDto>(
    `/api/tokens/${encodeURIComponent(tokenId)}/cancel`,
    {},
    { token: authToken }
  );
}

export async function requestUpdateCounterStatus(
  counterId: string,
  isActive: boolean,
  authToken: string | null | undefined
): Promise<BackendCounterDto | null> {
  if (!IS_BACKEND_CONFIGURED) return null;
  return apiClient.patch<BackendCounterDto>(
    `/api/counters/${encodeURIComponent(counterId)}/status`,
    { isActive },
    { token: authToken }
  );
}

export const requestToggleCounter = requestUpdateCounterStatus;

export async function fetchOrgSetupResources(
  organizationId: string,
  authToken: string
): Promise<{
  services: BackendServiceDto[];
  counters: BackendCounterDto[];
  staff: BackendStaffProfileDto[];
}> {
  const orgQuery = `?organizationId=${encodeURIComponent(organizationId)}`;
  const [services, counters, staff] = await Promise.all([
    apiClient.get<BackendServiceDto[]>(`/api/services${orgQuery}`),
    apiClient.get<BackendCounterDto[]>(`/api/counters${orgQuery}`),
    apiClient.get<BackendStaffProfileDto[]>("/api/staff", { token: authToken }),
  ]);

  return { services, counters, staff };
}

export async function createOrgServiceRequest(
  payload: { name: string; description?: string | null; estimatedServiceMinutes: number },
  authToken: string
): Promise<BackendServiceDto> {
  return apiClient.post<BackendServiceDto>("/api/services", payload, { token: authToken });
}

export async function updateOrgServiceRequest(
  serviceId: string,
  payload: { name?: string; description?: string | null; estimatedServiceMinutes?: number },
  authToken: string
): Promise<BackendServiceDto> {
  return apiClient.patch<BackendServiceDto>(
    `/api/services/${encodeURIComponent(serviceId)}`,
    payload,
    { token: authToken }
  );
}

export async function updateOrgServiceStatusRequest(
  serviceId: string,
  isActive: boolean,
  authToken: string
): Promise<BackendServiceDto> {
  return apiClient.patch<BackendServiceDto>(
    `/api/services/${encodeURIComponent(serviceId)}/status`,
    { isActive },
    { token: authToken }
  );
}

export async function createOrgCounterRequest(
  payload: {
    name: string;
    counterNumber: number;
    serviceId: string;
    assignedStaffId?: string | null;
    averageServiceMinutes?: number;
  },
  authToken: string
): Promise<BackendCounterDto> {
  return apiClient.post<BackendCounterDto>("/api/counters", payload, { token: authToken });
}

export async function assignOrgCounterStaffRequest(
  counterId: string,
  assignedStaffId: string | null,
  authToken: string
): Promise<BackendCounterDto> {
  return apiClient.patch<BackendCounterDto>(
    `/api/counters/${encodeURIComponent(counterId)}/assign-staff`,
    { assignedStaffId },
    { token: authToken }
  );
}

export async function createOrgStaffRequest(
  payload: {
    name: string;
    email: string;
    role: BackendStaffRole;
    clerkUserId?: string | null;
  },
  authToken: string
): Promise<BackendStaffProfileDto> {
  return apiClient.post<BackendStaffProfileDto>("/api/staff", payload, { token: authToken });
}

export async function updateOrgStaffRequest(
  staffId: string,
  payload: {
    name?: string;
    email?: string;
    role?: BackendStaffRole;
    isActive?: boolean;
  },
  authToken: string
): Promise<BackendStaffProfileDto> {
  return apiClient.patch<BackendStaffProfileDto>(
    `/api/staff/${encodeURIComponent(staffId)}`,
    payload,
    { token: authToken }
  );
}
