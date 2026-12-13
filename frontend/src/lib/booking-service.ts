import { IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import {
  mapBackendCounter,
  mapBackendService,
  type BackendCounterDto,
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
  backendTokenId?: string;
  serviceName: string;
  counterName: string;
  desk: string;
  queuePosition: number;
  estimatedWaitMins: number;
  bookingStatus: "Confirmed · Waiting" | "Appointment Confirmed";
  appointmentPreference: AppointmentPreference;
  preferredSlotTime?: string;
  trackingUrl: string;
  fullName: string;
  mobileNumber: string;
  issuedAt: string;
}

/**
 * Loads available services and counters from GET /api/services & GET /api/counters
 * when NEXT_PUBLIC_API_URL is configured; otherwise returns mock data.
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
 * Submits POST /api/tokens when NEXT_PUBLIC_API_URL is configured:
 * { customerName, customerPhone, serviceId, counterId }.
 * Never generates fake success responses when an API request fails.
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

    const trackedDetails = await apiClient
      .get<BackendTokenDto>(`/api/tokens/${encodeURIComponent(created.id)}`)
      .catch(() => created);

    return {
      tokenNumber: created.displayToken,
      backendTokenId: created.id,
      serviceName: created.service.name,
      counterName: created.counter.name,
      desk: `Counter #${created.counter.counterNumber}`,
      queuePosition: trackedDetails.queuePosition ?? 1,
      estimatedWaitMins:
        trackedDetails.estimatedWaitMinutes ?? created.counter.averageServiceMinutes,
      bookingStatus: "Confirmed · Waiting",
      appointmentPreference: "walk-in",
      trackingUrl: `/track/${created.id}`,
      fullName: created.customerName,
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
