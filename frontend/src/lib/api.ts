export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;

  constructor(message: string, status = 500, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
}

interface ApiErrorPayload {
  success?: false;
  message?: string;
  code?: string;
  details?: unknown;
  error?: {
    code?: string;
    message?: string;
    details?: unknown;
  };
}

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ?? "";

export const IS_BACKEND_CONFIGURED = Boolean(API_BASE_URL);

export interface RequestOptions {
  token?: string | null;
  headers?: Record<string, string>;
  cache?: RequestCache;
  signal?: AbortSignal;
}

function getFriendlyHttpMessage(status: number, serverMessage?: string): string {
  switch (status) {
    case 400:
    case 422:
      return serverMessage || "Invalid request parameters. Please review your input.";
    case 401:
      return "Your session is missing or expired. Please sign in again.";
    case 403:
      return (
        serverMessage ||
        "You are signed in, but do not have permission to perform this action."
      );
    case 404:
      return serverMessage || "The requested resource could not be found.";
    case 409:
      return (
        serverMessage ||
        "This action conflicts with the current token or counter state. Refresh and try again."
      );
    case 429:
      return "Too many requests right now. Please wait a moment and try again.";
    case 500:
    case 502:
    case 503:
      return serverMessage || "The QueueFlow service is temporarily unavailable. Please try again.";
    default:
      return serverMessage || "An unexpected error occurred while contacting QueueFlow.";
  }
}

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
  options?: RequestOptions
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(
      "Backend API URL (NEXT_PUBLIC_API_URL) is not configured.",
      503,
      "API_NOT_CONFIGURED"
    );
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
    ...options?.headers,
  };

  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  if (options?.token) {
    headers["Authorization"] = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "include",
      cache: options?.cache ?? "no-store",
      signal: options?.signal,
    });
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new ApiError(
      "Unable to reach the QueueFlow server. Please check your connection and try again.",
      503,
      "NETWORK_ERROR"
    );
  }

  let parsed: unknown = null;
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    const errBody = (parsed ?? {}) as ApiErrorPayload;
    const rawMessage = errBody.error?.message ?? errBody.message;
    const code = errBody.error?.code ?? errBody.code;
    const details = errBody.error?.details ?? errBody.details;

    throw new ApiError(
      getFriendlyHttpMessage(response.status, rawMessage),
      response.status,
      code,
      details
    );
  }

  if (parsed && typeof parsed === "object" && "data" in parsed) {
    return (parsed as ApiSuccessResponse<T>).data;
  }

  return parsed as T;
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) =>
    request<T>("GET", path, undefined, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>("POST", path, body, options),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>("PATCH", path, body, options),
};
