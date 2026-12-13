import { IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import {
  mapBackendCounter,
  mapBackendService,
  type BackendCounterDto,
  type BackendCounterQueueDto,
  type BackendServiceDto,
  type BackendTokenDto,
} from "@/lib/backend-types";
import { registerBookedToken } from "@/lib/live-queue-service";
import {
  APPOINTMENT_SLOTS,
  INITIAL_COUNTERS,
  SERVICES,
  createMockToken,
  type AppointmentSlot,
  type LaneType,
  type QueueToken,
  type ServiceCategory,
  type ServiceCounter,
} from "@/lib/queue-mock";

export type AppointmentPreference = "walk-in" | "appointment";

export interface BookingOptionsData {
  services: ServiceCategory[];
  counters: ServiceCounter[];
  slots: AppointmentSlot[];
  supportsAppointments: boolean;
  dataSource: "mock" | "api";
}

export interface ServiceCountersResult {
  service: ServiceCategory;
  counters: ServiceCounter[];
}

export interface CreateBookingRequest {
  serviceId: string;
  counterId: string;
  fullName: string;
  mobileNumber: string;
  appointmentPreference: AppointmentPreference;
  preferredSlotTime?: string;
  isPriority?: boolean;
  notes?: string;
}

export interface BookingConfirmation {
  tokenNumber: string;
  numericTokenNumber?: number;
  backendTokenId?: string;
  serviceName: string;
  counterName: string;
  desk: string;
  queuePosition: number | null;
  estimatedWaitMins: number | null;
  bookingStatus: "Confirmed · Waiting" | "Appointment Confirmed";
  appointmentPreference: AppointmentPreference;
  preferredSlotTime?: string;
  trackingUrl: string;
  fullName: string;
  mobileNumber: string;
  issuedAt: string;
}

/**
 * Loads available active services and counters from GET /api/services & GET /api/counters.
 */
export async function fetchBookingOptions(): Promise<BookingOptionsData> {
  if (IS_BACKEND_CONFIGURED) {
    const [rawServices, rawCounters] = await Promise.all([
      apiClient.get<BackendServiceDto[]>("/api/services"),
      apiClient.get<BackendCounterDto[]>("/api/counters"),
    ]);

    return {
      services: rawServices.map((s) => mapBackendService(s, rawCounters)),
      counters: rawCounters.map((c) => mapBackendCounter(c)),
      slots: [],
      supportsAppointments: false,
      dataSource: "api",
    };
  }

  return {
    services: SERVICES,
    counters: INITIAL_COUNTERS,
    slots: APPOINTMENT_SLOTS,
    supportsAppointments: true,
    dataSource: "mock",
  };
}

/**
 * Loads details for a selected service (GET /api/services/:id) and its counters
 * (GET /api/services/:serviceId/counters), enriched with live queue waiting counts.
 */
export async function fetchServiceCounters(
  serviceId: string
): Promise<ServiceCountersResult> {
  if (IS_BACKEND_CONFIGURED) {
    const [rawService, rawCounters] = await Promise.all([
      apiClient.get<BackendServiceDto>(`/api/services/${encodeURIComponent(serviceId)}`),
      apiClient.get<BackendCounterDto[]>(
        `/api/services/${encodeURIComponent(serviceId)}/counters`
      ),
    ]);

    const queueSnapshots = await Promise.all(
      rawCounters.map((counter) =>
        apiClient
          .get<BackendCounterQueueDto>(`/api/queue/${encodeURIComponent(counter.id)}`)
          .catch(() => null)
      )
    );

    const counters = rawCounters.map((counter, idx) =>
      mapBackendCounter(counter, queueSnapshots[idx] ?? undefined)
    );

    return {
      service: mapBackendService(rawService, rawCounters),
      counters,
    };
  }

  const service = SERVICES.find((s) => s.id === serviceId) ?? SERVICES[0];
  const counters = INITIAL_COUNTERS.filter(
    (c) => c.serviceId === service.id || service.activeCounters.includes(c.name)
  );
  return { service, counters };
}

/**
 * Submits POST /api/tokens ({ customerName, customerPhone, serviceId, counterId })
 * and fetches live position & wait time from GET /api/tokens/:id.
 */
export async function submitBooking(
  payload: CreateBookingRequest
): Promise<BookingConfirmation> {
  if (IS_BACKEND_CONFIGURED) {
    const created = await apiClient.post<BackendTokenDto>("/api/tokens", {
      customerName: payload.fullName,
      customerPhone: payload.mobileNumber,
      serviceId: payload.serviceId,
      counterId: payload.counterId,
    });

    const trackedDetails = await apiClient.get<BackendTokenDto>(
      `/api/tokens/${encodeURIComponent(created.id)}`
    );

    return {
      tokenNumber: created.displayToken,
      numericTokenNumber: created.tokenNumber,
      backendTokenId: created.id,
      serviceName: trackedDetails.service.name,
      counterName: trackedDetails.counter.name,
      desk: `Counter #${trackedDetails.counter.counterNumber}`,
      queuePosition: trackedDetails.queuePosition ?? null,
      estimatedWaitMins: trackedDetails.estimatedWaitMinutes ?? null,
      bookingStatus: "Confirmed · Waiting",
      appointmentPreference: "walk-in",
      trackingUrl: `/track/${created.id}`,
      fullName: trackedDetails.customerName,
      mobileNumber: payload.mobileNumber,
      issuedAt: new Date(created.createdAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
  }

  await new Promise((resolve) => setTimeout(resolve, 350));

  const lane: LaneType = payload.isPriority
    ? "priority"
    : payload.appointmentPreference === "appointment"
      ? "appointment"
      : "walk-in";

  const token: QueueToken = createMockToken({
    visitorName: payload.fullName,
    mobileNumber: payload.mobileNumber,
    serviceId: payload.serviceId,
    counterId: payload.counterId,
    lane,
    slotTime:
      payload.appointmentPreference === "appointment" ? payload.preferredSlotTime : undefined,
    notes: payload.notes,
  });

  const counter = INITIAL_COUNTERS.find((c) => c.id === token.counterId);
  registerBookedToken(token);

  return {
    tokenNumber: token.tokenId,
    serviceName: token.serviceName,
    counterName: token.counterName,
    desk: counter?.desk ?? token.counterName,
    queuePosition: token.position,
    estimatedWaitMins: token.estimatedWaitMins,
    bookingStatus:
      payload.appointmentPreference === "appointment"
        ? "Appointment Confirmed"
        : "Confirmed · Waiting",
    appointmentPreference: payload.appointmentPreference,
    preferredSlotTime: token.slotTime,
    trackingUrl: `/track/${token.tokenId}`,
    fullName: token.visitorName,
    mobileNumber: payload.mobileNumber,
    issuedAt: token.issuedAt,
  };
}
