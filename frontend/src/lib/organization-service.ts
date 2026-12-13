import { IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import type {
  BackendBusinessType,
  BackendOrganizationProfileDto,
  BackendOrganizationSummaryDto,
  BackendStaffProfileDto,
} from "@/lib/backend-types";

export interface RegisterOrganizationPayload {
  name: string;
  slug?: string;
  businessType: BackendBusinessType;
  ownerName: string;
  businessEmail: string;
  contactPhone: string;
  address?: string | null;
}

export interface RegisterOrganizationResponse {
  organization: BackendOrganizationProfileDto;
  staff: BackendStaffProfileDto;
}

export interface UpdateOrganizationPayload {
  name?: string;
  businessType?: BackendBusinessType;
  ownerName?: string;
  businessEmail?: string;
  contactPhone?: string;
  address?: string | null;
}

export function slugifyOrganizationName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export async function fetchPublicOrganizations(
  params?: { businessType?: BackendBusinessType; search?: string },
  signal?: AbortSignal
): Promise<BackendOrganizationSummaryDto[]> {
  if (!IS_BACKEND_CONFIGURED) return [];

  const search = new URLSearchParams();
  if (params?.businessType) search.set("businessType", params.businessType);
  if (params?.search?.trim()) search.set("search", params.search.trim());
  const suffix = search.toString() ? `?${search.toString()}` : "";

  return apiClient.get<BackendOrganizationSummaryDto[]>(`/api/organizations${suffix}`, {
    signal,
  });
}

export async function fetchPublicOrganization(
  identifier: string,
  signal?: AbortSignal
): Promise<BackendOrganizationSummaryDto> {
  return apiClient.get<BackendOrganizationSummaryDto>(
    `/api/organizations/${encodeURIComponent(identifier)}`,
    { signal }
  );
}

export async function registerOrganizationRequest(
  payload: RegisterOrganizationPayload,
  authToken: string | null | undefined
): Promise<RegisterOrganizationResponse> {
  return apiClient.post<RegisterOrganizationResponse>("/api/organizations/register", payload, {
    token: authToken,
  });
}

export async function fetchMyOrganization(
  authToken: string | null | undefined
): Promise<BackendOrganizationProfileDto> {
  return apiClient.get<BackendOrganizationProfileDto>("/api/organizations/me", {
    token: authToken,
  });
}

export async function updateMyOrganization(
  payload: UpdateOrganizationPayload,
  authToken: string | null | undefined
): Promise<BackendOrganizationProfileDto> {
  return apiClient.patch<BackendOrganizationProfileDto>("/api/organizations/me", payload, {
    token: authToken,
  });
}
