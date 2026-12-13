"use client";

import { useEffect, useSyncExternalStore } from "react";
import { ApiError, IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import {
  mapBackendCounter,
  mapBackendTokenStatus,
  mapBackendTokenToQueueToken,
  type BackendCounterDto,
  type BackendCounterQueueDto,
  type BackendTokenDto,
  type BackendTokenHistoryEventDto,
  type BackendTokenHistoryResponseDto,
} from "@/lib/backend-types";
import {
  INITIAL_COUNTERS,
  INITIAL_SERVICE_HISTORY,
  INITIAL_TOKENS,
  normalizeTokenId,
  type QueueToken,
  type ServiceCounter,
  type ServiceHistoryItem,
} from "@/lib/queue-mock";

export type QueueDataSource = "simulated" | "api";

export interface LiveQueueSnapshot {
  organizationId: string | null;
  counters: ServiceCounter[];
  tokens: QueueToken[];
  history: ServiceHistoryItem[];
  queueDate: string | null;
  dataSource: QueueDataSource;
  simulationActive: boolean;
  isLoading: boolean;
  isRefreshing: boolean;
  error: string | null;
  lastUpdatedLabel: string;
}

export interface TrackedTokenDetailsResult {
  token: BackendTokenDto;
  counterQueue: BackendCounterQueueDto | null;
  history: BackendTokenHistoryEventDto[];
  historyAccess: "unauthenticated" | "forbidden" | "granted";
}

const STORAGE_KEY = "queueflow-live-queue-tokens-v1";
export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Listener = () => void;
const listeners = new Set<Listener>();

function recomputeQueueDerivedState(
  rawCounters: ServiceCounter[],
  rawTokens: QueueToken[]
): { counters: ServiceCounter[]; tokens: QueueToken[] } {
  const waitingByCounter = new Map<string, QueueToken[]>();
  const servingByCounter = new Map<string, string | null>();

  for (const counter of rawCounters) {
    waitingByCounter.set(counter.id, []);
    servingByCounter.set(counter.id, null);
  }

  for (const token of rawTokens) {
    if (token.status === "serving") {
      servingByCounter.set(token.counterId, token.tokenId);
    } else if (
      token.status === "called" ||
      token.status === "next" ||
      token.status === "waiting"
    ) {
      const list = waitingByCounter.get(token.counterId) ?? [];
      list.push(token);
      waitingByCounter.set(token.counterId, list);
    }
  }

  const counterMap = new Map(rawCounters.map((c) => [c.id, c]));

  const updatedTokens = rawTokens.map((token) => {
    if (
      token.status === "serving" ||
      token.status === "completed" ||
      token.status === "skipped" ||
      token.status === "cancelled"
    ) {
      return { ...token, position: 0, estimatedWaitMins: 0 };
    }

    const queueList = waitingByCounter.get(token.counterId) ?? [];
    const index = queueList.findIndex((item) => item.tokenId === token.tokenId);
    const position = index >= 0 ? index + 1 : Math.max(1, token.position);
    const counter = counterMap.get(token.counterId);
    const avgMins = counter?.avgServiceMins ?? 4;
    const estimatedWaitMins =
      token.status === "called" ? Math.min(2, avgMins) : position * avgMins;

    return {
      ...token,
      position,
      estimatedWaitMins,
    };
  });

  const updatedCounters = rawCounters.map((counter) => {
    const waitingCount = (waitingByCounter.get(counter.id) ?? []).length;
    const currentTokenId = servingByCounter.get(counter.id) ?? null;
    return {
      ...counter,
      currentTokenId,
      waitingCount,
    };
  });

  return { counters: updatedCounters, tokens: updatedTokens };
}

const initialDerived = recomputeQueueDerivedState(INITIAL_COUNTERS, INITIAL_TOKENS);

let state: LiveQueueSnapshot = IS_BACKEND_CONFIGURED
  ? {
      organizationId: null,
      counters: [],
      tokens: [],
      history: [],
      queueDate: null,
      dataSource: "api",
      simulationActive: false,
      isLoading: false,
      isRefreshing: false,
      error: null,
      lastUpdatedLabel: "Select an organization",
    }
  : {
      organizationId: null,
      counters: initialDerived.counters,
      tokens: initialDerived.tokens,
      history: INITIAL_SERVICE_HISTORY,
      queueDate: null,
      dataSource: "simulated",
      simulationActive: true,
      isLoading: false,
      isRefreshing: false,
      error: null,
      lastUpdatedLabel: "Just now",
    };

let activeOrganizationId: string | null = null;
let loadedOrganizationId: string | null = null;
let hydratedFromStorage = false;
let subscriberCount = 0;
let pollTimer: number | null = null;
let inFlightFetch: Promise<void> | null = null;
let activeAbortController: AbortController | null = null;
let visibilityListenerAttached = false;

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

function setState(updater: (prev: LiveQueueSnapshot) => LiveQueueSnapshot) {
  state = updater(state);
  emit();
}

function hydrateSessionTokens() {
  if (hydratedFromStorage || typeof window === "undefined" || IS_BACKEND_CONFIGURED) return;
  hydratedFromStorage = true;

  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (raw) {
      const savedTokens = JSON.parse(raw) as QueueToken[];
      if (Array.isArray(savedTokens) && savedTokens.length > 0) {
        const merged = [...state.tokens];
        for (const t of savedTokens) {
          if (!merged.some((existing) => existing.tokenId === t.tokenId)) {
            merged.push(t);
          }
        }
        const derived = recomputeQueueDerivedState(state.counters, merged);
        state = {
          ...state,
          counters: derived.counters,
          tokens: derived.tokens,
        };
      }
    }
  } catch {
    // Ignore storage read errors
  }
}

function persistCustomTokens(tokens: QueueToken[]) {
  if (typeof window === "undefined" || IS_BACKEND_CONFIGURED) return;
  try {
    const baseIds = new Set(INITIAL_TOKENS.map((t) => t.tokenId));
    const custom = tokens.filter((t) => !baseIds.has(t.tokenId));
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
  } catch {
    // Ignore storage write errors
  }
}

function formatNowLabel(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

/**
 * Sets the selected tenant organization for live public queue polling.
 */
export function setLiveQueueOrganizationScope(organizationId: string | null): void {
  if (!IS_BACKEND_CONFIGURED) return;
  if (activeOrganizationId === organizationId) return;

  activeOrganizationId = organizationId;
  loadedOrganizationId = null;

  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
  inFlightFetch = null;

  setState((prev) => ({
    ...prev,
    organizationId,
    counters: [],
    tokens: [],
    queueDate: null,
    isLoading: Boolean(organizationId),
    isRefreshing: false,
    error: null,
    lastUpdatedLabel: organizationId ? "Syncing..." : "No organization selected",
  }));

  if (organizationId && subscriberCount > 0) {
    void fetchLiveFromServer();
  }
}

/**
 * Fetches live counters & queues strictly scoped to activeOrganizationId.
 */
async function fetchLiveFromServer(): Promise<void> {
  if (!IS_BACKEND_CONFIGURED) return;
  const targetOrgId = activeOrganizationId;
  if (!targetOrgId) {
    setState((prev) => ({
      ...prev,
      isLoading: false,
      isRefreshing: false,
      counters: [],
      tokens: [],
    }));
    return;
  }
  if (inFlightFetch) return inFlightFetch;

  const controller = new AbortController();
  activeAbortController = controller;
  const isInitialForOrg = loadedOrganizationId !== targetOrgId;

  const run = (async () => {
    setState((prev) => ({
      ...prev,
      isLoading: isInitialForOrg,
      isRefreshing: !isInitialForOrg,
      error: null,
    }));

    try {
      const orgQuery = `?organizationId=${encodeURIComponent(targetOrgId)}`;
      const rawCounters = await apiClient.get<BackendCounterDto[]>(
        `/api/counters${orgQuery}`,
        { signal: controller.signal }
      );
      const queueResults = await Promise.all(
        rawCounters.map((c) =>
          apiClient.get<BackendCounterQueueDto>(
            `/api/queue/${encodeURIComponent(c.id)}${orgQuery}`,
            { signal: controller.signal }
          )
        )
      );

      if (controller.signal.aborted || activeOrganizationId !== targetOrgId) return;

      const counters: ServiceCounter[] = [];
      const tokens: QueueToken[] = [];
      let queueDate: string | null = null;

      rawCounters.forEach((rawCounter, idx) => {
        const q = queueResults[idx];
        if (!queueDate && q.queueDate) {
          queueDate = q.queueDate;
        }

        const mappedCounter = mapBackendCounter(rawCounter, q);
        mappedCounter.status =
          rawCounter.isActive && q.counter.isActive ? "active" : "paused";
        counters.push(mappedCounter);

        if (q.calledToken) {
          tokens.push({
            tokenId: q.calledToken.displayToken,
            backendId: q.calledToken.id,
            visitorName: q.calledToken.customerName,
            serviceId: rawCounter.serviceId,
            serviceName: q.counter.service.name,
            lane: "walk-in",
            status: mapBackendTokenStatus(q.calledToken.status),
            counterId: rawCounter.id,
            counterName: rawCounter.name,
            position: 0,
            estimatedWaitMins: 0,
            issuedAt: new Date(q.calledToken.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
          });
        }

        const avgMins = q.counter.averageServiceMinutes;
        let remainingCurrentMinutes = 0;
        if (q.calledToken) {
          if (q.calledToken.calledAt) {
            const elapsedMinutes = Math.max(
              0,
              (Date.now() - new Date(q.calledToken.calledAt).getTime()) / 60000
            );
            remainingCurrentMinutes = Math.max(0, Math.ceil(avgMins - elapsedMinutes));
          } else {
            remainingCurrentMinutes = avgMins;
          }
        }

        q.waitingTokens.forEach((item, waitIdx) => {
          const position = item.queuePosition ?? waitIdx + 1;
          tokens.push({
            tokenId: item.displayToken,
            backendId: item.id,
            visitorName: item.customerName,
            serviceId: rawCounter.serviceId,
            serviceName: q.counter.service.name,
            lane: "walk-in",
            status: mapBackendTokenStatus(item.status),
            counterId: rawCounter.id,
            counterName: rawCounter.name,
            position,
            estimatedWaitMins:
              item.estimatedWaitMinutes ?? remainingCurrentMinutes + waitIdx * avgMins,
            issuedAt: new Date(item.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
          });
        });
      });

      loadedOrganizationId = targetOrgId;
      setState((prev) => ({
        ...prev,
        organizationId: targetOrgId,
        counters,
        tokens,
        queueDate,
        dataSource: "api",
        isLoading: false,
        isRefreshing: false,
        error: null,
        lastUpdatedLabel: formatNowLabel(),
      }));
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      loadedOrganizationId = targetOrgId;
      setState((prev) => ({
        ...prev,
        isLoading: false,
        isRefreshing: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to connect to the live queue server.",
      }));
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
      inFlightFetch = null;
    }
  })();

  inFlightFetch = run;
  return run;
}

async function resolveTokenUuid(
  rawInput: string,
  signal?: AbortSignal,
  organizationId?: string | null
): Promise<string> {
  const cleaned = decodeURIComponent(rawInput).trim().replace(/^#/, "");
  if (UUID_REGEX.test(cleaned)) {
    return cleaned;
  }

  const normalizedDisplay = cleaned.toUpperCase();
  const orgQuery = organizationId
    ? `?organizationId=${encodeURIComponent(organizationId)}`
    : "";
  const counters = await apiClient.get<BackendCounterDto[]>(`/api/counters${orgQuery}`, {
    signal,
  });
  const queues = await Promise.all(
    counters.map((c) =>
      apiClient
        .get<BackendCounterQueueDto>(`/api/queue/${encodeURIComponent(c.id)}${orgQuery}`, {
          signal,
        })
        .catch(() => null)
    )
  );

  for (const queue of queues) {
    if (!queue) continue;
    if (queue.calledToken?.displayToken.toUpperCase() === normalizedDisplay) {
      return queue.calledToken.id;
    }
    const foundWaiting = queue.waitingTokens.find(
      (item) => item.displayToken.toUpperCase() === normalizedDisplay
    );
    if (foundWaiting) {
      return foundWaiting.id;
    }
  }

  throw new ApiError(
    `Could not find an active token matching "${cleaned}". Enter the full Token UUID from your booking confirmation.`,
    404,
    "TOKEN_NOT_FOUND"
  );
}

export async function fetchTrackedTokenDetails(
  rawTokenId: string,
  authToken?: string | null,
  signal?: AbortSignal,
  organizationId?: string | null
): Promise<TrackedTokenDetailsResult> {
  const uuid = await resolveTokenUuid(rawTokenId, signal, organizationId);
  const orgQuery = organizationId
    ? `?organizationId=${encodeURIComponent(organizationId)}`
    : "";

  const token = await apiClient.get<BackendTokenDto>(
    `/api/tokens/${encodeURIComponent(uuid)}${orgQuery}`,
    { signal }
  );

  const queueOrgQuery = token.organizationId
    ? `?organizationId=${encodeURIComponent(token.organizationId)}`
    : "";
  const counterQueue = await apiClient
    .get<BackendCounterQueueDto>(
      `/api/queue/${encodeURIComponent(token.counter.id)}${queueOrgQuery}`,
      { signal }
    )
    .catch(() => null);

  let history: BackendTokenHistoryEventDto[] = [];
  let historyAccess: TrackedTokenDetailsResult["historyAccess"] = authToken
    ? "granted"
    : "unauthenticated";

  if (authToken) {
    try {
      const historyRes = await apiClient.get<BackendTokenHistoryResponseDto>(
        `/api/tokens/${encodeURIComponent(uuid)}/history`,
        { token: authToken, signal }
      );
      history = historyRes.history;
      historyAccess = "granted";
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      historyAccess = "forbidden";
    }
  }

  return {
    token,
    counterQueue,
    history,
    historyAccess,
  };
}

export async function fetchTrackedTokenFromServer(
  rawTokenId: string
): Promise<QueueToken | null> {
  if (!IS_BACKEND_CONFIGURED) return null;
  const cleaned = normalizeTokenId(rawTokenId);
  if (!UUID_REGEX.test(cleaned)) {
    return null;
  }
  const dto = await apiClient.get<BackendTokenDto>(
    `/api/tokens/${encodeURIComponent(cleaned)}`
  );
  return mapBackendTokenToQueueToken(dto);
}

export function stepSimulatedQueue(): void {
  if (IS_BACKEND_CONFIGURED) return;

  setState((prev) => {
    const activeCounters = prev.counters.filter((c) => c.status === "active");
    if (activeCounters.length === 0) return prev;

    const targetCounter =
      activeCounters.find((c) =>
        prev.tokens.some(
          (t) =>
            t.counterId === c.id &&
            (t.status === "called" || t.status === "next" || t.status === "waiting")
        )
      ) ?? activeCounters[0];

    const calledToken = prev.tokens.find(
      (t) => t.counterId === targetCounter.id && t.status === "called"
    );
    const waitingToken = prev.tokens.find(
      (t) =>
        t.counterId === targetCounter.id &&
        (t.status === "next" || t.status === "waiting")
    );

    let nextTokens = prev.tokens.map((t) => ({ ...t }));
    let nextCounters = prev.counters.map((c) => ({ ...c }));

    if (calledToken) {
      nextTokens = nextTokens.map((t) => {
        if (t.counterId === targetCounter.id && t.status === "serving") {
          return { ...t, status: "completed" };
        }
        if (t.tokenId === calledToken.tokenId) {
          return { ...t, status: "serving" };
        }
        return t;
      });
      nextCounters = nextCounters.map((c) =>
        c.id === targetCounter.id ? { ...c, servedToday: c.servedToday + 1 } : c
      );
    } else if (waitingToken) {
      nextTokens = nextTokens.map((t) =>
        t.tokenId === waitingToken.tokenId ? { ...t, status: "called" } : t
      );
    }

    const derived = recomputeQueueDerivedState(nextCounters, nextTokens);
    persistCustomTokens(derived.tokens);

    return {
      ...prev,
      counters: derived.counters,
      tokens: derived.tokens,
      lastUpdatedLabel: formatNowLabel(),
    };
  });
}

export function toggleSimulation(): void {
  if (IS_BACKEND_CONFIGURED) return;
  setState((prev) => ({
    ...prev,
    simulationActive: !prev.simulationActive,
  }));
}

export async function refreshLiveQueue(): Promise<void> {
  if (IS_BACKEND_CONFIGURED) {
    await fetchLiveFromServer();
    return;
  }

  setState((prev) => ({ ...prev, isRefreshing: true, error: null }));
  await new Promise((resolve) => setTimeout(resolve, 350));
  setState((prev) => ({
    ...prev,
    isRefreshing: false,
    lastUpdatedLabel: formatNowLabel(),
  }));
}

export function registerBookedToken(newToken: QueueToken): void {
  if (IS_BACKEND_CONFIGURED) return;
  hydrateSessionTokens();
  setState((prev) => {
    const filtered = prev.tokens.filter((t) => t.tokenId !== newToken.tokenId);
    const derived = recomputeQueueDerivedState(prev.counters, [...filtered, newToken]);
    persistCustomTokens(derived.tokens);
    return {
      ...prev,
      counters: derived.counters,
      tokens: derived.tokens,
      lastUpdatedLabel: formatNowLabel(),
    };
  });
}

export async function cancelTokenOnServer(
  tokenId: string,
  options?: { customerPhone?: string; authToken?: string | null }
): Promise<BackendTokenDto> {
  const sanitizedPhone = options?.customerPhone?.trim().replace(/[\s-]/g, "");
  return apiClient.post<BackendTokenDto>(
    `/api/tokens/${encodeURIComponent(tokenId)}/cancel`,
    sanitizedPhone ? { customerPhone: sanitizedPhone } : {},
    options?.authToken ? { token: options.authToken } : undefined
  );
}

export async function cancelCustomerToken(
  tokenId: string,
  options?: { customerPhone?: string; authToken?: string | null }
): Promise<void> {
  if (IS_BACKEND_CONFIGURED) {
    await cancelTokenOnServer(tokenId, options);
    return;
  }

  const normalized = normalizeTokenId(tokenId);
  setState((prev) => {
    const nextTokens = prev.tokens.map((t) =>
      t.tokenId.toUpperCase() === normalized
        ? { ...t, status: "cancelled" as const }
        : t
    );
    const derived = recomputeQueueDerivedState(prev.counters, nextTokens);
    persistCustomTokens(derived.tokens);
    return {
      ...prev,
      counters: derived.counters,
      tokens: derived.tokens,
      lastUpdatedLabel: formatNowLabel(),
    };
  });
}

function handleVisibilityChange() {
  if (
    IS_BACKEND_CONFIGURED &&
    subscriberCount > 0 &&
    activeOrganizationId &&
    typeof document !== "undefined" &&
    document.visibilityState === "visible"
  ) {
    void fetchLiveFromServer();
  }
}

function ensurePollingStarted() {
  if (typeof window === "undefined" || pollTimer !== null) return;
  hydrateSessionTokens();

  if (IS_BACKEND_CONFIGURED) {
    if (!visibilityListenerAttached && typeof document !== "undefined") {
      document.addEventListener("visibilitychange", handleVisibilityChange);
      visibilityListenerAttached = true;
    }
    if (activeOrganizationId) {
      void fetchLiveFromServer();
    }
    pollTimer = window.setInterval(() => {
      if (
        !activeOrganizationId ||
        (typeof document !== "undefined" && document.visibilityState === "hidden")
      ) {
        return;
      }
      void fetchLiveFromServer();
    }, 8000);
  } else {
    pollTimer = window.setInterval(() => {
      if (state.simulationActive) {
        stepSimulatedQueue();
      }
    }, 9000);
  }
}

function maybeStopPolling() {
  if (subscriberCount === 0 && typeof window !== "undefined") {
    if (pollTimer !== null) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
    if (activeAbortController) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    if (visibilityListenerAttached && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      visibilityListenerAttached = false;
    }
  }
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): LiveQueueSnapshot {
  return state;
}

export function useLiveQueueSnapshot(): LiveQueueSnapshot {
  useEffect(() => {
    subscriberCount += 1;
    ensurePollingStarted();
    return () => {
      subscriberCount = Math.max(0, subscriberCount - 1);
      maybeStopPolling();
    };
  }, []);

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
