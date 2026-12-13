import { IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import {
  BUSINESS_TYPE_LABELS,
  mapBackendCounter,
  mapBackendService,
  type BackendCounterDto,
  type BackendCounterQueueDto,
  type BackendOrganizationSummaryDto,
  type BackendServiceDto,
  type BackendTokenDto,
} from "@/lib/backend-types";
import { registerBookedToken } from "@/lib/live-queue-service";
import { fetchPublicOrganizations } from "@/lib/organization-service";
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
  organizations: BackendOrganizationSummaryDto[];
  selectedOrganization: BackendOrganizationSummaryDto | null;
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
  organizationId?: string;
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
  organizationName?: string;
  organizationSlug?: string;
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
 * Loads active organizations from GET /api/organizations, then fetches active services
 * and counters strictly scoped to the selected organization.
 */
export async function fetchBookingOptions(params?: {
  organizationId?: string;
  orgSlug?: string;
}): Promise<BookingOptionsData> {
  if (IS_BACKEND_CONFIGURED) {
    const organizations = await fetchPublicOrganizations();

    const selectedOrganization =
      organizations.find(
        (org) =>
          (params?.organizationId && org.id === params.organizationId) ||
          (params?.orgSlug && org.slug === params.orgSlug.toLowerCase())
      ) ??
      organizations[0] ??
      null;

    if (!selectedOrganization) {
      return {
        organizations: [],
        selectedOrganization: null,
        services: [],
        counters: [],
        slots: [],
        supportsAppointments: false,
        dataSource: "api",
      };
    }

    const orgQuery = `?organizationId=${encodeURIComponent(selectedOrganization.id)}`;
    const [rawServices, rawCounters] = await Promise.all([
      apiClient.get<BackendServiceDto[]>(`/api/services${orgQuery}`),
      apiClient.get<BackendCounterDto[]>(`/api/counters${orgQuery}`),
    ]);

    return {
      organizations,
      selectedOrganization,
      services: rawServices.map((s) => mapBackendService(s, rawCounters)),
      counters: rawCounters.map((c) => mapBackendCounter(c)),
      slots: [],
      supportsAppointments: false,
      dataSource: "api",
    };
  }

  return {
    organizations: [],
    selectedOrganization: null,
    services: SERVICES,
    counters: INITIAL_COUNTERS,
    slots: APPOINTMENT_SLOTS,
    supportsAppointments: true,
    dataSource: "mock",
  };
}

/**
 * Loads details for a selected service (GET /api/services/:id) and its counters
 * (GET /api/services/:serviceId/counters), scoped by organizationId when available.
 */
export async function fetchServiceCounters(
  serviceId: string,
  organizationId?: string
): Promise<ServiceCountersResult> {
  if (IS_BACKEND_CONFIGURED) {
    const orgQuery = organizationId
      ? `?organizationId=${encodeURIComponent(organizationId)}`
      : "";
    const [rawService, rawCounters] = await Promise.all([
      apiClient.get<BackendServiceDto>(
        `/api/services/${encodeURIComponent(serviceId)}${orgQuery}`
      ),
      apiClient.get<BackendCounterDto[]>(
        `/api/services/${encodeURIComponent(serviceId)}/counters${orgQuery}`
      ),
    ]);

    const queueSnapshots = await Promise.all(
      rawCounters.map((counter) =>
        apiClient
          .get<BackendCounterQueueDto>(
            `/api/queue/${encodeURIComponent(counter.id)}${orgQuery}`
          )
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
 * Submits POST /api/tokens ({ organizationId, customerName, customerPhone, serviceId, counterId })
 * and fetches live position & wait time from GET /api/tokens/:id.
 */
export async function submitBooking(
  payload: CreateBookingRequest
): Promise<BookingConfirmation> {
  if (IS_BACKEND_CONFIGURED) {
    const created = await apiClient.post<BackendTokenDto>("/api/tokens", {
      ...(payload.organizationId ? { organizationId: payload.organizationId } : {}),
      customerName: payload.fullName,
      customerPhone: payload.mobileNumber,
      serviceId: payload.serviceId,
      counterId: payload.counterId,
    });

    const orgQuery = payload.organizationId
      ? `?organizationId=${encodeURIComponent(payload.organizationId)}`
      : "";
    const trackedDetails = await apiClient.get<BackendTokenDto>(
      `/api/tokens/${encodeURIComponent(created.id)}${orgQuery}`
    );

    return {
      tokenNumber: created.displayToken,
      numericTokenNumber: created.tokenNumber,
      backendTokenId: created.id,
      organizationName: trackedDetails.organization?.name
        ? `${trackedDetails.organization.name} (${BUSINESS_TYPE_LABELS[trackedDetails.organization.businessType]})`
        : undefined,
      organizationSlug: trackedDetails.organization?.slug,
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
