"use client"

import {
  Activity, Banknote, Globe2, Users, Network,
  Ban, ShieldAlert, CheckCircle2, FileText,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { RiskGauge } from "@/components/app/risk-gauge"
import type { Transaction, RiskAction } from "@/lib/types"
import { takeAction } from "@/lib/api"
import { toast } from "sonner"
import { formatINR } from "@/lib/format"

const SIGNAL_ICONS: Record<string, React.ReactNode> = {
  velocity:  <Activity  className="h-3.5 w-3.5" />,
  amount:    <Banknote  className="h-3.5 w-3.5" />,
  geo:       <Globe2    className="h-3.5 w-3.5" />,
  behaviour: <Users     className="h-3.5 w-3.5" />,
  network:   <Network   className="h-3.5 w-3.5" />,
}

export function RiskAssessment({
  txn,
  onActionTaken,
}: {
  txn: Transaction | null
  onActionTaken?: (action: RiskAction, txn: Transaction) => void
}) {
  if (!txn) return <RiskAssessmentEmpty />

  const color =
    txn.action === "BLOCK" ? "block" : txn.action === "HOLD" ? "hold" : "safe"
  const verdictColor =
    color === "block" ? "neon-block" : color === "hold" ? "neon-hold" : "neon-safe"

  const handleAction = async (action: "BLOCK" | "RE-AUTH" | "APPROVE") => {
    await takeAction(action, txn.txn_id)
    const actionToState: Record<typeof action, RiskAction> = {
      BLOCK: "BLOCK", "RE-AUTH": "HOLD", APPROVE: "ALLOW",
    }
    toast.success(`${action} executed`, {
      description: `${txn.txn_id} · ${formatINR(txn.amount, { compact: true })}`,
    })
    onActionTaken?.(actionToState[action], txn)
  }

  // ── FIX 1: deduplicate rules_fired so React keys are unique ──────────────
  const uniqueRules = Array.from(new Set(txn.rules_fired ?? []))

  // ── FIX 2: normalise score fields — backend returns 0-1, UI expects 0-100
  // rule_score and graph_score come as fractions (e.g. 0.27); ml_score is 0-1
  // Detect by checking if value <= 1.0 and multiply only then
  const normalise = (v: number) => (v <= 1.0 ? Math.round(v * 100) : Math.round(v))

  const ruleScoreDisplay  = normalise(txn.rule_score  ?? 0)
  const mlScoreDisplay    = normalise(txn.ml_score    ?? 0)
  const graphScoreDisplay = normalise(txn.graph_score ?? 0)

  // Signals are already 0-100 from both backend and mock
  const signals = txn.signals ?? { velocity: 0, amount: 0, geo: 0, behaviour: 0, network: 0 }

  return (
    <div className="surface-card p-5 flex flex-col gap-4 overflow-y-auto scroll-thin">
      {/* Header */}
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold tracking-[0.2em] text-muted-foreground uppercase">
          AI Risk Assessment
        </span>
        <span className="mono text-[10px] text-muted-foreground">{txn.txn_id}</span>
      </div>

      {/* Gauge + verdict */}
      <div className="flex flex-col items-center gap-2">
        <RiskGauge score={txn.risk_score <= 1 ? Math.round(txn.risk_score * 100) : txn.risk_score} />
        <div className={cn("text-sm font-semibold tracking-tight text-center", verdictColor)}>
          {txn.verdict}
        </div>
        <p className="text-xs text-muted-foreground text-center text-pretty max-w-xs">
          {(txn.explanation || "No explanation available.").split(".")[0]}.
        </p>
      </div>

      <div className="border-t border-border" />

      {/* Sub-scores */}
      <div className="space-y-2.5">
        <FillRow label="Rule Score"  value={ruleScoreDisplay}  color="primary" />
        <FillRow label="ML Score"    value={mlScoreDisplay}    color="primary" />
        <FillRow label="Graph Score" value={graphScoreDisplay} color="primary" />
      </div>

      <div className="border-t border-border" />

      {/* Signal bars */}
      <div className="space-y-2">
        {Object.entries(signals).map(([k, v]) => (
          <FillRow
            key={k}
            label={k.charAt(0).toUpperCase() + k.slice(1) + "-Risk"}
            value={typeof v === "number" ? v : 0}
            color={v >= 70 ? "block" : v >= 40 ? "hold" : "safe"}
            icon={SIGNAL_ICONS[k]}
          />
        ))}
      </div>

      <div className="border-t border-border" />

      {/* Rules fired — FIX: use index as part of key to guarantee uniqueness */}
      <div>
        <div className="text-[10px] font-semibold tracking-[0.15em] text-muted-foreground uppercase mb-2">
          Rules Fired
        </div>
        {uniqueRules.length === 0 ? (
          <div className="text-xs text-muted-foreground">No rules triggered</div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {uniqueRules.map((r, i) => (
              <span
                key={`rule-${i}-${r}`}          // ← FIX: composite key, never duplicates
                className={cn(
                  "mono px-2 py-0.5 rounded-md text-[10px] font-medium",
                  color === "block"
                    ? "badge-neon-block"
                    : color === "hold"
                    ? "badge-neon-hold"
                    : "bg-muted text-muted-foreground border border-border"
                )}
              >
                {r}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Compliance */}
      <div>
        <div className="text-[10px] font-semibold tracking-[0.15em] text-muted-foreground uppercase mb-2">
          Compliance
        </div>
        <div className="flex items-center gap-4 text-xs">
          <ComplianceDot label="PMLA"    active={txn.compliance?.pmla ?? false} />
          <ComplianceDot label="STR"     active={txn.compliance?.str  ?? false} />
          <ComplianceDot label="RBI KYC" active={txn.compliance?.kyc  ?? false} />
        </div>
      </div>

      {/* Full LLM explanation — FIX: show full text, not just first sentence */}
      <div className="rounded-lg bg-elevated border border-border-subtle p-3">
        <div className="flex items-center gap-1.5 mb-1.5 text-[10px] font-semibold tracking-widest text-muted-foreground uppercase">
          <FileText className="h-3 w-3" /> LLM Explanation
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed text-pretty">
          {txn.explanation || "No AI explanation available for this transaction."}
        </p>
      </div>

      {/* Transaction metadata */}
      <div className="rounded-lg bg-elevated border border-border-subtle p-3 grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
        <MetaRow label="Sender"   value={txn.sender_name}   />
        <MetaRow label="Receiver" value={txn.receiver_name} />
        <MetaRow label="Amount"   value={formatINR(txn.amount)} />
        <MetaRow label="Method"   value={txn.method}        />
        <MetaRow label="City"     value={txn.city || "—"}   />
        <MetaRow label="Time"     value={new Date(txn.timestamp).toLocaleTimeString("en-IN", { hour12: false })} />
      </div>

      {/* Actions */}
      <div className="grid grid-cols-3 gap-2 pt-1">
        <ActionButton
          onClick={() => handleAction("BLOCK")}
          color="block"
          icon={<Ban className="h-3.5 w-3.5" />}
          label="BLOCK"
        />
        <ActionButton
          onClick={() => handleAction("RE-AUTH")}
          color="hold"
          icon={<ShieldAlert className="h-3.5 w-3.5" />}
          label="RE-AUTH"
        />
        <ActionButton
          onClick={() => handleAction("APPROVE")}
          color="safe"
          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
          label="APPROVE"
        />
      </div>
    </div>
  )
}

// ── Sub-components ────────────────────────────────────────────────────────────

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] text-muted-foreground/60 uppercase tracking-wider mb-0.5">{label}</div>
      <div className="font-medium truncate text-foreground">{value}</div>
    </div>
  )
}

function FillRow({
  label, value, color, icon,
}: {
  label: string
  value: number
  color: "primary" | "block" | "hold" | "safe"
  icon?: React.ReactNode
}) {
  const bg: Record<string, string> = {
    primary: "bg-primary",
    block:   "bg-block",
    hold:    "bg-hold",
    safe:    "bg-safe",
  }
  const safeValue = Math.max(0, Math.min(100, value || 0))
  return (
    <div>
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          {icon}{label}
        </span>
        <span className="mono tabular font-medium text-foreground">{Math.round(safeValue)}</span>
      </div>
      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
        <div
          className={cn("h-full rounded-full transition-[width] duration-500 ease-out", bg[color])}
          style={{ width: `${safeValue}%` }}
        />
      </div>
    </div>
  )
}

function ComplianceDot({ label, active }: { label: string; active: boolean }) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <span className={cn("inline-block h-1.5 w-1.5 rounded-full", active ? "bg-block" : "bg-safe")} />
      <span className="text-muted-foreground">{label}</span>
    </div>
  )
}

function ActionButton({
  onClick, color, icon, label,
}: {
  onClick: () => void
  color: "block" | "hold" | "safe"
  icon: React.ReactNode
  label: string
}) {
  const colorClasses: Record<string, string> = {
    block: "bg-block/10 text-block border-block/30 hover:bg-block/20",
    hold:  "bg-hold/10  text-hold  border-hold/30  hover:bg-hold/20",
    safe:  "bg-safe/10  text-safe  border-safe/30  hover:bg-safe/20",
  }
  return (
    <button
      onClick={onClick}
      className={cn(
        "press inline-flex items-center justify-center gap-1.5 rounded-lg border h-9 text-[11px] font-semibold tracking-wider",
        colorClasses[color]
      )}
    >
      {icon}{label}
    </button>
  )
}

function RiskAssessmentEmpty() {
  return (
    <div className="surface-card p-6 flex flex-col items-center justify-center min-h-[420px] text-center">
      <div className="h-12 w-12 rounded-full bg-primary/10 text-primary inline-flex items-center justify-center mb-3">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h3 className="text-sm font-semibold">No transaction selected</h3>
      <p className="text-xs text-muted-foreground mt-1 max-w-[240px] text-pretty">
        Select a row from the live feed to run the AI risk assessment and review
        signals, rules and compliance flags.
      </p>
    </div>
  )
}

export function RiskAssessmentSkeleton() {
  return (
    <div className="surface-card p-5 space-y-4">
      <div className="h-3 w-24 rounded bg-muted" />
      <div className="h-[180px] rounded bg-muted" />
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="h-3 w-full rounded bg-muted" />
        ))}
      </div>
      <div className="space-y-2">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-3 w-full rounded bg-muted" />
        ))}
      </div>
    </div>
  )
}