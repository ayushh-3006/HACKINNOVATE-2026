export type TokenStatus =
  | "waiting"
  | "called"
  | "next"
  | "serving"
  | "completed"
  | "skipped"
  | "cancelled";
export type LaneType = "appointment" | "walk-in" | "priority";
export type CounterStatus = "active" | "paused";

export interface ServiceCategory {
  id: string;
  name: string;
  prefix: string;
  avgMinutes: number;
  activeCounters: string[];
  description: string;
}

export interface ServiceCounter {
  id: string;
  name: string;
  desk: string;
  staffName: string;
  serviceId: string;
  serviceName: string;
  status: CounterStatus;
  currentTokenId: string | null;
  waitingCount: number;
  servedToday: number;
  avgServiceMins: number;
  pauseNote?: string;
}

export interface QueueToken {
  tokenId: string;
  backendId?: string;
  visitorName: string;
  mobileNumber?: string;
  serviceId: string;
  serviceName: string;
  lane: LaneType;
  status: TokenStatus;
  counterId: string;
  counterName: string;
  position: number;
  estimatedWaitMins: number;
  slotTime?: string;
  issuedAt: string;
  notes?: string;
}

export interface AppointmentSlot {
  id: string;
  time: string;
  remaining: number;
  counterName: string;
}

export interface ServiceHistoryItem {
  tokenNumber: string;
  serviceName: string;
  date: string;
  finalStatus: "completed" | "skipped" | "cancelled";
}

export const ORGANIZATION_INFO = {
  name: "QueueFlow Service Hub",
  branch: "Central Branch · Sector 4",
  hours: "Mon–Sat · 9:00 AM – 6:00 PM",
};

export const SERVICES: ServiceCategory[] = [
  {
    id: "banking",
    name: "Banking Services",
    prefix: "A",
    avgMinutes: 4,
    activeCounters: ["Counter 1", "Counter 2"],
    description: "Account services, deposits, passbook updates, and teller assistance.",
  },
  {
    id: "support",
    name: "Customer Support",
    prefix: "B",
    avgMinutes: 5,
    activeCounters: ["Counter 3"],
    description: "Service requests, account resolution, and guided support.",
  },
  {
    id: "verification",
    name: "Document Verification",
    prefix: "C",
    avgMinutes: 6,
    activeCounters: ["Counter 4"],
    description: "KYC checks, certificate attestation, and document review.",
  },
  {
    id: "enquiry",
    name: "General Enquiry",
    prefix: "P",
    avgMinutes: 3,
    activeCounters: ["Counter 2", "Counter 3"],
    description: "Quick information desk, form guidance, and status enquiries.",
  },
];

export const APPOINTMENT_SLOTS: AppointmentSlot[] = [
  { id: "slot-1030", time: "10:30 AM", remaining: 2, counterName: "Counter 2" },
  { id: "slot-1100", time: "11:00 AM", remaining: 4, counterName: "Counter 2" },
  { id: "slot-1130", time: "11:30 AM", remaining: 3, counterName: "Counter 3" },
  { id: "slot-1200", time: "12:00 PM", remaining: 5, counterName: "Counter 3" },
  { id: "slot-1430", time: "02:30 PM", remaining: 6, counterName: "Counter 4" },
  { id: "slot-1500", time: "03:00 PM", remaining: 0, counterName: "Counter 4" },
];

export const INITIAL_COUNTERS: ServiceCounter[] = [
  {
    id: "c1",
    name: "Counter 1",
    desk: "Desk A · Banking Teller",
    staffName: "Meera Nair",
    serviceId: "banking",
    serviceName: "Banking Services",
    status: "paused",
    currentTokenId: null,
    waitingCount: 0,
    servedToday: 19,
    avgServiceMins: 4,
    pauseNote: "Resumes at 10:45 AM · Banking visitors routed to Counter 2",
  },
  {
    id: "c2",
    name: "Counter 2",
    desk: "Desk B · Banking & Enquiry",
    staffName: "Raghav Rao",
    serviceId: "banking",
    serviceName: "Banking Services",
    status: "active",
    currentTokenId: "A-102",
    waitingCount: 3,
    servedToday: 14,
    avgServiceMins: 4,
  },
  {
    id: "c3",
    name: "Counter 3",
    desk: "Desk C · Support & Enquiry",
    staffName: "Karan Verma",
    serviceId: "support",
    serviceName: "Customer Support",
    status: "active",
    currentTokenId: "B-204",
    waitingCount: 2,
    servedToday: 16,
    avgServiceMins: 5,
  },
  {
    id: "c4",
    name: "Counter 4",
    desk: "Desk D · Verification",
    staffName: "Priya Deshmukh",
    serviceId: "verification",
    serviceName: "Document Verification",
    status: "active",
    currentTokenId: "C-301",
    waitingCount: 1,
    servedToday: 11,
    avgServiceMins: 6,
  },
];

export const INITIAL_TOKENS: QueueToken[] = [
  {
    tokenId: "A-102",
    visitorName: "Rohan Mehta",
    serviceId: "banking",
    serviceName: "Banking Services",
    lane: "appointment",
    status: "serving",
    counterId: "c2",
    counterName: "Counter 2",
    position: 0,
    estimatedWaitMins: 0,
    slotTime: "10:15 AM",
    issuedAt: "10:02 AM",
  },
  {
    tokenId: "B-204",
    visitorName: "Arjun Joshi",
    serviceId: "support",
    serviceName: "Customer Support",
    lane: "appointment",
    status: "serving",
    counterId: "c3",
    counterName: "Counter 3",
    position: 0,
    estimatedWaitMins: 0,
    slotTime: "10:20 AM",
    issuedAt: "10:11 AM",
  },
  {
    tokenId: "C-301",
    visitorName: "Sunita Kulkarni",
    serviceId: "verification",
    serviceName: "Document Verification",
    lane: "walk-in",
    status: "serving",
    counterId: "c4",
    counterName: "Counter 4",
    position: 0,
    estimatedWaitMins: 0,
    issuedAt: "10:08 AM",
  },
  {
    tokenId: "A-103",
    visitorName: "Neha Kapoor",
    serviceId: "banking",
    serviceName: "Banking Services",
    lane: "appointment",
    status: "called",
    counterId: "c2",
    counterName: "Counter 2",
    position: 1,
    estimatedWaitMins: 2,
    slotTime: "10:25 AM",
    issuedAt: "10:12 AM",
  },
  {
    tokenId: "A-104",
    visitorName: "Ananya Verma",
    serviceId: "banking",
    serviceName: "Banking Services",
    lane: "appointment",
    status: "waiting",
    counterId: "c2",
    counterName: "Counter 2",
    position: 2,
    estimatedWaitMins: 8,
    slotTime: "10:30 AM",
    issuedAt: "10:14 AM",
    notes: "Passbook & account check-in",
  },
  {
    tokenId: "P-004",
    visitorName: "Harish Iyer",
    serviceId: "enquiry",
    serviceName: "General Enquiry",
    lane: "priority",
    status: "next",
    counterId: "c2",
    counterName: "Counter 2",
    position: 1,
    estimatedWaitMins: 3,
    issuedAt: "10:19 AM",
  },
  {
    tokenId: "B-205",
    visitorName: "Divya Menon",
    serviceId: "support",
    serviceName: "Customer Support",
    lane: "walk-in",
    status: "next",
    counterId: "c3",
    counterName: "Counter 3",
    position: 1,
    estimatedWaitMins: 5,
    issuedAt: "10:20 AM",
  },
  {
    tokenId: "C-302",
    visitorName: "Vikram Patel",
    serviceId: "verification",
    serviceName: "Document Verification",
    lane: "walk-in",
    status: "waiting",
    counterId: "c4",
    counterName: "Counter 4",
    position: 2,
    estimatedWaitMins: 10,
    issuedAt: "10:22 AM",
  },
  {
    tokenId: "A-105",
    visitorName: "Farhan Siddiqui",
    serviceId: "enquiry",
    serviceName: "General Enquiry",
    lane: "walk-in",
    status: "waiting",
    counterId: "c3",
    counterName: "Counter 3",
    position: 3,
    estimatedWaitMins: 11,
    issuedAt: "10:24 AM",
  },
  {
    tokenId: "A-101",
    visitorName: "Kavita Rao",
    serviceId: "banking",
    serviceName: "Banking Services",
    lane: "appointment",
    status: "completed",
    counterId: "c2",
    counterName: "Counter 2",
    position: 0,
    estimatedWaitMins: 0,
    slotTime: "10:00 AM",
    issuedAt: "09:50 AM",
  },
  {
    tokenId: "B-203",
    visitorName: "Suresh Nair",
    serviceId: "support",
    serviceName: "Customer Support",
    lane: "walk-in",
    status: "completed",
    counterId: "c3",
    counterName: "Counter 3",
    position: 0,
    estimatedWaitMins: 0,
    issuedAt: "09:55 AM",
  },
  {
    tokenId: "C-300",
    visitorName: "Pooja Kulkarni",
    serviceId: "verification",
    serviceName: "Document Verification",
    lane: "appointment",
    status: "skipped",
    counterId: "c4",
    counterName: "Counter 4",
    position: 0,
    estimatedWaitMins: 0,
    slotTime: "09:45 AM",
    issuedAt: "09:38 AM",
  },
];

export const INITIAL_SERVICE_HISTORY: ServiceHistoryItem[] = [
  {
    tokenNumber: "A-089",
    serviceName: "Banking Services",
    date: "Dec 09, 2026",
    finalStatus: "completed",
  },
  {
    tokenNumber: "C-241",
    serviceName: "Document Verification",
    date: "Nov 28, 2026",
    finalStatus: "completed",
  },
  {
    tokenNumber: "B-174",
    serviceName: "Customer Support",
    date: "Nov 14, 2026",
    finalStatus: "skipped",
  },
  {
    tokenNumber: "P-012",
    serviceName: "General Enquiry",
    date: "Oct 30, 2026",
    finalStatus: "completed",
  },
];

export function normalizeTokenId(raw: string): string {
  return decodeURIComponent(raw).trim().replace(/^#/, "").toUpperCase();
}

export function findTokenById(tokenId: string, list: QueueToken[] = INITIAL_TOKENS): QueueToken | null {
  const normalized = normalizeTokenId(tokenId);
  return list.find((item) => item.tokenId.toUpperCase() === normalized) ?? null;
}

export function createMockToken({
  visitorName,
  mobileNumber,
  serviceId,
  counterId,
  lane,
  slotTime,
  notes,
}: {
  visitorName: string;
  mobileNumber?: string;
  serviceId: string;
  counterId?: string;
  lane: LaneType;
  slotTime?: string;
  notes?: string;
}): QueueToken {
  const service = SERVICES.find((s) => s.id === serviceId) ?? SERVICES[0];
  const randomSuffix = 106 + (visitorName.trim().length % 20);
  const tokenId = `${service.prefix}-${randomSuffix}`;
  const selectedCounter =
    INITIAL_COUNTERS.find((c) => c.id === counterId) ??
    INITIAL_COUNTERS.find((c) => c.name === service.activeCounters[0] && c.status === "active") ??
    INITIAL_COUNTERS.find((c) => c.status === "active") ??
    INITIAL_COUNTERS[1];
  const position = Math.max(1, selectedCounter.waitingCount + 1);

  return {
    tokenId,
    visitorName: visitorName.trim() || "Walk-In Visitor",
    mobileNumber: mobileNumber?.trim() || undefined,
    serviceId: service.id,
    serviceName: service.name,
    lane,
    status: "waiting",
    counterId: selectedCounter.id,
    counterName: selectedCounter.name,
    position,
    estimatedWaitMins: position * selectedCounter.avgServiceMins,
    slotTime,
    issuedAt: "Just now",
    notes: notes?.trim() || undefined,
  };
}
