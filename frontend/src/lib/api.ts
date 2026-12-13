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

function resolveRequestUrl(path: string): string {
  // Route cross-origin browser requests through the Next.js same-origin proxy
  // so strict backend CORS settings on localhost/preview domains do not block API calls.
  if (typeof window !== "undefined" && API_BASE_URL.startsWith("http")) {
    try {
      const apiOrigin = new URL(API_BASE_URL).origin;
      if (apiOrigin !== window.location.origin && path.startsWith("/api/")) {
        return `/api/proxy/${path.slice("/api/".length)}`;
      }
    } catch {
      // Fallback to direct URL if API_BASE_URL cannot be parsed as a URL
    }
  }
  return `${API_BASE_URL}${path}`;
}

function getDefaultErrorMessage(status: number): string {
  switch (status) {
    case 401:
      return "Authentication required. Please sign in to continue.";
    case 403:
      return "You do not have permission to perform this action.";
    case 404:
      return "Requested resource was not found.";
    case 422:
      return "Submitted data could not be processed. Please review your inputs.";
    case 429:
      return "Too many requests. Please wait a moment and try again.";
    default:
      return status >= 500
        ? "QueueFlow server encountered an unexpected error. Please try again."
        : "Request failed on QueueFlow server.";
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

  const targetUrl = resolveRequestUrl(path);
  let response: Response;
  try {
    response = await fetch(targetUrl, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: "same-origin",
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
    const message =
      errBody.message ||
      errBody.error?.message ||
      getDefaultErrorMessage(response.status);
    const code = errBody.code ?? errBody.error?.code;
    const details = errBody.details ?? errBody.error?.details;

    throw new ApiError(message, response.status, code, details);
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
