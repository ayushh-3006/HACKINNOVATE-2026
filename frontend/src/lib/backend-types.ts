import type { QueueToken, ServiceCategory, ServiceCounter, TokenStatus } from "@/lib/queue-mock";

export type BackendTokenStatus = "WAITING" | "CALLED" | "COMPLETED" | "SKIPPED";
export type BackendStaffRole = "ADMIN" | "STAFF";

export interface BackendStaffProfileDto {
  id: string;
  clerkUserId: string;
  name: string;
  email: string;
  role: BackendStaffRole;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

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

export interface BackendDashboardOverviewDto {
  dateRange: {
    from: string;
    to: string;
  };
  totalTokens: number;
  waitingTokens: number;
  servingTokens: number;
  completedTokens: number;
  skippedTokens: number;
  activeServices: number;
  activeCounters: number;
  activeStaff: number;
}

export interface BackendDashboardCounterSnapshotDto {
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
    status: BackendTokenStatus;
    calledAt: string | null;
  } | null;
  waitingTokens: number;
  completedTokens: number;
  skippedTokens: number;
  averageServiceMinutes: number;
}

export type BackendDashboardCounterDto = BackendDashboardCounterSnapshotDto;

export interface BackendDashboardCountersDto {
  dateRange: {
    from: string;
    to: string;
  };
  counters: BackendDashboardCounterSnapshotDto[];
}

export type BackendDashboardCountersResponseDto = BackendDashboardCountersDto;

export interface BackendRecentTokenItemDto {
  id: string;
  displayToken: string;
  customerName: string;
  status: BackendTokenStatus;
  serviceName: string;
  counterName: string;
  createdAt: string;
}

export type BackendRecentTokenDto = BackendRecentTokenItemDto;

export interface BackendDashboardRecentTokensDto {
  items: BackendRecentTokenItemDto[];
  pagination: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export type BackendRecentTokensResponseDto = BackendDashboardRecentTokensDto;

export interface BackendTokenHistoryEventDto {
  id: string;
  previousStatus: BackendTokenStatus | null;
  newStatus: BackendTokenStatus;
  createdAt: string;
  staffName: string | null;
}

export interface BackendTokenHistoryResponseDto {
  token: {
    id: string;
    displayToken: string;
    customerName: string;
    status: BackendTokenStatus;
    queueDate: string;
  };
  history: BackendTokenHistoryEventDto[];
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
    staffName: dto.assignedStaff?.name ?? "Unassigned",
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
