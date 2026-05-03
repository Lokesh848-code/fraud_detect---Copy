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
import { generateTransaction } from "@/lib/mock"
import type {
  DashboardStats,
  HourlyVolumePoint,
  Transaction,
} from "@/lib/types"
import { formatCompactNumber, formatINR, formatIndianNumber } from "@/lib/format"

// ── How often (ms) the live ticker fires ─────────────────────────────────────
const LIVE_TICKER_MS = 30_000   // 30 seconds
const POLL_INTERVAL_MS = 15_000 // 15 seconds backend poll

export default function DashboardPage() {
  const [loading, setLoading]       = useState(true)
  const [stats, setStats]           = useState<DashboardStats | null>(null)
  const [txns, setTxns]             = useState<Transaction[]>([])
  const [hourly, setHourly]         = useState<HourlyVolumePoint[]>([])
  const [selectedId, setSelectedId] = useState<string | undefined>()
  const [filter, setFilter]         = useState<"ALL" | "HIGH_RISK" | "FLAGGED">("ALL")
  const [lastUpdated, setLastUpdated] = useState<number>(Date.now())
  const [newIds, setNewIds]         = useState<Set<string>>(new Set())

  // Ticker countdown display (optional — shows "next in Xs" in TopBar)
  const [tickerCountdown, setTickerCountdown] = useState(LIVE_TICKER_MS / 1000)
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // ── Initial load + 15s backend poll ────────────────────────────────────────
  const loadAll = useCallback(async () => {
    const [s, t, h] = await Promise.all([
      fetchStats(),
      fetchTransactions(40),
      fetchHourlyVolume(),
    ])
    setStats(s)
    setTxns(t)
    setHourly(h)
    setLastUpdated(Date.now())
    if (!selectedId && t.length) setSelectedId(t[0].txn_id)
    setLoading(false)
  }, [selectedId])

  useEffect(() => { loadAll() }, [loadAll])

  useEffect(() => {
    const id = setInterval(loadAll, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [loadAll])

  // ── 30-second live ticker: push a new transaction to the top of the feed ───
  const pushNewTransaction = useCallback(() => {
    // Generate a realistic transaction (fallback — backend live data used when connected)
    const txn = generateTransaction()
    setTxns((prev) => [txn, ...prev].slice(0, 60))
    setNewIds((prev) => new Set(prev).add(txn.txn_id))
    setSelectedId(txn.txn_id)

    // Remove the "new" highlight after the slide-in animation completes
    setTimeout(() => {
      setNewIds((prev) => {
        const n = new Set(prev)
        n.delete(txn.txn_id)
        return n
      })
    }, 700)

    // Update stats counters locally so they feel live
    setStats((prev) => {
      if (!prev) return prev
      const isBlock = txn.action === "BLOCK"
      const isHold  = txn.action === "HOLD"
      return {
        ...prev,
        processed:    prev.processed + 1,
        blocked:      isBlock ? prev.blocked + 1 : prev.blocked,
        under_review: isHold  ? prev.under_review + 1 : prev.under_review,
        capital_saved: isBlock
          ? prev.capital_saved + txn.amount
          : prev.capital_saved,
      }
    })

    setLastUpdated(Date.now())
    setTickerCountdown(LIVE_TICKER_MS / 1000)
  }, [])

  useEffect(() => {
    const tickerId = setInterval(pushNewTransaction, LIVE_TICKER_MS)
    return () => clearInterval(tickerId)
  }, [pushNewTransaction])

  // ── Countdown timer (cosmetic — shows "next in Xs") ───────────────────────
  useEffect(() => {
    countdownRef.current = setInterval(() => {
      setTickerCountdown((c) => (c <= 1 ? LIVE_TICKER_MS / 1000 : c - 1))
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
        title="Live Dashboard"
        breadcrumb={`Operations · Real-time decisioning · next update in ${tickerCountdown}s`}
        lastUpdatedEpoch={lastUpdated}
        notifCount={5}
      />

      <main className="flex-1 p-4 md:p-6 space-y-6">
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