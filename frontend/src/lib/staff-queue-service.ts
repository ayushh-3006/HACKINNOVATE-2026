import { IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import {
  mapBackendCounter,
  mapBackendTokenStatus,
  type BackendCounterDto,
  type BackendCounterQueueDto,
  type BackendTokenDto,
} from "@/lib/backend-types";
import {
  APPOINTMENT_SLOTS,
  INITIAL_COUNTERS,
  INITIAL_TOKENS,
  type AppointmentSlot,
  type QueueToken,
  type ServiceCounter,
} from "@/lib/queue-mock";

export interface StaffDashboardData {
  counters: ServiceCounter[];
  tokens: QueueToken[];
  slots: AppointmentSlot[];
  dataSource: "mock" | "api";
}

export interface StaffProfileInfo {
  name: string;
  role: string;
  initials: string;
}

export const DEFAULT_STAFF_PROFILE: StaffProfileInfo = {
  name: "Raghav Rao",
  role: "Counter Supervisor",
  initials: "RR",
};

/**
 * Loads staff dashboard counters & queue tokens.
 * Uses GET /api/counters + GET /api/queue/:counterId when NEXT_PUBLIC_API_URL is set.
 */
export async function fetchStaffDashboardData(): Promise<StaffDashboardData> {
  if (IS_BACKEND_CONFIGURED) {
    const rawCounters = await apiClient.get<BackendCounterDto[]>("/api/counters");
    const queueResults = await Promise.all(
      rawCounters.map((c) =>
        apiClient
          .get<BackendCounterQueueDto>(`/api/queue/${encodeURIComponent(c.id)}`)
          .catch(() => null)
      )
    );

    const counters: ServiceCounter[] = [];
    const tokens: QueueToken[] = [];

    rawCounters.forEach((rawCounter, idx) => {
      const q = queueResults[idx] ?? undefined;
      counters.push(mapBackendCounter(rawCounter, q));

      if (!q) return;

      if (q.calledToken) {
        tokens.push({
          tokenId: q.calledToken.displayToken,
          backendId: q.calledToken.id,
          visitorName: q.calledToken.customerName,
          serviceId: rawCounter.serviceId,
          serviceName: q.counter.service.name,
          lane: "walk-in",
          status: mapBackendTokenStatus(q.calledToken.status),
          counterId: rawCounter.id,
          counterName: rawCounter.name,
          position: 0,
          estimatedWaitMins: 0,
          issuedAt: new Date(q.calledToken.createdAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        });
      }

      q.waitingTokens.forEach((item, waitIdx) => {
        const position = waitIdx + 1;
        tokens.push({
          tokenId: item.displayToken,
          backendId: item.id,
          visitorName: item.customerName,
          serviceId: rawCounter.serviceId,
          serviceName: q.counter.service.name,
          lane: "walk-in",
          status: mapBackendTokenStatus(item.status),
          counterId: rawCounter.id,
          counterName: rawCounter.name,
          position,
          estimatedWaitMins: position * q.counter.averageServiceMinutes,
          issuedAt: new Date(item.createdAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        });
      });
    });

    return {
      counters,
      tokens,
      slots: [],
      dataSource: "api",
    };
  }

  await new Promise((resolve) => setTimeout(resolve, 250));
  return {
    counters: INITIAL_COUNTERS,
    tokens: INITIAL_TOKENS,
    slots: APPOINTMENT_SLOTS,
    dataSource: "mock",
  };
}

export async function requestCallNextToken(
  counterId: string,
  authToken?: string | null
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
  authToken?: string | null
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
  authToken?: string | null
): Promise<BackendTokenDto | null> {
  if (!IS_BACKEND_CONFIGURED) return null;
  return apiClient.post<BackendTokenDto>(
    `/api/tokens/${encodeURIComponent(tokenId)}/skip`,
    undefined,
    { token: authToken }
  );
}

export async function requestToggleCounter(
  counterId: string,
  nextIsActive: boolean,
  authToken?: string | null
): Promise<BackendCounterDto | null> {
  if (!IS_BACKEND_CONFIGURED) return null;
  return apiClient.patch<BackendCounterDto>(
    `/api/counters/${encodeURIComponent(counterId)}/status`,
    { isActive: nextIsActive },
    { token: authToken }
  );
}
