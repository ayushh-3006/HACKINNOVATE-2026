"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getIndiaQueueDateString = getIndiaQueueDateString;
exports.toQueueDateObject = toQueueDateObject;
exports.formatQueueDate = formatQueueDate;
exports.formatDisplayToken = formatDisplayToken;
const indiaDateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});
function getIndiaQueueDateString(now = new Date()) {
    return indiaDateFormatter.format(now);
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
