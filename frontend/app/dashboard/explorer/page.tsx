"use client"

import { useEffect, useMemo, useState } from "react"
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Download,
  RotateCcw,
  Search,
  SearchX,
} from "lucide-react"
import { TopBar } from "@/components/app/top-bar"
import { cn } from "@/lib/utils"
import { fetchTransactions } from "@/lib/api"
import type { RiskAction, Transaction } from "@/lib/types"
import { formatDateTime, formatINR } from "@/lib/format"
import { SlideOver } from "@/components/app/slide-over"
import { RiskAssessment } from "@/components/app/risk-assessment"
import { toast } from "sonner"

const METHOD_COLORS: Record<string, string> = {
  UPI: "bg-primary/10 text-primary border-primary/25",
  IMPS: "bg-chart-5/10 text-chart-5 border-chart-5/25",
  NEFT: "bg-hold/10 text-hold border-hold/25",
  RTGS: "bg-safe/10 text-safe border-safe/25",
  CARD: "bg-muted text-muted-foreground border-border",
}

const PAGE_SIZE = 12
const POLL_INTERVAL_MS = 5_000

export default function ExplorerPage() {
  const [loading, setLoading] = useState(true)
  const [all, setAll] = useState<Transaction[]>([])
  const [page, setPage] = useState(1)
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [actionFilter, setActionFilter] = useState<"" | RiskAction>("")
  const [cityFilter, setCityFilter] = useState("")
  const [amountMin, setAmountMin] = useState("")
  const [amountMax, setAmountMax] = useState("")
  const [selected, setSelected] = useState<Transaction | null>(null)
  const [lastUpdated, setLastUpdated] = useState(Date.now())

  useEffect(() => {
    const load = async () => {
      const t = await fetchTransactions(120)
      setAll(t)
      setLoading(false)
      setLastUpdated(Date.now())
    }
    load()
    const id = setInterval(load, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [])

  const filtered = useMemo(() => {
    return all.filter((t) => {
      if (actionFilter && t.action !== actionFilter) return false
      if (cityFilter && !t.city.toLowerCase().includes(cityFilter.toLowerCase())) return false
      if (amountMin && t.amount < Number(amountMin)) return false
      if (amountMax && t.amount > Number(amountMax)) return false
      if (dateFrom) {
        const from = new Date(dateFrom).getTime()
        if (new Date(t.timestamp).getTime() < from) return false
      }
      if (dateTo) {
        const to = new Date(dateTo).getTime() + 86400000
        if (new Date(t.timestamp).getTime() > to) return false
      }
      return true
    })
  }, [all, actionFilter, cityFilter, amountMin, amountMax, dateFrom, dateTo])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const paginated = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  const summary = useMemo(() => {
    const blocked = filtered.filter((t) => t.action === "BLOCK").length
    const hold = filtered.filter((t) => t.action === "HOLD").length
    const allow = filtered.filter((t) => t.action === "ALLOW").length
    return { blocked, hold, allow, total: filtered.length }
  }, [filtered])

  const reset = () => {
    setDateFrom("")
    setDateTo("")
    setActionFilter("")
    setCityFilter("")
    setAmountMin("")
    setAmountMax("")
    setPage(1)
  }

  const exportCsv = () => {
    const headers = [
      "txn_id","timestamp","sender","receiver","amount","method","city","action","risk_score",
    ]
    const rows = filtered.map((t) =>
      [t.txn_id, t.timestamp, t.sender_name, t.receiver_name, t.amount, t.method, t.city, t.action, t.risk_score].join(",")
    )
    const blob = new Blob([[headers.join(","), ...rows].join("\n")], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `fraudshield_transactions_${new Date().toISOString().split("T")[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success("Export ready", {
      description: `${filtered.length} rows written to CSV.`,
    })
  }

  return (
    <>
      <TopBar
        title="Fraud Shield"
        breadcrumb="Search · Filter · Drill into any transaction"
        lastUpdatedEpoch={lastUpdated}
        notifCount={2}
      />
      <main className="flex-1 p-4 md:p-6 space-y-4">
        {/* Filter bar */}
        <section className="surface-card p-4">
          <div className="grid grid-cols-1 md:grid-cols-[repeat(6,minmax(0,1fr))_auto] gap-3">
            <LabelInput label="Date from" type="date" value={dateFrom} onChange={setDateFrom} />
            <LabelInput label="Date to" type="date" value={dateTo} onChange={setDateTo} />
            <LabelSelect
              label="Action"
              value={actionFilter}
              onChange={(v) => setActionFilter(v as any)}
              options={[
                { v: "", label: "All actions" },
                { v: "ALLOW", label: "Allow" },
                { v: "HOLD", label: "Hold" },
                { v: "BLOCK", label: "Block" },
              ]}
            />
            <LabelInput label="City" value={cityFilter} onChange={setCityFilter} placeholder="Mumbai" />
            <LabelInput
              label="Min amount"
              type="number"
              value={amountMin}
              onChange={setAmountMin}
              placeholder="0"
            />
            <LabelInput
              label="Max amount"
              type="number"
              value={amountMax}
              onChange={setAmountMax}
              placeholder="10,00,000"
            />
            <div className="flex items-end gap-2">
              <button
                onClick={() => setPage(1)}
                className="press h-9 inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-foreground px-3 text-xs font-semibold"
              >
                <Search className="h-3.5 w-3.5" /> Search
              </button>
              <button
                onClick={reset}
                className="press h-9 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium hover:border-muted-foreground/40"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            </div>
          </div>
        </section>

        {/* Summary + export */}
        <section className="flex items-center justify-between gap-3 px-1">
          <div className="text-xs text-muted-foreground">
            Showing <span className="text-foreground mono tabular">{filtered.length}</span> results
            <span className="mx-2 text-text-muted">·</span>
            <span className="mono tabular text-block">{summary.blocked} BLOCKED</span>
            <span className="mx-2 text-text-muted">·</span>
            <span className="mono tabular text-hold">{summary.hold} HOLD</span>
            <span className="mx-2 text-text-muted">·</span>
            <span className="mono tabular text-safe">{summary.allow} ALLOW</span>
          </div>
          <button
            onClick={exportCsv}
            className="press h-9 inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-medium hover:border-muted-foreground/40"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
        </section>

        {/* Table */}
        <section className="surface-card overflow-hidden">
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card z-10">
                <tr className="text-[10px] uppercase tracking-widest text-muted-foreground">
                  <Th>TXN ID</Th>
                  <Th>Time</Th>
                  <Th>Sender</Th>
                  <Th align="right">Amount</Th>
                  <Th>Method</Th>
                  <Th>City</Th>
                  <Th>Risk</Th>
                  <Th>Action</Th>
                  <Th className="w-10"> </Th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 10 }).map((_, i) => <SkeletonRow key={i} />)
                ) : paginated.length === 0 ? (
                  <tr>
                    <td colSpan={9}>
                      <EmptyRow onReset={reset} />
                    </td>
                  </tr>
                ) : (
                  paginated.map((t, i) => (
                    <tr
                      key={t.txn_id}
                      onClick={() => setSelected(t)}
                      className={cn(
                        "border-t border-border-subtle cursor-pointer transition-colors duration-150",
                        i % 2 === 0 ? "bg-transparent" : "bg-elevated/40",
                        "hover:bg-elevated"
                      )}
                    >
                      <Td>
                        <span className="mono text-xs text-muted-foreground tabular">{t.txn_id}</span>
                      </Td>
                      <Td>
                        <span className="mono text-xs tabular">{formatDateTime(t.timestamp)}</span>
                      </Td>
                      <Td>
                        <div className="text-xs font-medium truncate max-w-[160px]">{t.sender_name}</div>
                        <div className="mono text-[10px] text-muted-foreground truncate max-w-[160px]">
                          {t.sender_handle}
                        </div>
                      </Td>
                      <Td align="right">
                        <span
                          className={cn(
                            "mono tabular font-semibold",
                            t.action === "BLOCK"
                              ? "text-block"
                              : t.action === "HOLD"
                              ? "text-hold"
                              : "text-foreground"
                          )}
                        >
                          {formatINR(t.amount)}
                        </span>
                      </Td>
                      <Td>
                        <span
                          className={cn(
                            "mono inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold border",
                            METHOD_COLORS[t.method]
                          )}
                        >
                          {t.method}
                        </span>
                      </Td>
                      <Td>
                        <span className="text-xs text-muted-foreground">{t.city}</span>
                      </Td>
                      <Td>
                        <RiskMeter value={t.risk_score} action={t.action} />
                      </Td>
                      <Td>
                        <ActionBadge action={t.action} />
                      </Td>
                      <Td>
                        <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                      </Td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-border">
            <span className="text-xs text-muted-foreground mono tabular">
              Page {safePage} of {totalPages}
            </span>
            <nav className="inline-flex items-center gap-1">
              <PageBtn disabled={safePage === 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="h-3.5 w-3.5" />
                Previous
              </PageBtn>
              {buildPageNumbers(safePage, totalPages).map((p, i) =>
                p === "…" ? (
                  <span key={i} className="px-2 text-xs text-muted-foreground">
                    …
                  </span>
                ) : (
                  <button
                    key={i}
                    onClick={() => setPage(p as number)}
                    className={cn(
                      "press h-8 min-w-[32px] inline-flex items-center justify-center rounded-md text-xs mono tabular",
                      p === safePage
                        ? "bg-primary text-primary-foreground"
                        : "text-muted-foreground hover:text-foreground hover:bg-elevated"
                    )}
                  >
                    {p}
                  </button>
                )
              )}
              <PageBtn
                disabled={safePage === totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </PageBtn>
            </nav>
          </div>
        </section>
      </main>

      <SlideOver
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Transaction · ${selected.txn_id}` : ""}
      >
        {selected && (
          <div className="p-5">
            <RiskAssessment txn={selected} />
          </div>
        )}
      </SlideOver>
    </>
  )
}

function buildPageNumbers(current: number, total: number): (number | "…")[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages: (number | "…")[] = [1]
  if (current > 3) pages.push("…")
  const start = Math.max(2, current - 1)
  const end = Math.min(total - 1, current + 1)
  for (let i = start; i <= end; i++) pages.push(i)
  if (current < total - 2) pages.push("…")
  pages.push(total)
  return pages
}

function Th({
  children,
  align = "left",
  className,
}: {
  children: React.ReactNode
  align?: "left" | "right"
  className?: string
}) {
  return (
    <th
      className={cn(
        "px-4 py-3 font-semibold",
        align === "right" ? "text-right" : "text-left",
        className
      )}
    >
      {children}
    </th>
  )
}

function Td({
  children,
  align = "left",
}: {
  children: React.ReactNode
  align?: "left" | "right"
}) {
  return (
    <td className={cn("px-4 py-2.5 align-middle", align === "right" ? "text-right" : "text-left")}>
      {children}
    </td>
  )
}

function LabelInput({
  label,
  value,
  onChange,
  type = "text",
  placeholder,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  type?: string
  placeholder?: string
}) {
  return (
    <label className="block">
      <span className="block text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
        {label}
      </span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-9 bg-elevated border border-border rounded-lg px-2.5 text-xs outline-none focus:border-primary transition-colors"
      />
    </label>
  )
}

function LabelSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { v: string; label: string }[]
}) {
  return (
    <label className="block">
      <span className="block text-[10px] uppercase tracking-widest text-muted-foreground mb-1">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full h-9 bg-elevated border border-border rounded-lg px-2 text-xs outline-none focus:border-primary transition-colors"
      >
        {options.map((o) => (
          <option key={o.v} value={o.v}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function RiskMeter({ value, action }: { value: number; action: RiskAction }) {
  const color =
    action === "BLOCK" ? "bg-block" : action === "HOLD" ? "bg-hold" : "bg-safe"
  const displayValue = value <= 1 ? Math.round(value * 100) : Math.round(value)
  return (
    <div className="flex items-center gap-2 min-w-[84px]">
      <div className="h-1.5 w-12 rounded-full bg-muted overflow-hidden">
        <div className={cn("h-full", color)} style={{ width: `${displayValue}%` }} />
      </div>
      <span className="mono tabular text-xs">{displayValue}</span>
    </div>
  )
}

function ActionBadge({ action }: { action: RiskAction }) {
  const cls =
    action === "BLOCK"
      ? "badge-neon-block"
      : action === "HOLD"
      ? "badge-neon-hold"
      : "badge-neon-safe"
  return (
    <span className={cn("mono inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold", cls)}>
      {action}
    </span>
  )
}

function PageBtn({
  children,
  onClick,
  disabled,
}: {
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "press h-8 inline-flex items-center gap-1 px-2 rounded-md text-xs text-muted-foreground hover:text-foreground hover:bg-elevated",
        disabled && "opacity-40 pointer-events-none"
      )}
    >
      {children}
    </button>
  )
}

function SkeletonRow() {
  return (
    <tr className="border-t border-border-subtle">
      {Array.from({ length: 9 }).map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="h-3 w-full rounded bg-muted" />
        </td>
      ))}
    </tr>
  )
}

function EmptyRow({ onReset }: { onReset: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div className="h-12 w-12 rounded-full bg-muted inline-flex items-center justify-center mb-3">
        <SearchX className="h-5 w-5 text-muted-foreground" />
      </div>
      <h3 className="text-sm font-semibold">No transactions found</h3>
      <p className="text-xs text-muted-foreground mt-1 max-w-sm">
        No records match the current filters. Widen your date range, clear the city
        filter or reset everything to start fresh.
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
