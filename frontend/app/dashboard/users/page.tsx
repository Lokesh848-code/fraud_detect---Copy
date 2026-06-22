"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import {
  Search, MapPin, ArrowRight, UserX, RefreshCw,
  Shield, ShieldAlert, ShieldCheck, AlertTriangle,
  CreditCard, TrendingUp, Clock,
} from "lucide-react"
import { TopBar } from "@/components/app/top-bar"
import { fetchUsers, fetchUserDetail } from "@/lib/api"
import type { Transaction } from "@/lib/types"
import { cn } from "@/lib/utils"
import {
  formatINR, formatIndianNumber, formatDateTime, getInitials,
} from "@/lib/format"
import { SlideOver } from "@/components/app/slide-over"

// ── Backend /api/users returns this shape ─────────────────────────────────────
interface BackendUser {
  user_id:            string
  card_id:            string
  avg_30d:            number
  usual_city:         string
  total_transactions: number
  fraud_count:        number
  risk_score_avg:     number
  last_transaction:   string | null
}

// ── Normalised shape the UI uses ──────────────────────────────────────────────
interface UserProfile {
  user_id:          string
  card_id:          string
  display_name:     string
  avg_30d:          number
  usual_city:       string
  total_txns:       number
  fraud_count:      number
  risk_score_avg:   number
  last_transaction: string | null
  risk:             "HIGH" | "MEDIUM" | "LOW"
}

// Deterministic name from numeric user_id — same id → same name every time
const FN = ["Aarav","Vivaan","Aditya","Arjun","Sai","Ishaan","Anaya","Diya","Saanvi","Navya","Rohan","Priya","Rahul","Neha","Karan","Tanvi","Meera","Ramesh","Suresh","Kavya","Divya","Pooja","Farhan","Zara","Ravi","Deepak","Lakshmi","Prakash","Venkat","Amit","Rohit","Mohit","Nikhil","Gaurav","Varun","Dev","Arun","Swati","Jyoti","Sachin"]
const LN = ["Sharma","Verma","Patel","Iyer","Menon","Nair","Reddy","Rao","Singh","Kumar","Das","Mukherjee","Agarwal","Gupta","Jain","Shah","Kapoor","Mishra","Pandey","Tiwari","Krishnamurthy","Subramaniam","Pillai","Khan","Siddiqui","Choudhary","Yadav","Desai","Mehta","Naidu","Raju","Prasad","Murthy","Patil","Banerjee","Dutta","Roy","Chopra","Bose","Ghosh"]
const POLL_INTERVAL_MS = 5_000

function toName(uid: string): string {
  const n = Math.abs(parseInt(uid.replace(/\D/g, "") || "0", 10))
  return `${FN[n % FN.length]} ${LN[Math.floor(n / FN.length) % LN.length]}`
}

function deriveRisk(u: BackendUser): "HIGH" | "MEDIUM" | "LOW" {
  if (u.risk_score_avg >= 0.65 || u.fraud_count >= 3) return "HIGH"
  if (u.risk_score_avg >= 0.35 || u.fraud_count >= 1) return "MEDIUM"
  return "LOW"
}

function normalise(u: any): UserProfile {
  // Handles live backend user summary shapes.
  if ("total_transactions" in u) {
    const b = u as BackendUser
    return {
      user_id: b.user_id, card_id: b.card_id,
      display_name: toName(b.user_id),
      avg_30d: b.avg_30d ?? 0,
      usual_city: b.usual_city || "Unknown",
      total_txns: b.total_transactions ?? 0,
      fraud_count: b.fraud_count ?? 0,
      risk_score_avg: b.risk_score_avg ?? 0,
      last_transaction: b.last_transaction ?? null,
      risk: deriveRisk(b),
    }
  }
  return {
    user_id: u.user_id, card_id: "",
    display_name: u.display_name ?? toName(u.user_id),
    avg_30d: u.avg_spend ?? 0,
    usual_city: u.usual_city ?? "Unknown",
    total_txns: u.txns ?? 0,
    fraud_count: u.frauds ?? 0,
    risk_score_avg: 0,
    last_transaction: null,
    risk: u.risk ?? "LOW",
  }
}

// ─────────────────────────────────────────────────────────────────────────────
export default function UsersPage() {
  const [loading, setLoading]             = useState(true)
  const [users, setUsers]                 = useState<UserProfile[]>([])
  const [query, setQuery]                 = useState("")
  const [riskFilter, setRiskFilter]       = useState<"ALL" | "HIGH" | "MEDIUM" | "LOW">("ALL")
  const [selected, setSelected]           = useState<UserProfile | null>(null)
  const [detail, setDetail]               = useState<{ transactions: any[] } | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [lastUpdated, setLastUpdated]     = useState(Date.now())

  const load = useCallback(async () => {
    setLoading(true)
    const raw = (await fetchUsers()) as any[]
    setUsers(raw.map(normalise))
    setLoading(false)
    setLastUpdated(Date.now())
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [load])

  const counts = useMemo(() => ({
    total:  users.length,
    high:   users.filter(u => u.risk === "HIGH").length,
    medium: users.filter(u => u.risk === "MEDIUM").length,
    low:    users.filter(u => u.risk === "LOW").length,
  }), [users])

  const filtered = useMemo(() => {
    let list = riskFilter === "ALL" ? users : users.filter(u => u.risk === riskFilter)
    if (query.trim()) {
      const q = query.toLowerCase()
      list = list.filter(u =>
        u.display_name.toLowerCase().includes(q) ||
        u.user_id.toLowerCase().includes(q) ||
        u.usual_city.toLowerCase().includes(q)
      )
    }
    return list
  }, [users, query, riskFilter])

  const openUser = async (u: UserProfile) => {
    setSelected(u)
    setDetail(null)
    setDetailLoading(true)
    const d = (await fetchUserDetail(u.user_id)) as any
    setDetail(d)
    setDetailLoading(false)
  }

  return (
    <>
      <TopBar
        title="Fraud Shield"
        breadcrumb="Profiles · Risk scoring · Transaction history"
        lastUpdatedEpoch={lastUpdated}
      />

      <main className="flex-1 p-4 md:p-6 space-y-5">

        {/* ── Summary strip ── */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Total Profiles",  val: counts.total,  icon: <Shield        className="h-4 w-4"/>, cls: "text-primary" },
            { label: "High Risk",       val: counts.high,   icon: <ShieldAlert   className="h-4 w-4"/>, cls: "text-block"   },
            { label: "Medium Risk",     val: counts.medium, icon: <AlertTriangle className="h-4 w-4"/>, cls: "text-hold"    },
            { label: "Low Risk",        val: counts.low,    icon: <ShieldCheck   className="h-4 w-4"/>, cls: "text-safe"    },
          ].map(s => (
            <div key={s.label} className="surface-card px-4 py-3 flex items-center gap-3">
              <span className={cn("opacity-70 shrink-0", s.cls)}>{s.icon}</span>
              <div>
                <div className="mono tabular text-2xl font-bold leading-none">
                  {loading ? "—" : formatIndianNumber(s.val)}
                </div>
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">
                  {s.label}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ── Search + filter bar ── */}
        <div className="surface-card p-3 flex flex-wrap items-center gap-2">
          <div className="flex-1 min-w-[220px] flex items-center gap-2 px-3 h-9 rounded-lg bg-elevated border border-border focus-within:border-primary transition-colors">
            <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0"/>
            <input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search by name, user ID or city…"
              className="flex-1 bg-transparent outline-none text-sm"
            />
            {query && (
              <button onClick={() => setQuery("")}
                className="press text-[10px] text-muted-foreground hover:text-foreground">
                CLEAR
              </button>
            )}
          </div>

          {/* Risk tabs */}
          <div className="inline-flex items-center bg-muted rounded-lg p-0.5 text-xs">
            {(["ALL","HIGH","MEDIUM","LOW"] as const).map(r => (
              <button key={r} onClick={() => setRiskFilter(r)}
                className={cn(
                  "press px-2.5 py-1 rounded-md transition-colors",
                  riskFilter === r
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}>
                {r}
              </button>
            ))}
          </div>

          <button onClick={load}
            className="press h-9 w-9 inline-flex items-center justify-center rounded-lg border border-border bg-card hover:border-primary/40">
            <RefreshCw className="h-3.5 w-3.5 text-muted-foreground"/>
          </button>

          <span className="mono text-[11px] text-muted-foreground">
            {filtered.length} / {users.length} profiles
          </span>
        </div>

        {/* ── Cards grid ── */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {Array.from({length: 9}).map((_,i) => <SkeletonCard key={i}/>)}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState onClear={() => { setQuery(""); setRiskFilter("ALL") }}/>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filtered.map(u => (
              <UserCard key={u.user_id} user={u} onClick={() => openUser(u)}/>
            ))}
          </div>
        )}
      </main>

      {/* ── Slide-over detail ── */}
      <SlideOver
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.display_name ?? ""}
        widthClass="w-full sm:w-[480px] md:w-[560px]"
      >
        {selected && (
          <div className="p-5 space-y-5">

            {/* Avatar + meta */}
            <div className="flex items-center gap-3">
              <div className={cn(
                "h-12 w-12 rounded-full inline-flex items-center justify-center text-sm font-bold shrink-0",
                selected.risk === "HIGH"   ? "bg-block/15 text-block" :
                selected.risk === "MEDIUM" ? "bg-hold/15  text-hold"  :
                                             "bg-primary/15 text-primary"
              )}>
                {getInitials(selected.display_name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-base font-semibold truncate">{selected.display_name}</div>
                <div className="mono text-xs text-muted-foreground">{selected.user_id}</div>
              </div>
              <RiskBadge risk={selected.risk}/>
            </div>

            {/* Stat tiles */}
            <div className="grid grid-cols-2 gap-2">
              <Tile label="Total Transactions" value={formatIndianNumber(selected.total_txns)}/>
              <Tile label="Fraud Incidents"    value={String(selected.fraud_count)}
                    accent={selected.fraud_count > 0 ? "block" : undefined}/>
              <Tile label="Avg Transaction"    value={formatINR(selected.avg_30d, {compact:true})}/>
              <Tile label="Home City"          value={selected.usual_city}
                    icon={<MapPin className="h-3 w-3"/>}/>
            </div>

            {/* Risk score bar */}
            <div className="rounded-lg border border-border-subtle bg-elevated p-3 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold">
                  Avg Risk Score
                </span>
                <span className="mono font-bold">
                  {Math.round((selected.risk_score_avg ?? 0) * 100)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  style={{width: `${Math.min((selected.risk_score_avg ?? 0) * 100, 100)}%`}}
                  className={cn("h-full rounded-full transition-[width] duration-700",
                    selected.risk === "HIGH" ? "bg-block" :
                    selected.risk === "MEDIUM" ? "bg-hold" : "bg-safe"
                  )}
                />
              </div>
            </div>

            {/* Footer meta */}
            <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
              {selected.card_id && (
                <span className="flex items-center gap-2">
                  <CreditCard className="h-3 w-3 shrink-0"/>
                  Card ID: <span className="mono text-foreground">{selected.card_id}</span>
                </span>
              )}
              {selected.last_transaction && (
                <span className="flex items-center gap-2">
                  <Clock className="h-3 w-3 shrink-0"/>
                  Last transaction: <span className="mono text-foreground">
                    {formatDateTime(selected.last_transaction)}
                  </span>
                </span>
              )}
            </div>

            {/* Transaction history table */}
            <div>
              <div className="text-[10px] font-semibold tracking-widest text-muted-foreground uppercase mb-2">
                Transaction History
              </div>
              {detailLoading ? (
                <div className="space-y-2">
                  {Array.from({length:6}).map((_,i) => (
                    <div key={i} className="h-10 rounded bg-muted"/>
                  ))}
                </div>
              ) : !detail || (detail.transactions ?? []).length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  No transactions found yet.
                  <br/>
                  <span className="opacity-60">
                    Run the simulation to generate activity for this user.
                  </span>
                </div>
              ) : (
                <div className="rounded-lg border border-border overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-elevated">
                      <tr className="text-[10px] uppercase tracking-widest text-muted-foreground">
                        <th className="text-left px-3 py-2">TXN ID</th>
                        <th className="text-left px-3 py-2">Receiver</th>
                        <th className="text-right px-3 py-2">Amount</th>
                        <th className="text-left px-3 py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detail.transactions ?? []).map((t: any, i: number) => {
                        const id  = t.txn_id || t.id || t.transaction_id || `row-${i}`
                        const amt = t.amount  ?? t.transaction_amt_inr ?? 0
                        const act = t.action  ?? "ALLOW"
                        const rec = t.receiver_name || t.card_id || "—"
                        return (
                          <tr key={`${id}-${i}`}
                            className="border-t border-border-subtle hover:bg-elevated transition-colors">
                            <td className="px-3 py-2 mono tabular text-[11px]">
                              {String(id).slice(0,12)}
                            </td>
                            <td className="px-3 py-2 text-[11px] max-w-[120px] truncate">
                              {rec}
                            </td>
                            <td className="px-3 py-2 text-right mono tabular">
                              {formatINR(amt)}
                            </td>
                            <td className="px-3 py-2">
                              <span className={cn(
                                "mono text-[10px] font-semibold px-2 py-0.5 rounded-md",
                                act === "BLOCK" ? "badge-neon-block" :
                                act === "HOLD"  ? "badge-neon-hold"  : "badge-neon-safe"
                              )}>
                                {act}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

          </div>
        )}
      </SlideOver>
    </>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────

function UserCard({ user, onClick }: { user: UserProfile; onClick: () => void }) {
  const fraudPct = user.total_txns > 0
    ? ((user.fraud_count / user.total_txns) * 100).toFixed(1)
    : "0.0"
  return (
    <button onClick={onClick} className={cn(
      "surface-card text-left p-5 flex flex-col gap-4 press",
      "hover:-translate-y-0.5 hover:border-primary/40 transition-[transform,border-color] duration-200",
      user.risk === "HIGH" && "border-block/20"
    )}>
      <div className="flex items-start gap-3">
        <div className={cn(
          "h-11 w-11 rounded-full inline-flex items-center justify-center text-sm font-bold shrink-0",
          user.risk === "HIGH"   ? "bg-block/15 text-block" :
          user.risk === "MEDIUM" ? "bg-hold/15  text-hold"  :
                                   "bg-primary/15 text-primary"
        )}>
          {getInitials(user.display_name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate">{user.display_name}</div>
          <div className="mono text-[11px] text-muted-foreground truncate">{user.user_id}</div>
        </div>
        <RiskBadge risk={user.risk}/>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <Tile label="Txns"      value={formatIndianNumber(user.total_txns)}/>
        <Tile label="Frauds"    value={`${user.fraud_count} (${fraudPct}%)`}
              accent={user.fraud_count > 0 ? "block" : undefined}/>
        <Tile label="Avg spend" value={formatINR(user.avg_30d, {compact:true})}/>
      </div>

      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <MapPin className="h-3 w-3"/> {user.usual_city}
        </span>
        <span className="inline-flex items-center gap-1 text-primary">
          View profile <ArrowRight className="h-3 w-3"/>
        </span>
      </div>
    </button>
  )
}

function RiskBadge({ risk }: { risk: "HIGH" | "MEDIUM" | "LOW" }) {
  return (
    <span className={cn(
      "mono shrink-0 inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold",
      risk === "HIGH" ? "badge-neon-block" : risk === "MEDIUM" ? "badge-neon-hold" : "badge-neon-safe"
    )}>
      {risk}
    </span>
  )
}

function Tile({ label, value, icon, accent }: {
  label: string; value: string; icon?: React.ReactNode; accent?: "block"
}) {
  return (
    <div className="rounded-lg border border-border-subtle bg-elevated px-2.5 py-2">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1">
        {icon}{label}
      </div>
      <div className={cn(
        "mono tabular text-sm font-semibold mt-0.5 truncate",
        accent === "block" && "text-block"
      )}>
        {value}
      </div>
    </div>
  )
}

function SkeletonCard() {
  return (
    <div className="surface-card p-5 space-y-4">
      <div className="flex items-start gap-3">
        <div className="h-11 w-11 rounded-full bg-muted shrink-0"/>
        <div className="flex-1 space-y-2 pt-1">
          <div className="h-3 w-28 rounded bg-muted"/>
          <div className="h-3 w-20 rounded bg-muted"/>
        </div>
        <div className="h-5 w-12 rounded bg-muted"/>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {Array.from({length:3}).map((_,i) => <div key={i} className="h-12 rounded bg-muted"/>)}
      </div>
      <div className="flex justify-between">
        <div className="h-3 w-24 rounded bg-muted"/>
        <div className="h-3 w-16 rounded bg-muted"/>
      </div>
    </div>
  )
}

function EmptyState({ onClear }: { onClear: () => void }) {
  return (
    <div className="surface-card p-12 flex flex-col items-center justify-center text-center">
      <div className="h-12 w-12 rounded-full bg-muted inline-flex items-center justify-center mb-3">
        <UserX className="h-5 w-5 text-muted-foreground"/>
      </div>
      <h3 className="text-sm font-semibold">No users match</h3>
      <p className="text-xs text-muted-foreground mt-1 max-w-sm">
        Try a different name, ID or city, or reset all filters.
      </p>
      <button onClick={onClear}
        className="press mt-4 inline-flex items-center gap-1 rounded-lg bg-primary px-3 h-8 text-xs font-medium text-primary-foreground hover:brightness-110">
        Reset filters
      </button>
    </div>
  )
}
