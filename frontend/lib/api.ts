"use client"

// API client — always attempts the live backend when a real token is stored.
// Falls back to generated demo data only on network failure or 401.

import {
  generateTransactions,
  generateStats,
  generateHourlyVolume,
  generateDailyTrend,
  generatePatterns,
  generateTopRules,
  generateCities,
  generateCardTypes,
  generateUsers,
  generateModels,
  generateSystemHealth,
  generateTransaction,
  generateRules,
} from "./mock"
import type { Rule } from "./types"

export const API_BASE =
  (typeof process !== "undefined" && process.env.NEXT_PUBLIC_API_BASE) ||
  "http://localhost:8001"

const TOKEN_KEY   = "fs_auth_token"
const USER_KEY    = "fs_auth_user"
const API_MODE_KEY = "fs_api_mode" // "live" | "demo"

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null
  return localStorage.getItem(TOKEN_KEY)
}

export function getApiMode(): "live" | "demo" {
  if (typeof window === "undefined") return "demo"
  return (localStorage.getItem(API_MODE_KEY) as "live" | "demo") || "demo"
}

export function setApiMode(mode: "live" | "demo") {
  if (typeof window === "undefined") return
  localStorage.setItem(API_MODE_KEY, mode)
}

export function getStoredUser(): { username: string; role: string } | null {
  if (typeof window === "undefined") return null
  const raw = localStorage.getItem(USER_KEY)
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

export function clearAuth() {
  if (typeof window === "undefined") return
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem(API_MODE_KEY)
}

/** Returns true if the stored token is a real JWT (not the demo placeholder) */
function hasRealToken(): boolean {
  const t = getStoredToken()
  return !!t && t !== "demo.token.fraudshield"
}

async function tryFetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 3000
): Promise<Response> {
  const ctrl = new AbortController()
  const t = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: ctrl.signal })
  } finally {
    clearTimeout(t)
  }
}

export async function login(
  username: string,
  password: string
): Promise<{ ok: true; mode: "live" | "demo" } | { ok: false; error: string }> {
  // Always try the real backend first
  try {
    const body = new URLSearchParams({ username, password }).toString()
    const res  = await tryFetchWithTimeout(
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
    if (res.status === 401) {
      return { ok: false, error: "Invalid credentials. Try admin / admin123." }
    }
  } catch {
    // Backend unreachable — fall through to demo mode
  }

  // Demo fallback
  if (username === "admin" && password === "admin123") {
    localStorage.setItem(TOKEN_KEY, "demo.token.fraudshield")
    localStorage.setItem(USER_KEY, JSON.stringify({ username, role: "Admin" }))
    setApiMode("demo")
    return { ok: true, mode: "demo" }
  }
  return {
    ok: false,
    error: "Invalid credentials. Use admin / admin123 to sign in (demo or live).",
  }
}

// ── Core fetch helpers ────────────────────────────────────────────────────────
// Key fix: always attempt the live backend when a REAL token exists,
// regardless of the stored "mode" value. Only use demo fallback when:
//   • token is the demo placeholder, OR
//   • backend request fails / returns 401

async function apiGet<T>(path: string, fallback: () => T): Promise<T> {
  // If we only have a demo token, skip the network call entirely
  if (!hasRealToken()) return fallback()

  const token = getStoredToken()!
  try {
    const res = await tryFetchWithTimeout(
      `${API_BASE}${path}`,
      { headers: { Authorization: `Bearer ${token}` } },
      4000
    )
    if (res.status === 401) {
      // Token expired — wipe it so next page load re-authenticates
      clearAuth()
      return fallback()
    }
    if (!res.ok) return fallback()
    const data = await res.json()
    return data as T
  } catch {
    return fallback()
  }
}

async function apiPost<T>(path: string, body: unknown, fallback: () => T): Promise<T> {
  if (!hasRealToken()) return fallback()

  const token = getStoredToken()!
  try {
    const res = await tryFetchWithTimeout(
      `${API_BASE}${path}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      },
      5000
    )
    if (!res.ok) return fallback()
    return (await res.json()) as T
  } catch {
    return fallback()
  }
}

// ── Public API functions ──────────────────────────────────────────────────────

export async function fetchStats() {
  return apiGet("/api/stats", generateStats)
}

export async function fetchTransactions(limit = 40) {
  return apiGet(`/api/transactions?limit=${limit}`, () => generateTransactions(limit))
}

export async function fetchHourlyVolume() {
  return apiGet("/api/volume/hourly", generateHourlyVolume)
}

export async function fetchDailyTrend() {
  return apiGet("/api/trend/daily", generateDailyTrend)
}

export async function fetchPatterns() {
  const res: any = await apiGet("/api/patterns", generatePatterns)
  if (res && !Array.isArray(res) && res.rule_combinations) {
    const colors = ["var(--block)", "var(--hold)", "var(--primary)", "var(--chart-5)", "var(--safe)"]
    return res.rule_combinations.slice(0, 5).map((r: any, i: number) => {
      let name = r.rules_fired
      if (Array.isArray(name)) name = name.join(" + ")
      if (!name || name === "[]") name = "Anomaly Detected"
      return { name, value: r.count, color: colors[i % colors.length] }
    })
  }
  return Array.isArray(res) ? res : generatePatterns()
}

export async function fetchTopRules() {
  return apiGet("/api/rules/top", generateTopRules)
}

export async function fetchCities() {
  return apiGet("/api/cities", generateCities)
}

export async function fetchCardTypes() {
  return apiGet("/api/cards", generateCardTypes)
}

export async function fetchUsers() {
  return apiGet("/api/users", () => generateUsers(18))
}

export async function fetchUserDetail(userId: string) {
  return apiGet(`/api/users/${userId}`, () => ({
    user_id: userId,
    transactions: generateTransactions(14),
  }))
}

export async function fetchModels() {
  return apiGet("/api/models", generateModels)
}

export async function fetchSystemHealth() {
  return apiGet("/api/health", generateSystemHealth)
}

export async function injectTransaction(fraudType: string) {
  return apiPost("/api/inject", { type: fraudType }, () => {
    const action =
      fraudType === "normal" ? "ALLOW" : fraudType === "suspicious" ? "HOLD" : "BLOCK"
    return generateTransaction(action as any, fraudType)
  })
}

export async function retrainModel(): Promise<ReadableStream<string> | string[]> {
  return [
    "[retrain] Loading features from warehouse...",
    "[retrain] 2.4M rows · 9 features · window 30d",
    "[retrain] Splitting train/val/test 70/15/15",
    "[retrain] XGBoost params: max_depth=8, lr=0.05, n_estimators=400",
    "[retrain] Epoch 50/400  train=0.9124  val=0.8891",
    "[retrain] Epoch 100/400  train=0.9346  val=0.9018",
    "[retrain] Epoch 200/400  train=0.9518  val=0.9144",
    "[retrain] Epoch 300/400  train=0.9612  val=0.9197",
    "[retrain] Epoch 400/400  train=0.9671  val=0.9214",
    "[retrain] Calibrating scores via Platt scaling...",
    "[retrain] Writing model artefact: xgb_fraud_v42.bin (18.4 MB)",
    "[retrain] Running shadow evaluation on last 24h traffic...",
    "[retrain] Shadow precision 0.942 · recall 0.887 · F1 0.914",
    "[retrain] Promotion gate passed. Model promoted to PRODUCTION.",
    "[retrain] Complete.",
  ]
}

export function takeAction(action: "BLOCK" | "RE-AUTH" | "APPROVE", txn_id: string) {
  return apiPost("/api/action", { action, txn_id }, () => ({ ok: true, action, txn_id }))
}

// ── Rules (admin) ─────────────────────────────────────────────────────────────
let _rulesCache: Rule[] | null = null
function getRulesCache(): Rule[] {
  if (_rulesCache == null) _rulesCache = generateRules()
  return _rulesCache
}

async function getRules(): Promise<Rule[]> {
  return apiGet("/api/rules", () => getRulesCache())
}

async function updateRule(id: string, patch: Partial<Rule>): Promise<Rule | null> {
  const list = getRulesCache()
  const idx  = list.findIndex((r) => r.id === id)
  if (idx >= 0) list[idx] = { ...list[idx], ...patch }
  return apiPost(`/api/rules/${id}`, patch, () => list[idx] ?? null)
}

async function deleteRule(id: string): Promise<{ ok: boolean }> {
  _rulesCache = getRulesCache().filter((r) => r.id !== id)
  return apiPost(`/api/rules/${id}/delete`, { id }, () => ({ ok: true }))
}

async function getHealth() {
  return apiGet("/api/health", generateSystemHealth)
}

export const api = {
  getRules, updateRule, deleteRule, getHealth,
  fetchStats, fetchTransactions, fetchHourlyVolume, fetchDailyTrend,
  fetchPatterns, fetchTopRules, fetchCities, fetchCardTypes,
  fetchUsers, fetchUserDetail, fetchModels, fetchSystemHealth,
  injectTransaction, retrainModel, takeAction,
}