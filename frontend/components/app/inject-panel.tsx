"use client"

import { useState } from "react"
import { Zap, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { injectTransaction } from "@/lib/api"
import { toast } from "sonner"
import type { Transaction } from "@/lib/types"
import { formatINR } from "@/lib/format"

const FRAUD_TYPES = [
  { key: "normal", label: "Normal Payment", color: "safe" },
  { key: "suspicious", label: "Suspicious", color: "hold" },
  { key: "mule", label: "Mule Network", color: "block" },
  { key: "sim_swap", label: "SIM Swap", color: "block" },
  { key: "takeover", label: "Account Takeover", color: "block" },
  { key: "phish", label: "Phishing", color: "hold" },
] as const

export function InjectPanel({
  onInjected,
}: {
  onInjected: (txn: Transaction) => void
}) {
  const [selected, setSelected] = useState<string>("mule")
  const [loading, setLoading] = useState(false)

  const run = async () => {
    setLoading(true)
    try {
      const txn = (await injectTransaction(selected)) as unknown as Transaction
      onInjected(txn)
      toast.success("Transaction injected", {
        description: `${txn.txn_id} · ${formatINR(txn.amount, { compact: true })} · ${txn.verdict}`,
      })
    } catch {
      toast.error("Injection failed", { description: "Could not reach simulator." })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="surface-card p-5 flex flex-col h-full">
      <div>
        <h3 className="text-sm font-semibold tracking-tight">Inject Transaction</h3>
        <p className="text-[11px] text-muted-foreground mt-0.5">
          Simulate a live transaction of a chosen pattern through the decisioning engine.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2 mt-4">
        {FRAUD_TYPES.map((f) => {
          const active = selected === f.key
          const colorClasses: Record<string, string> = {
            safe: "border-safe/40 bg-safe/10 text-safe",
            hold: "border-hold/40 bg-hold/10 text-hold",
            block: "border-block/40 bg-block/10 text-block",
          }
          return (
            <button
              key={f.key}
              onClick={() => setSelected(f.key)}
              className={cn(
                "press text-left text-xs rounded-lg border px-3 py-2.5 transition-colors",
                active
                  ? colorClasses[f.color]
                  : "border-border text-muted-foreground hover:border-muted-foreground/40 hover:text-foreground"
              )}
            >
              <div className="font-medium">{f.label}</div>
              <div className="mono text-[10px] opacity-80 mt-0.5">{f.key}</div>
            </button>
          )
        })}
      </div>

      <div className="flex-1" />

      <button
        onClick={run}
        disabled={loading}
        className={cn(
          "press mt-5 h-11 inline-flex items-center justify-center gap-2 rounded-lg",
          "bg-primary text-primary-foreground text-sm font-semibold tracking-wide",
          "hover:brightness-110 disabled:opacity-70 disabled:cursor-not-allowed"
        )}
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
        {loading ? "INJECTING..." : "INJECT TRANSACTION"}
      </button>
    </div>
  )
}
