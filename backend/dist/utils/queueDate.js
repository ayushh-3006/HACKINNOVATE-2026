"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getIndiaQueueDateString = getIndiaQueueDateString;
exports.isValidCalendarDate = isValidCalendarDate;
exports.addDaysToDateString = addDaysToDateString;
exports.getIndiaDateRangeUtcBounds = getIndiaDateRangeUtcBounds;
exports.toQueueDateObject = toQueueDateObject;
exports.formatQueueDate = formatQueueDate;
exports.formatDisplayToken = formatDisplayToken;
const indiaDateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
function getIndiaQueueDateString(now = new Date()) {
    return indiaDateFormatter.format(now);
}
function isValidCalendarDate(dateStr) {
    if (!DATE_PATTERN.test(dateStr)) {
        return false;
    }
    const [year, month, day] = dateStr.split("-").map(Number);
    const utc = new Date(Date.UTC(year, month - 1, day));
    return (utc.getUTCFullYear() === year &&
        utc.getUTCMonth() + 1 === month &&
        utc.getUTCDate() === day);
}
function addDaysToDateString(dateStr, days) {
    const [year, month, day] = dateStr.split("-").map(Number);
    const utc = new Date(Date.UTC(year, month - 1, day + days));
    return utc.toISOString().slice(0, 10);
}
function getIndiaDateRangeUtcBounds(fromDateStr, toDateStr) {
    const startUtc = new Date(`${fromDateStr}T00:00:00.000+05:30`);
    const nextDayStr = addDaysToDateString(toDateStr, 1);
    const endExclusiveUtc = new Date(`${nextDayStr}T00:00:00.000+05:30`);
    return { startUtc, endExclusiveUtc };
}
function toQueueDateObject(queueDateStr) {
    return new Date(`${queueDateStr}T00:00:00.000Z`);
}
function formatQueueDate(date) {
    return date.toISOString().slice(0, 10);
}
function formatDisplayToken(counterNumber, tokenNumber) {
    return `C${counterNumber}-${String(tokenNumber).padStart(3, "0")}`;
}
