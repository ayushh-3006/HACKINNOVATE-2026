const indiaDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function getIndiaQueueDateString(now: Date = new Date()): string {
  return indiaDateFormatter.format(now);
}

export function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_PATTERN.test(dateStr)) {
    return false;
  }
  const [year, month, day] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() + 1 === month &&
    utc.getUTCDate() === day
  );
}

export function addDaysToDateString(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return utc.toISOString().slice(0, 10);
}

export function getIndiaDateRangeUtcBounds(fromDateStr: string, toDateStr: string): {
  startUtc: Date;
  endExclusiveUtc: Date;
} {
  const startUtc = new Date(`${fromDateStr}T00:00:00.000+05:30`);
  const nextDayStr = addDaysToDateString(toDateStr, 1);
  const endExclusiveUtc = new Date(`${nextDayStr}T00:00:00.000+05:30`);
  return { startUtc, endExclusiveUtc };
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
