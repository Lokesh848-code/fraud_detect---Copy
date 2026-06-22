"use client"

import type {
  CardTypeStat,
  CityStat,
  DailyTrendPoint,
  DashboardStats,
  HourlyVolumePoint,
  ModelStatus,
  PatternSlice,
  Rule,
  SystemHealth,
  Transaction,
  UserSummary,
} from "./types"

export const API_BASE = (
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_BASE) ||
  "http://localhost:8001"
).replace(/\/+$/, "")

const TOKEN_KEY = "fs_auth_token"
const USER_KEY = "fs_auth_user"
const API_MODE_KEY = "fs_api_mode"

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null
  return localStorage.getItem(TOKEN_KEY)
}

export function getApiMode(): "live" | "demo" {
  if (typeof window === "undefined") return "live"
  return (localStorage.getItem(API_MODE_KEY) as "live" | "demo") || "live"
}

export function setApiMode(mode: "live" | "demo") {
  if (typeof window === "undefined") return
  localStorage.setItem(API_MODE_KEY, mode)
}

export function getStoredUser(): { username: string; role: string } | null {
  if (typeof window === "undefined") return null
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function clearAuth() {
  if (typeof window === "undefined") return
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem(API_MODE_KEY)
}

export function hasRealToken(): boolean {
  const token = getStoredToken()
  return !!token && token !== "demo.token.fraudshield"
}

async function tryFetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 3000
): Promise<Response> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal, cache: "no-store" })
  } finally {
    clearTimeout(timer)
  }
}

export async function login(
  username: string,
  password: string
): Promise<{ ok: true; mode: "live" | "demo" } | { ok: false; error: string }> {
  try {
    const body = new URLSearchParams({ username, password }).toString()
    const res = await tryFetchWithTimeout(
      `${API_BASE}/token`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      },
      3000
    )

    if (res.ok) {
      const data = await res.json()
      if (data?.access_token) {
        localStorage.setItem(TOKEN_KEY, data.access_token)
        localStorage.setItem(
          USER_KEY,
          JSON.stringify({ username, role: username === "admin" ? "Admin" : "Analyst" })
        )
        setApiMode("live")
        return { ok: true, mode: "live" }
      }
    }

    if (res.status === 401) return { ok: false, error: "Invalid credentials." }
    return { ok: false, error: `Backend rejected the login request (${res.status}).` }
  } catch {
    return { ok: false, error: "Backend is offline. Start npm run dev from the project root." }
  }
}

async function apiGet<T>(path: string, timeoutMs = 4000): Promise<T> {
  if (!hasRealToken()) {
    clearAuth()
    throw new Error("Live backend session required. Please sign in again.")
  }

  const token = getStoredToken()!
  const res = await tryFetchWithTimeout(
    `${API_BASE}${path}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "Cache-Control": "no-cache",
      },
    },
    timeoutMs
  )

  if (res.status === 401) {
    clearAuth()
    throw new Error("Session expired. Please sign in again.")
  }
  if (!res.ok) throw new Error(`Backend request failed (${res.status}) for ${path}`)
  return (await res.json()) as T
}

async function apiPost<T>(
  path: string,
  body: unknown,
  method: "POST" | "PATCH" | "PUT" = "POST",
  timeoutMs = 5000
): Promise<T> {
  if (!hasRealToken()) {
    clearAuth()
    throw new Error("Live backend session required. Please sign in again.")
  }

  const token = getStoredToken()!
  const res = await tryFetchWithTimeout(
    `${API_BASE}${path}`,
    {
      method,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    },
    timeoutMs
  )

  if (res.status === 401) {
    clearAuth()
    throw new Error("Session expired. Please sign in again.")
  }
  if (!res.ok) throw new Error(`Backend request failed (${res.status}) for ${path}`)
  return (await res.json()) as T
}

type AdminEnvelope<T> = {
  status: "success" | "error" | string
  data?: T
  message?: string
}

async function adminRequest<T>(
  path: string,
  init: RequestInit = {},
  timeoutMs = 8000
): Promise<AdminEnvelope<T>> {
  if (!hasRealToken()) {
    clearAuth()
    throw new Error("Live admin session required. Sign in with the backend running.")
  }

  const token = getStoredToken()!
  const res = await tryFetchWithTimeout(
    `${API_BASE}${path}`,
    {
      ...init,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache",
        Authorization: `Bearer ${token}`,
        ...(init.headers || {}),
      },
    },
    timeoutMs
  )
  const raw = await res.json()
  const data = (
    raw && typeof raw === "object" && ("status" in raw || "data" in raw || "message" in raw)
      ? raw
      : { status: "success", data: raw, message: "" }
  ) as AdminEnvelope<T>

  if (res.status === 401) {
    clearAuth()
    throw new Error("Admin session expired. Please sign in again.")
  }
  if (!res.ok || data?.status === "error") {
    const detail = (raw as any)?.detail
    throw new Error(data?.message || detail || res.statusText || "Admin request failed")
  }
  return data
}

export async function fetchStats() {
  return apiGet<DashboardStats>("/api/stats")
}

export async function fetchDashboardData() {
  return apiGet<{
    stats: DashboardStats
    transactions: Transaction[]
    hourly: HourlyVolumePoint[]
    daily: DailyTrendPoint[]
    users: UserSummary[]
  }>("/dashboard-data")
}

export async function fetchTransactions(limit = 40) {
  return apiGet<Transaction[]>(`/api/transactions?limit=${limit}`)
}

export async function fetchHourlyVolume() {
  return apiGet<HourlyVolumePoint[]>("/api/volume/hourly")
}

export async function fetchDailyTrend() {
  return apiGet<DailyTrendPoint[]>("/api/trend/daily")
}

export async function fetchPatterns(): Promise<PatternSlice[]> {
  const res: any = await apiGet("/api/patterns")
  if (res && !Array.isArray(res) && res.rule_combinations) {
    const colors = ["var(--block)", "var(--hold)", "var(--primary)", "var(--chart-5)", "var(--safe)"]
    return res.rule_combinations.slice(0, 5).map((r: any, i: number) => {
      let name = r.rules_fired
      if (Array.isArray(name)) name = name.join(" + ")
      if (!name || name === "[]") name = "Anomaly Detected"
      return { name, value: r.count, color: colors[i % colors.length] }
    })
  }
  if (!Array.isArray(res)) throw new Error("Unexpected backend response for /api/patterns")
  return res
}

export async function fetchTopRules() {
  return apiGet<Array<{ rule?: string; name?: string; count: number }>>("/api/rules/top")
}

export async function fetchCities() {
  return apiGet<CityStat[]>("/api/cities")
}

export async function fetchCardTypes() {
  return apiGet<CardTypeStat[]>("/api/cards")
}

export async function fetchUsers() {
  return apiGet<UserSummary[]>("/api/users")
}

export async function fetchUserDetail(userId: string) {
  return apiGet<{ user_id: string; transactions: Transaction[] }>(`/api/users/${userId}`)
}

export async function fetchModels() {
  return apiGet<ModelStatus[]>("/api/models")
}

export async function fetchSystemHealth() {
  return apiGet<SystemHealth>("/api/health")
}

export async function injectTransaction(fraudType: string) {
  return apiPost<Transaction>("/api/inject", { type: fraudType })
}

export type RetrainStatus = {
  status: "idle" | "queued" | "running" | "success" | "failed" | "skipped" | string
  last_run?: string | null
  message?: string
  started_at?: string | null
  completed_at?: string | null
  triggered_by?: string | null
  details?: Record<string, any>
}

export type RetrainStatusData = {
  retrain_status: RetrainStatus
  logs?: Array<Record<string, any>>
}

export type ModelStatusData = {
  models: Record<string, { exists: boolean; size_kb?: number; last_modified?: string }>
  last_retrain?: string | null
  retrain_status?: RetrainStatus
  features: string[]
  feature_count: number
}

export type AlertRow = {
  id: number
  transaction_id: number
  alert_type: string
  severity?: string
  reviewed: number
  user_id?: string
  card_id?: string
  transaction_amt_inr?: number
  action?: string
  risk_score?: number
  created_at?: string
}

export async function retrainModel() {
  return adminRequest<RetrainStatusData>(
    "/api/admin/retrain",
    { method: "POST", body: JSON.stringify({}) },
    8000
  )
}

export async function fetchRetrainStatus() {
  return adminRequest<RetrainStatusData>("/api/admin/retrain-status", {}, 5000)
}

export async function fetchAdminModelStatus() {
  return adminRequest<ModelStatusData>("/api/admin/model-status", {}, 5000)
}

export async function fetchAlerts(unreviewedOnly = true) {
  const suffix = unreviewedOnly ? "?unreviewed_only=true" : ""
  return adminRequest<{ alerts: AlertRow[] }>(`/api/alerts${suffix}`, {}, 5000)
}

export async function reviewAlert(alertId: number, notes = "") {
  return adminRequest<{ alert_id: number; reviewed_by: string; affected_rows: number }>(
    `/api/alerts/${alertId}/review`,
    { method: "POST", body: JSON.stringify({ notes }) },
    5000
  )
}

export async function retrainModelLegacy(): Promise<ReadableStream<string> | string[]> {
  if (!hasRealToken()) {
    clearAuth()
    throw new Error("Live backend session required. Please sign in again.")
  }

  const token = getStoredToken()!
  try {
    const res = await tryFetchWithTimeout(
      `${API_BASE}/api/admin/retrain`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Cache-Control": "no-cache",
        },
      },
      310000
    )
    const data = await res.json()
    return [
      `[retrain] ${data.status ?? (res.ok ? "success" : "error")}: ${data.message ?? res.statusText}`,
      ...(data.output ? String(data.output).split("\n").filter(Boolean) : []),
      ...(data.error ? [`[retrain] error: ${data.error}`] : []),
    ]
  } catch (err) {
    return [`[retrain] failed: ${err instanceof Error ? err.message : String(err)}`]
  }
}

export function takeAction(action: "BLOCK" | "RE-AUTH" | "APPROVE", txn_id: string) {
  return apiPost<{ ok: boolean; action: string; txn_id: string }>("/api/action", { action, txn_id })
}

async function getRules(): Promise<Rule[]> {
  return apiGet("/api/rules")
}

async function updateRule(id: string, patch: Partial<Rule>): Promise<Rule | null> {
  const res = await adminRequest<Rule>(
    `/api/rules/${id}`,
    { method: "PATCH", body: JSON.stringify(patch) },
    5000
  )
  return res.data ?? null
}

async function deleteRule(id: string): Promise<{ ok: boolean }> {
  const res = await adminRequest<{ ok: boolean }>(
    `/api/rules/${id}/delete`,
    { method: "POST", body: JSON.stringify({ id }) },
    5000
  )
  return res.data ?? { ok: true }
}

async function getHealth() {
  return apiGet<SystemHealth>("/api/health")
}

export const api = {
  getRules, updateRule, deleteRule, getHealth,
  fetchStats, fetchTransactions, fetchHourlyVolume, fetchDailyTrend,
  fetchPatterns, fetchTopRules, fetchCities, fetchCardTypes,
  fetchUsers, fetchUserDetail, fetchModels, fetchSystemHealth,
  injectTransaction, retrainModel, fetchRetrainStatus, fetchAdminModelStatus,
  fetchAlerts, reviewAlert, takeAction, fetchDashboardData,
}
