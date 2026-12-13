"use client";

import { useEffect, useSyncExternalStore } from "react";
import { IS_BACKEND_CONFIGURED, apiClient } from "@/lib/api";
import {
  mapBackendCounter,
  mapBackendTokenStatus,
  mapBackendTokenToQueueToken,
  type BackendCounterDto,
  type BackendCounterQueueDto,
  type BackendTokenDto,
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
  counters: ServiceCounter[];
  tokens: QueueToken[];
  history: ServiceHistoryItem[];
  dataSource: QueueDataSource;
  simulationActive: boolean;
  isLoading: boolean;
  error: string | null;
  lastUpdatedLabel: string;
}

const STORAGE_KEY = "queueflow-live-queue-tokens-v1";
const UUID_REGEX =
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
      counters: [],
      tokens: [],
      history: [],
      dataSource: "api",
      simulationActive: false,
      isLoading: true,
      error: null,
      lastUpdatedLabel: "Connecting...",
    }
  : {
      counters: initialDerived.counters,
      tokens: initialDerived.tokens,
      history: INITIAL_SERVICE_HISTORY,
      dataSource: "simulated",
      simulationActive: true,
      isLoading: false,
      error: null,
      lastUpdatedLabel: "Just now",
    };

let hydratedFromStorage = false;
let subscriberCount = 0;
let pollTimer: number | null = null;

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
 * Fetches live counters & queues from GET /api/counters + GET /api/queue/:counterId.
 */
async function fetchLiveFromServer(): Promise<void> {
  if (!IS_BACKEND_CONFIGURED) return;

  try {
    const rawCounters = await apiClient.get<BackendCounterDto[]>("/api/counters");
    const queueResults = await Promise.all(
      rawCounters.map((c) =>
        apiClient
          .get<BackendCounterQueueDto>(`/api/queue/${encodeURIComponent(c.id)}`)
          .catch(() => null)
      )
    );

    const counters: ServiceCounter[] = [];
    const tokens: QueueToken[] = [];

    rawCounters.forEach((rawCounter, idx) => {
      const q = queueResults[idx] ?? undefined;
      counters.push(mapBackendCounter(rawCounter, q));

      if (!q) return;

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

      q.waitingTokens.forEach((item, waitIdx) => {
        const position = waitIdx + 1;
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
          estimatedWaitMins: position * q.counter.averageServiceMinutes,
          issuedAt: new Date(item.createdAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        });
      });
    });

    setState((prev) => ({
      ...prev,
      counters,
      tokens,
      dataSource: "api",
      isLoading: false,
      error: null,
      lastUpdatedLabel: formatNowLabel(),
    }));
  } catch (err: unknown) {
    setState((prev) => ({
      ...prev,
      isLoading: false,
      error:
        err instanceof Error
          ? err.message
          : "Unable to connect to the live queue server.",
    }));
  }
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
    setState((prev) => ({ ...prev, isLoading: true, error: null }));
    await fetchLiveFromServer();
    return;
  }

  setState((prev) => ({ ...prev, isLoading: true, error: null }));
  await new Promise((resolve) => setTimeout(resolve, 350));
  setState((prev) => ({
    ...prev,
    isLoading: false,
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

export async function cancelCustomerToken(tokenId: string): Promise<void> {
  if (IS_BACKEND_CONFIGURED) {
    throw new Error("Token cancellation endpoint is not available in the backend API.");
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

function ensurePollingStarted() {
  if (typeof window === "undefined" || pollTimer !== null) return;
  hydrateSessionTokens();

  if (IS_BACKEND_CONFIGURED) {
    void fetchLiveFromServer();
    pollTimer = window.setInterval(() => {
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
  if (subscriberCount === 0 && pollTimer !== null && typeof window !== "undefined") {
    window.clearInterval(pollTimer);
    pollTimer = null;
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
