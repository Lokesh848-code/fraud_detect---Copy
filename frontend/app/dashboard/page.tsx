"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { ShieldCheck, Ban, Clock, Coins } from "lucide-react"
import { TopBar } from "@/components/app/top-bar"
import { StatCard, StatCardSkeleton } from "@/components/app/stat-card"
import {
  TransactionFeed,
  TransactionFeedSkeleton,
} from "@/components/app/transaction-feed"
import {
  RiskAssessment,
  RiskAssessmentSkeleton,
} from "@/components/app/risk-assessment"
import { VolumeChart, VolumeChartSkeleton } from "@/components/app/volume-chart"
import { InjectPanel } from "@/components/app/inject-panel"
import {
  fetchStats,
  fetchTransactions,
  fetchHourlyVolume,
} from "@/lib/api"
import type {
  DashboardStats,
  HourlyVolumePoint,
  Transaction,
} from "@/lib/types"
import { formatCompactNumber, formatINR, formatIndianNumber } from "@/lib/format"

// ── How often (ms) the live ticker fires ─────────────────────────────────────
const POLL_INTERVAL_MS = 5_000

export default function DashboardPage() {
  const [loading, setLoading]       = useState(true)
  const [stats, setStats]           = useState<DashboardStats | null>(null)
  const [txns, setTxns]             = useState<Transaction[]>([])
  const [hourly, setHourly]         = useState<HourlyVolumePoint[]>([])
  const [selectedId, setSelectedId] = useState<string | undefined>()
  const [filter, setFilter]         = useState<"ALL" | "HIGH_RISK" | "FLAGGED">("ALL")
  const [lastUpdated, setLastUpdated] = useState<number>(Date.now())
  const [newIds, setNewIds]         = useState<Set<string>>(new Set())
  const [error, setError]           = useState<string | null>(null)

  // Ticker countdown display (optional — shows "next in Xs" in TopBar)
  const [tickerCountdown, setTickerCountdown] = useState(POLL_INTERVAL_MS / 1000)
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // ── Initial load + 15s backend poll ────────────────────────────────────────
  const loadAll = useCallback(async () => {
    try {
      const [s, t, h] = await Promise.all([
        fetchStats(),
        fetchTransactions(40),
        fetchHourlyVolume(),
      ])
      setError(null)
      setStats(s)
      setTxns((prev) => {
        const previousIds = new Set(prev.map((txn) => txn.txn_id))
        const incomingIds = t.filter((txn) => !previousIds.has(txn.txn_id)).map((txn) => txn.txn_id)
        if (incomingIds.length > 0) {
          setNewIds((old) => new Set([...Array.from(old), ...incomingIds]))
          setTimeout(() => {
            setNewIds((old) => {
              const next = new Set(old)
              incomingIds.forEach((id) => next.delete(id))
              return next
            })
          }, 900)
        }
        return t
      })
      setHourly(h)
      setLastUpdated(Date.now())
      setSelectedId((current) => current || t[0]?.txn_id)
      setTickerCountdown(POLL_INTERVAL_MS / 1000)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load live backend data.")
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadAll() }, [loadAll])

  useEffect(() => {
    const id = setInterval(loadAll, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [loadAll])

  // ── 30-second live ticker: push a new transaction to the top of the feed ───
  // ── Countdown timer (cosmetic — shows "next in Xs") ───────────────────────
  useEffect(() => {
    countdownRef.current = setInterval(() => {
      setTickerCountdown((c) => (c <= 1 ? POLL_INTERVAL_MS / 1000 : c - 1))
    }, 1000)
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current)
    }
  }, [])

  // ── Selected transaction ───────────────────────────────────────────────────
  const selected = useMemo(
    () => txns.find((t) => t.txn_id === selectedId) ?? null,
    [txns, selectedId]
  )

  // ── Manual inject (from InjectPanel) ──────────────────────────────────────
  const onInjected = useCallback((txn: Transaction) => {
    setTxns((prev) => [txn, ...prev].slice(0, 60))
    setNewIds((prev) => new Set(prev).add(txn.txn_id))
    setSelectedId(txn.txn_id)
    setTimeout(() => {
      setNewIds((prev) => {
        const n = new Set(prev)
        n.delete(txn.txn_id)
        return n
      })
    }, 700)
  }, [])

  return (
    <>
      <TopBar
        title="Fraud Shield"
        breadcrumb={`Operations · Real-time decisioning · next update in ${tickerCountdown}s`}
        lastUpdatedEpoch={lastUpdated}
        notifCount={5}
      />

      <main className="flex-1 p-4 md:p-6 space-y-6">
        {error && (
          <section className="rounded-lg border border-block/35 bg-block/10 p-4 text-sm text-block">
            <div className="font-semibold">Live backend data unavailable</div>
            <p className="mt-1 text-muted-foreground">
              {error} No frontend sample data is being used.
            </p>
          </section>
        )}

        {/* Stat cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {loading || !stats ? (
            Array.from({ length: 4 }).map((_, i) => <StatCardSkeleton key={i} />)
          ) : (
            <>
              <StatCard
                label="Transactions Processed"
                value={formatIndianNumber(stats.processed)}
                icon={<ShieldCheck className="h-4 w-4" />}
                trend={stats.processed_trend}
                accent="primary"
                sparkline={[8, 12, 9, 14, 18, 15, 21, 19, 24]}
              />
              <StatCard
                label="Fraud Blocked"
                value={formatIndianNumber(stats.blocked)}
                icon={<Ban className="h-4 w-4" />}
                trend={stats.blocked_trend}
                accent="block"
                neon
                sparkline={[3, 5, 4, 6, 8, 6, 9, 11, 9]}
              />
              <StatCard
                label="Under Manual Review"
                value={formatIndianNumber(stats.under_review)}
                icon={<Clock className="h-4 w-4" />}
                trend={stats.under_review_trend}
                accent="hold"
                sparkline={[12, 9, 14, 11, 13, 10, 15, 12, 14]}
              />
              <StatCard
                label="Capital Protected"
                value={formatINR(stats.capital_saved, { compact: true })}
                icon={<Coins className="h-4 w-4" />}
                trend={stats.capital_saved_trend}
                accent="safe"
                sparkline={[2, 4, 6, 5, 7, 9, 8, 10, 12]}
              />
            </>
          )}
        </section>

        {/* Feed + Risk Assessment */}
        <section className="grid grid-cols-1 xl:grid-cols-[1.62fr_1fr] gap-6">
          {loading ? (
            <TransactionFeedSkeleton />
          ) : (
            <TransactionFeed
              transactions={txns}
              newIds={newIds}
              selectedId={selectedId}
              onSelect={(t) => setSelectedId(t.txn_id)}
              filter={filter}
              onFilterChange={setFilter}
              className="min-h-[640px]"
            />
          )}
          {loading ? (
            <RiskAssessmentSkeleton />
          ) : (
            <RiskAssessment
              txn={selected}
              onActionTaken={(action, txn) => {
                setTxns((prev) =>
                  prev.map((p) =>
                    p.txn_id === txn.txn_id
                      ? {
                          ...p,
                          action,
                          verdict:
                            action === "BLOCK"
                              ? "BLOCKED — HIGH RISK FRAUD"
                              : action === "HOLD"
                              ? "HOLD — MANUAL REVIEW REQUIRED"
                              : "APPROVED — NORMAL PATTERN",
                        }
                      : p
                  )
                )
              }}
            />
          )}
        </section>

        {/* Volume chart + Inject */}
        <section className="grid grid-cols-1 xl:grid-cols-[1.85fr_1fr] gap-6">
          {loading ? <VolumeChartSkeleton /> : <VolumeChart data={hourly} />}
          <InjectPanel onInjected={onInjected} />
        </section>
      </main>
    </>
  )
}

export { formatCompactNumber }
