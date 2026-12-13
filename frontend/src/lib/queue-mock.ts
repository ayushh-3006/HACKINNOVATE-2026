export type TokenStatus = "waiting" | "next" | "serving" | "completed" | "cancelled";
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
  serviceName: string;
  status: CounterStatus;
  currentTokenId: string | null;
  servedToday: number;
  avgServiceMins: number;
  pauseNote?: string;
}

export interface QueueToken {
  tokenId: string;
  visitorName: string;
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

export const ORGANIZATION_INFO = {
  name: "City Care Center",
  branch: "Main Service Hub · Sector 4",
  hours: "Mon–Sat · 9:00 AM – 6:00 PM",
};

export const SERVICES: ServiceCategory[] = [
  {
    id: "consultation",
    name: "General Consultation",
    prefix: "A",
    avgMinutes: 4,
    activeCounters: ["Counter 2", "Counter 3"],
    description: "Primary desk check-ins, reviews, and scheduled consultations.",
  },
  {
    id: "diagnostics",
    name: "Diagnostics & Lab",
    prefix: "B",
    avgMinutes: 6,
    activeCounters: ["Counter 4"],
    description: "Sample collection, report verification, and test check-ins.",
  },
  {
    id: "billing",
    name: "Billing & Records",
    prefix: "C",
    avgMinutes: 3,
    activeCounters: ["Counter 1", "Counter 3"],
    description: "Receipts, insurance desk, and document updates.",
  },
  {
    id: "priority",
    name: "Priority & Senior Care",
    prefix: "P",
    avgMinutes: 4,
    activeCounters: ["Counter 2"],
    description: "Dedicated fast-track support for senior citizens and urgent visits.",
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
    desk: "Desk A · Billing",
    staffName: "Meera Nair",
    serviceName: "Billing & Records",
    status: "paused",
    currentTokenId: null,
    servedToday: 19,
    avgServiceMins: 3,
    pauseNote: "Resumes at 10:45 AM · Pending tokens routed to Counter 3",
  },
  {
    id: "c2",
    name: "Counter 2",
    desk: "Desk B · Consultation",
    staffName: "Dr. R. Rao",
    serviceName: "General Consultation",
    status: "active",
    currentTokenId: "A-102",
    servedToday: 14,
    avgServiceMins: 4,
  },
  {
    id: "c3",
    name: "Counter 3",
    desk: "Desk C · Multi-Service",
    staffName: "Karan Verma",
    serviceName: "General Consultation & Billing",
    status: "active",
    currentTokenId: "C-301",
    servedToday: 16,
    avgServiceMins: 4,
  },
  {
    id: "c4",
    name: "Counter 4",
    desk: "Desk D · Diagnostics",
    staffName: "Priya Deshmukh",
    serviceName: "Diagnostics & Lab",
    status: "active",
    currentTokenId: "B-204",
    servedToday: 11,
    avgServiceMins: 6,
  },
];

export const INITIAL_TOKENS: QueueToken[] = [
  {
    tokenId: "A-102",
    visitorName: "Rohan Mehta",
    serviceId: "consultation",
    serviceName: "General Consultation",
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
    tokenId: "C-301",
    visitorName: "Sunita Kulkarni",
    serviceId: "billing",
    serviceName: "Billing & Records",
    lane: "walk-in",
    status: "serving",
    counterId: "c3",
    counterName: "Counter 3",
    position: 0,
    estimatedWaitMins: 0,
    issuedAt: "10:08 AM",
  },
  {
    tokenId: "B-204",
    visitorName: "Arjun Joshi",
    serviceId: "diagnostics",
    serviceName: "Diagnostics & Lab",
    lane: "appointment",
    status: "serving",
    counterId: "c4",
    counterName: "Counter 4",
    position: 0,
    estimatedWaitMins: 0,
    slotTime: "10:20 AM",
    issuedAt: "10:11 AM",
  },
  {
    tokenId: "A-103",
    visitorName: "Neha Kapoor",
    serviceId: "consultation",
    serviceName: "General Consultation",
    lane: "appointment",
    status: "next",
    counterId: "c2",
    counterName: "Counter 2",
    position: 1,
    estimatedWaitMins: 3,
    slotTime: "10:25 AM",
    issuedAt: "10:12 AM",
  },
  {
    tokenId: "A-104",
    visitorName: "Ananya Verma",
    serviceId: "consultation",
    serviceName: "General Consultation",
    lane: "appointment",
    status: "waiting",
    counterId: "c2",
    counterName: "Counter 2",
    position: 2,
    estimatedWaitMins: 6,
    slotTime: "10:30 AM",
    issuedAt: "10:14 AM",
    notes: "Follow-up consultation check-in",
  },
  {
    tokenId: "P-004",
    visitorName: "Harish Iyer",
    serviceId: "priority",
    serviceName: "Priority & Senior Care",
    lane: "priority",
    status: "next",
    counterId: "c2",
    counterName: "Counter 2",
    position: 1,
    estimatedWaitMins: 2,
    issuedAt: "10:19 AM",
  },
  {
    tokenId: "B-205",
    visitorName: "Divya Menon",
    serviceId: "diagnostics",
    serviceName: "Diagnostics & Lab",
    lane: "walk-in",
    status: "next",
    counterId: "c4",
    counterName: "Counter 4",
    position: 1,
    estimatedWaitMins: 5,
    issuedAt: "10:20 AM",
  },
  {
    tokenId: "C-302",
    visitorName: "Vikram Patel",
    serviceId: "billing",
    serviceName: "Billing & Records",
    lane: "walk-in",
    status: "waiting",
    counterId: "c3",
    counterName: "Counter 3",
    position: 2,
    estimatedWaitMins: 7,
    issuedAt: "10:22 AM",
  },
  {
    tokenId: "A-105",
    visitorName: "Farhan Siddiqui",
    serviceId: "consultation",
    serviceName: "General Consultation",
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
    serviceId: "consultation",
    serviceName: "General Consultation",
    lane: "appointment",
    status: "completed",
    counterId: "c2",
    counterName: "Counter 2",
    position: 0,
    estimatedWaitMins: 0,
    slotTime: "10:00 AM",
    issuedAt: "09:50 AM",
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
  serviceId,
  lane,
  slotTime,
  notes,
}: {
  visitorName: string;
  serviceId: string;
  lane: LaneType;
  slotTime?: string;
  notes?: string;
}): QueueToken {
  const service = SERVICES.find((s) => s.id === serviceId) ?? SERVICES[0];
  const randomSuffix = 106 + (visitorName.trim().length % 20);
  const tokenId = `${service.prefix}-${randomSuffix}`;
  const counterName = service.activeCounters[0] ?? "Counter 2";
  const counter = INITIAL_COUNTERS.find((c) => c.name === counterName) ?? INITIAL_COUNTERS[1];
  const position = lane === "priority" ? 1 : 3;

  return {
    tokenId,
    visitorName: visitorName.trim() || "Walk-In Visitor",
    serviceId: service.id,
    serviceName: service.name,
    lane,
    status: "waiting",
    counterId: counter.id,
    counterName: counter.name,
    position,
    estimatedWaitMins: position * service.avgMinutes,
    slotTime,
    issuedAt: "Just now",
    notes: notes?.trim() || undefined,
  };
}
