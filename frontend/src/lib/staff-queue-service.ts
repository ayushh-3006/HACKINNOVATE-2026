import { IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import type {
  BackendCounterDto,
  BackendDashboardCountersResponseDto,
  BackendDashboardOverviewDto,
  BackendRecentTokensResponseDto,
  BackendServiceDto,
  BackendStaffProfileDto,
  BackendTokenDto,
  BackendTokenStatus,
} from "@/lib/backend-types";

export interface StaffProfileInfo {
  id?: string;
  name: string;
  role: string;
  initials: string;
}

export interface RecentTokensFilterQuery {
  page?: number;
  limit?: number;
  status?: BackendTokenStatus | "all";
  counterId?: string;
  serviceId?: string;
}

export interface StaffDashboardBundle {
  staffProfile: BackendStaffProfileDto;
  overview: BackendDashboardOverviewDto;
  countersSnapshot: BackendDashboardCountersResponseDto;
  recentTokens: BackendRecentTokensResponseDto;
  services: BackendServiceDto[];
}

export const DEFAULT_STAFF_PROFILE: StaffProfileInfo = {
  name: "Staff Member",
  role: "STAFF",
  initials: "SM",
};

export function formatStaffInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "QF";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export async function fetchStaffDashboardBundle(
  authToken: string,
  recentQuery: RecentTokensFilterQuery = {},
  dateRange?: { from?: string; to?: string }
): Promise<StaffDashboardBundle> {
  const rangeParams = new URLSearchParams();
  if (dateRange?.from) rangeParams.set("from", dateRange.from);
  if (dateRange?.to) rangeParams.set("to", dateRange.to);
  const rangeSuffix = rangeParams.toString() ? `?${rangeParams.toString()}` : "";

  const recentParams = new URLSearchParams();
  recentParams.set("page", String(recentQuery.page ?? 1));
  recentParams.set("limit", String(recentQuery.limit ?? 10));
  if (recentQuery.status && recentQuery.status !== "all") {
    recentParams.set("status", recentQuery.status);
  }
  if (recentQuery.counterId && recentQuery.counterId !== "all") {
    recentParams.set("counterId", recentQuery.counterId);
  }
  if (recentQuery.serviceId && recentQuery.serviceId !== "all") {
    recentParams.set("serviceId", recentQuery.serviceId);
  }

  const [staffProfile, overview, countersSnapshot, recentTokens, services] =
    await Promise.all([
      apiClient.get<BackendStaffProfileDto>("/api/staff/me", { token: authToken }),
      apiClient.get<BackendDashboardOverviewDto>(
        `/api/dashboard/overview${rangeSuffix}`,
        { token: authToken }
      ),
      apiClient.get<BackendDashboardCountersResponseDto>(
        `/api/dashboard/counters${rangeSuffix}`,
        { token: authToken }
      ),
      apiClient.get<BackendRecentTokensResponseDto>(
        `/api/dashboard/recent-tokens?${recentParams.toString()}`,
        { token: authToken }
      ),
      apiClient.get<BackendServiceDto[]>("/api/services"),
    ]);

  return {
    staffProfile,
    overview,
    countersSnapshot,
    recentTokens,
    services,
  };
}

export async function fetchRecentTokensPage(
  authToken: string,
  recentQuery: RecentTokensFilterQuery
): Promise<BackendRecentTokensResponseDto> {
  const recentParams = new URLSearchParams();
  recentParams.set("page", String(recentQuery.page ?? 1));
  recentParams.set("limit", String(recentQuery.limit ?? 10));
  if (recentQuery.status && recentQuery.status !== "all") {
    recentParams.set("status", recentQuery.status);
  }
  if (recentQuery.counterId && recentQuery.counterId !== "all") {
    recentParams.set("counterId", recentQuery.counterId);
  }
  if (recentQuery.serviceId && recentQuery.serviceId !== "all") {
    recentParams.set("serviceId", recentQuery.serviceId);
  }

  return apiClient.get<BackendRecentTokensResponseDto>(
    `/api/dashboard/recent-tokens?${recentParams.toString()}`,
    { token: authToken }
  );
}

export async function requestCallNextToken(
  counterId: string,
  authToken: string
): Promise<BackendTokenDto> {
  if (!IS_BACKEND_CONFIGURED) {
    throw new Error("Backend API URL is not configured.");
  }
  return apiClient.post<BackendTokenDto>(
    `/api/counters/${encodeURIComponent(counterId)}/call-next`,
    undefined,
    { token: authToken }
  );
}

export async function requestCompleteToken(
  tokenId: string,
  authToken: string
): Promise<BackendTokenDto> {
  if (!IS_BACKEND_CONFIGURED) {
    throw new Error("Backend API URL is not configured.");
  }
  return apiClient.post<BackendTokenDto>(
    `/api/tokens/${encodeURIComponent(tokenId)}/complete`,
    undefined,
    { token: authToken }
  );
}

export async function requestSkipToken(
  tokenId: string,
  authToken: string
): Promise<BackendTokenDto> {
  if (!IS_BACKEND_CONFIGURED) {
    throw new Error("Backend API URL is not configured.");
  }
  return apiClient.post<BackendTokenDto>(
    `/api/tokens/${encodeURIComponent(tokenId)}/skip`,
    undefined,
    { token: authToken }
  );
}

export async function requestToggleCounter(
  counterId: string,
  nextIsActive: boolean,
  authToken: string
): Promise<BackendCounterDto> {
  if (!IS_BACKEND_CONFIGURED) {
    throw new Error("Backend API URL is not configured.");
  }
  return apiClient.patch<BackendCounterDto>(
    `/api/counters/${encodeURIComponent(counterId)}/status`,
    { isActive: nextIsActive },
    { token: authToken }
  );
}
