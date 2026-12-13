"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.INDIAN_MOBILE_ERROR = void 0;
exports.parseIndianMobile = parseIndianMobile;
exports.INDIAN_MOBILE_ERROR = "Enter a valid 10-digit mobile number.";
const ALLOWED_INPUT_CHARS_REGEX = /^[0-9+\s-]+$/;
const STRICT_INDIAN_MOBILE_REGEX = /^(?:\+91)?([6-9]\d{9})$/;
/**
 * Validates an Indian mobile number without silently truncating invalid digits.
 * Accepts exactly 10 national digits (starting with 6-9) with an optional "+91" prefix
 * and optional spaces/hyphens. Rejects alphabetic or other special characters, <10 digits,
 * and >10 digits (never counting "+91" as part of the 10-digit number).
 */
function parseIndianMobile(raw) {
    const trimmed = raw.trim();
    if (!trimmed || !ALLOWED_INPUT_CHARS_REGEX.test(trimmed)) {
        return null;
    }
    const plusCount = (trimmed.match(/\+/g) ?? []).length;
    if (plusCount > 1 || (plusCount === 1 && !trimmed.startsWith("+91"))) {
        return null;
    }
    const compact = trimmed.replace(/[\s-]/g, "");
    if (!STRICT_INDIAN_MOBILE_REGEX.test(compact)) {
        return null;
    }
    return compact;
}
