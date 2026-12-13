const indiaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getIndiaQueueDateString(now: Date = new Date()): string {
  return indiaDateFormatter.format(now);
}

export function toQueueDateObject(queueDateStr: string): Date {
  return new Date(`${queueDateStr}T00:00:00.000Z`);
}

export function formatQueueDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function formatDisplayToken(counterNumber: number, tokenNumber: number): string {
  return `C${counterNumber}-${String(tokenNumber).padStart(3, "0")}`;
}
