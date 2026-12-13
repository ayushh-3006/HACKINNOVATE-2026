import { ApiError, IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import {
  mapBackendTokenStatus,
  type BackendCounterQueueDto,
  type BackendTokenDto,
  type BackendTokenHistoryEventDto,
  type BackendTokenHistoryResponseDto,
  type BackendTokenStatus,
} from "@/lib/backend-types";
import type { TokenStatus } from "@/lib/queue-mock";

export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface LiveTrackedToken {
  id: string;
  displayToken: string;
  customerName: string;
  status: TokenStatus;
  backendStatus: BackendTokenStatus;
  queueDate: string;
  queuePosition: number | null;
  estimatedWaitMinutes: number | null;
  serviceId: string;
  serviceName: string;
  counterId: string;
  counterName: string;
  counterNumber: number;
  currentCalledDisplayToken: string | null;
  calledAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface TokenHistoryState {
  status: "idle" | "loading" | "loaded" | "restricted" | "error";
  events: BackendTokenHistoryEventDto[];
  message?: string;
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export async function fetchLiveTrackedToken(
  tokenUuid: string
): Promise<LiveTrackedToken> {
  if (!IS_BACKEND_CONFIGURED) {
    throw new ApiError("Backend URL is not configured.", 503, "API_NOT_CONFIGURED");
  }

  const cleaned = tokenUuid.trim();
  if (!isValidUuid(cleaned)) {
    throw new ApiError(
      "Invalid token UUID. Live tracking requires the UUID from your booking confirmation (display tokens like C2-001 cannot be queried directly).",
      400,
      "INVALID_TOKEN_UUID"
    );
  }

  const dto = await apiClient.get<BackendTokenDto>(
    `/api/tokens/${encodeURIComponent(cleaned)}`
  );

  let currentCalledDisplayToken: string | null = null;
  if (dto.status === "WAITING" || dto.status === "CALLED") {
    const queue = await apiClient
      .get<BackendCounterQueueDto>(`/api/queue/${encodeURIComponent(dto.counter.id)}`)
      .catch(() => null);
    currentCalledDisplayToken = queue?.calledToken?.displayToken ?? null;
  }

  return {
    id: dto.id,
    displayToken: dto.displayToken,
    customerName: dto.customerName,
    status: mapBackendTokenStatus(dto.status),
    backendStatus: dto.status,
    queueDate: dto.queueDate,
    queuePosition: dto.queuePosition ?? null,
    estimatedWaitMinutes: dto.estimatedWaitMinutes ?? null,
    serviceId: dto.service.id,
    serviceName: dto.service.name,
    counterId: dto.counter.id,
    counterName: dto.counter.name,
    counterNumber: dto.counter.counterNumber,
    currentCalledDisplayToken,
    calledAt: dto.calledAt ?? null,
    completedAt: dto.completedAt ?? null,
    createdAt: dto.createdAt,
  };
}

export async function fetchLiveTokenHistory(
  tokenUuid: string,
  authToken: string | null | undefined
): Promise<TokenHistoryState> {
  if (!IS_BACKEND_CONFIGURED) {
    return { status: "idle", events: [] };
  }

  if (!authToken) {
    return {
      status: "restricted",
      events: [],
      message:
        "Detailed token event history is restricted to authorized staff accounts.",
    };
  }

  try {
    const dto = await apiClient.get<BackendTokenHistoryResponseDto>(
      `/api/tokens/${encodeURIComponent(tokenUuid.trim())}/history`,
      { token: authToken }
    );
    return {
      status: "loaded",
      events: dto.history,
    };
  } catch (err: unknown) {
    if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
      return {
        status: "restricted",
        events: [],
        message:
          "Detailed token event history is restricted to authorized staff accounts.",
      };
    }
    return {
      status: "error",
      events: [],
      message:
        err instanceof Error
          ? err.message
          : "Unable to load token event history right now.",
    };
  }
}
