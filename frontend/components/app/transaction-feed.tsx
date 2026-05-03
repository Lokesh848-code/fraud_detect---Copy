"use client"

import { ArrowRight, Inbox } from "lucide-react"
import { cn } from "@/lib/utils"
import type { Transaction, RiskAction } from "@/lib/types"
import { formatINR, formatTime } from "@/lib/format"

const METHOD_COLORS: Record<string, string> = {
  UPI:  "bg-primary/10 text-primary border-primary/25",
  IMPS: "bg-chart-5/10 text-chart-5 border-chart-5/25",
  NEFT: "bg-hold/10 text-hold border-hold/25",
  RTGS: "bg-safe/10 text-safe border-safe/25",
  CARD: "bg-muted text-muted-foreground border-border",
}

export function TransactionFeed({
  transactions,
  newIds = new Set(),
  selectedId,
  onSelect,
  filter,
  onFilterChange,
  className,
}: {
  transactions: Transaction[]
  /** Set of txn_ids that just arrived — they get a slide-in + pulse highlight */
  newIds?: Set<string>
  selectedId?: string
  onSelect: (t: Transaction) => void
  filter: "ALL" | "HIGH_RISK" | "FLAGGED"
  onFilterChange: (f: "ALL" | "HIGH_RISK" | "FLAGGED") => void
  className?: string
}) {
  const filtered = transactions.filter((t) => {
    if (filter === "ALL")       return true
    if (filter === "HIGH_RISK") return t.action === "BLOCK" || t.risk_score >= 75
    if (filter === "FLAGGED")   return t.action !== "ALLOW"
    return true
  })

  return (
    <div className={cn("surface-card flex flex-col min-h-0", className)}>
      <header className="flex items-center justify-between px-5 py-4 border-b border-border">
        <div>
          <h2 className="text-sm font-semibold tracking-tight">Live Transactions</h2>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            New transaction every 30s · auto-refresh
          </p>
        </div>
        <FilterTabs value={filter} onChange={onFilterChange} />
      </header>

      <div className="flex-1 min-h-0 overflow-y-auto scroll-thin">
        {filtered.length === 0 ? (
          <FeedEmpty onReset={() => onFilterChange("ALL")} />
        ) : (
          <ul>
            {filtered.map((t) => (
              <TransactionRow
                key={t.txn_id}
                txn={t}
                active={t.txn_id === selectedId}
                isNew={newIds.has(t.txn_id)}
                onClick={() => onSelect(t)}
              />
            ))}
          </ul>
        )}
      </div>

      <footer className="px-5 py-2.5 border-t border-border text-[11px] text-muted-foreground mono flex items-center justify-between">
        <span>
          Showing{" "}
          <span className="tabular text-foreground">{filtered.length}</span> of{" "}
          <span className="tabular text-foreground">{transactions.length}</span>
        </span>
        <span>Sorted newest first</span>
      </footer>
    </div>
  )
}

function FilterTabs({
  value,
  onChange,
}: {
  value: "ALL" | "HIGH_RISK" | "FLAGGED"
  onChange: (v: "ALL" | "HIGH_RISK" | "FLAGGED") => void
}) {
  const tabs: { v: typeof value; label: string }[] = [
    { v: "ALL",       label: "All"       },
    { v: "HIGH_RISK", label: "High Risk" },
    { v: "FLAGGED",   label: "Flagged"   },
  ]
  return (
    <div className="inline-flex items-center bg-muted rounded-lg p-0.5 text-xs">
      {tabs.map((t) => (
        <button
          key={t.v}
          onClick={() => onChange(t.v)}
          className={cn(
            "press px-2.5 py-1 rounded-md transition-colors",
            value === t.v
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function TransactionRow({
  txn,
  active,
  isNew,
  onClick,
}: {
  txn:     Transaction
  active?: boolean
  isNew?:  boolean
  onClick?: () => void
}) {
  const borderColor =
    txn.action === "BLOCK" ? "before:bg-block"
    : txn.action === "HOLD" ? "before:bg-hold"
    : "before:bg-safe"

  const amountColor =
    txn.action === "BLOCK" ? "text-block"
    : txn.action === "HOLD" ? "text-hold"
    : "text-foreground"

  const riskBadge =
    txn.action === "BLOCK" ? "badge-neon-block"
    : txn.action === "HOLD" ? "badge-neon-hold"
    : "badge-neon-safe"

  return (
    <li
      onClick={onClick}
      className={cn(
        "relative cursor-pointer border-b border-border-subtle last:border-b-0",
        "before:absolute before:left-0 before:top-0 before:bottom-0 before:w-[3px]",
        borderColor,
        "transition-colors duration-150",
        active
          ? "bg-primary/5 border-l border-primary"
          : "hover:bg-elevated",
        // slide-in + brief highlight for fresh rows
        isNew && "animate-slide-in bg-primary/[0.04]"
      )}
    >
      {/* "NEW" badge for freshly-arrived rows */}
      {isNew && (
        <span className="absolute right-3 top-1/2 -translate-y-1/2 mono text-[9px] font-bold tracking-widest text-primary animate-pulse">
          NEW
        </span>
      )}

      <div className="grid grid-cols-[auto_1fr_auto_auto_auto] items-center gap-3 pl-4 pr-10 py-3">
        {/* TXN ID + time */}
        <div className="min-w-0">
          <div className="mono text-[11px] text-muted-foreground tabular">
            {txn.txn_id.slice(0, 12)}
          </div>
          <div className="mono text-[10px] text-text-muted tabular">
            {formatTime(txn.timestamp)}
          </div>
        </div>

        {/* Sender → Receiver */}
        <div className="min-w-0 flex items-center gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium truncate">{txn.sender_name}</div>
            <div className="mono text-[10px] text-muted-foreground truncate">
              {txn.sender_handle}
            </div>
          </div>
          <ArrowRight className="h-3.5 w-3.5 text-text-muted shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-medium truncate">{txn.receiver_name}</div>
            <div className="mono text-[10px] text-muted-foreground truncate">
              {txn.receiver_handle}
            </div>
          </div>
        </div>

        {/* Amount */}
        <div className={cn("mono tabular text-sm font-semibold text-right", amountColor)}>
          {formatINR(txn.amount)}
        </div>

        {/* Method badge */}
        <span
          className={cn(
            "mono px-2 py-0.5 rounded-md text-[10px] font-semibold border",
            METHOD_COLORS[txn.method] ?? METHOD_COLORS.CARD
          )}
        >
          {txn.method}
        </span>

        {/* Risk score */}
        <span
          className={cn(
            "mono tabular px-2 py-0.5 rounded-full text-[10px] font-semibold",
            riskBadge
          )}
        >
          {txn.risk_score}
        </span>
      </div>
    </li>
  )
}

export function TransactionFeedSkeleton() {
  return (
    <div className="surface-card flex flex-col">
      <div className="flex items-center justify-between px-5 py-4 border-b border-border">
        <div className="space-y-2">
          <div className="h-4 w-32 rounded bg-muted" />
          <div className="h-3 w-48 rounded bg-muted" />
        </div>
        <div className="h-7 w-40 rounded-lg bg-muted" />
      </div>
      <ul>
        {Array.from({ length: 8 }).map((_, i) => (
          <li key={i} className="border-b border-border-subtle py-3 px-4">
            <div className="flex items-center gap-3">
              <div className="h-6 w-16 rounded bg-muted" />
              <div className="flex-1 h-4 rounded bg-muted" />
              <div className="h-4 w-20 rounded bg-muted" />
              <div className="h-5 w-10 rounded bg-muted" />
              <div className="h-5 w-10 rounded-full bg-muted" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function FeedEmpty({ onReset }: { onReset: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div className="h-12 w-12 rounded-full bg-muted inline-flex items-center justify-center mb-3">
        <Inbox className="h-5 w-5 text-muted-foreground" />
      </div>
      <h3 className="text-sm font-semibold">No transactions match this filter</h3>
      <p className="text-xs text-muted-foreground mt-1 max-w-xs">
        Nothing has crossed the threshold in the current window. Reset filters to
        see all live traffic.
      </p>
      <button
        onClick={onReset}
        className="press mt-4 inline-flex items-center gap-1 rounded-lg bg-primary px-3 h-8 text-xs font-medium text-primary-foreground hover:brightness-110"
      >
        Reset filters
      </button>
    </div>
  )
}