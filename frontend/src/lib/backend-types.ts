import type { QueueToken, ServiceCategory, ServiceCounter, TokenStatus } from "@/lib/queue-mock";

export type BackendTokenStatus = "WAITING" | "CALLED" | "COMPLETED" | "SKIPPED";

export interface BackendServiceDto {
  id: string;
  name: string;
  description: string | null;
  estimatedServiceMinutes: number;
  isActive: boolean;
}

export interface BackendCounterDto {
  id: string;
  name: string;
  counterNumber: number;
  serviceId: string;
  averageServiceMinutes: number;
  isActive: boolean;
  service?: {
    id: string;
    name: string;
    estimatedServiceMinutes: number;
    isActive: boolean;
  };
  assignedStaff?: {
    id: string;
    name: string;
    email: string;
    role: string;
    isActive: boolean;
  } | null;
}

export interface BackendTokenDto {
  id: string;
  tokenNumber: number;
  displayToken: string;
  customerName: string;
  status: BackendTokenStatus;
  queueDate: string;
  calledAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  service: {
    id: string;
    name: string;
    estimatedServiceMinutes: number;
  };
  counter: {
    id: string;
    name: string;
    counterNumber: number;
    averageServiceMinutes: number;
  };
  queuePosition?: number | null;
  estimatedWaitMinutes?: number | null;
}

export interface BackendQueueItemDto {
  id: string;
  tokenNumber: number;
  displayToken: string;
  customerName: string;
  status: BackendTokenStatus;
  calledAt: string | null;
  createdAt: string;
}

export interface BackendCounterQueueDto {
  queueDate: string;
  counter: {
    id: string;
    name: string;
    counterNumber: number;
    averageServiceMinutes: number;
    isActive: boolean;
    service: {
      id: string;
      name: string;
      estimatedServiceMinutes: number;
    };
  };
  calledToken: BackendQueueItemDto | null;
  totalWaiting: number;
  waitingTokens: BackendQueueItemDto[];
}

export function mapBackendTokenStatus(status: BackendTokenStatus): TokenStatus {
  switch (status) {
    case "CALLED":
      return "called";
    case "COMPLETED":
      return "completed";
    case "SKIPPED":
      return "skipped";
    default:
      return "waiting";
  }
}

export function mapBackendService(
  dto: BackendServiceDto,
  counters: BackendCounterDto[]
): ServiceCategory {
  const matchingCounters = counters
    .filter((c) => c.serviceId === dto.id && c.isActive)
    .map((c) => c.name);

  return {
    id: dto.id,
    name: dto.name,
    prefix: dto.name.slice(0, 1).toUpperCase() || "T",
    avgMinutes: dto.estimatedServiceMinutes,
    activeCounters: matchingCounters,
    description: dto.description || "Digital queue service counter.",
  };
}

export function mapBackendCounter(
  dto: BackendCounterDto,
  queue?: BackendCounterQueueDto
): ServiceCounter {
  return {
    id: dto.id,
    name: dto.name,
    desk: `Counter #${dto.counterNumber} · ${dto.service?.name ?? "Service"}`,
    staffName: dto.assignedStaff?.name ?? "Staff Assigned",
    serviceId: dto.serviceId,
    serviceName: dto.service?.name ?? "Service",
    status: dto.isActive ? "active" : "paused",
    currentTokenId: queue?.calledToken?.displayToken ?? null,
    waitingCount: queue?.totalWaiting ?? 0,
    servedToday: 0,
    avgServiceMins: dto.averageServiceMinutes,
  };
}

export function mapBackendTokenToQueueToken(dto: BackendTokenDto): QueueToken {
  return {
    tokenId: dto.displayToken,
    backendId: dto.id,
    visitorName: dto.customerName,
    serviceId: dto.service.id,
    serviceName: dto.service.name,
    lane: "walk-in",
    status: mapBackendTokenStatus(dto.status),
    counterId: dto.counter.id,
    counterName: dto.counter.name,
    position: dto.queuePosition ?? 0,
    estimatedWaitMins: dto.estimatedWaitMinutes ?? 0,
    issuedAt: new Date(dto.createdAt).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}
