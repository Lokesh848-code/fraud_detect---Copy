"use client"

import { ArrowDown, ArrowUp } from "lucide-react"
import { cn } from "@/lib/utils"

export function StatCard({
  label,
  value,
  icon,
  trend,
  trendLabel = "vs yesterday",
  accent = "primary",
  neon = false,
  sparkline,
}: {
  label: string
  value: string
  icon: React.ReactNode
  trend: number
  trendLabel?: string
  accent?: "primary" | "block" | "hold" | "safe"
  neon?: boolean
  sparkline?: number[]
}) {
  const accentClasses: Record<string, { bar: string; icon: string; text: string }> = {
    primary: { bar: "bg-primary", icon: "bg-primary/15 text-primary", text: "text-primary" },
    block: { bar: "bg-block", icon: "bg-block/15 text-block", text: "text-block" },
    hold: { bar: "bg-hold", icon: "bg-hold/15 text-hold", text: "text-hold" },
    safe: { bar: "bg-safe", icon: "bg-safe/15 text-safe", text: "text-safe" },
  }
  const a = accentClasses[accent]
  const trendUp = trend >= 0

  return (
    <div className="surface-card relative overflow-hidden p-5">
      <div className={cn("absolute left-0 top-0 right-0 h-[2px]", a.bar)} />
      <div className="flex items-start justify-between">
        <div
          className={cn(
            "inline-flex h-9 w-9 items-center justify-center rounded-lg",
            a.icon
          )}
        >
          {icon}
        </div>
        {sparkline && <Sparkline points={sparkline} color={accent} />}
      </div>
      <div className="mt-5">
        <div
          className={cn(
            "mono tabular text-[28px] leading-none font-semibold tracking-tight",
            neon && accent === "block" && "neon-block"
          )}
        >
          {value}
        </div>
        <div className="mt-2 text-xs text-muted-foreground">{label}</div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-[11px]">
        <span
          className={cn(
            "inline-flex items-center gap-0.5 mono tabular font-medium",
            trendUp ? "text-safe" : "text-block"
          )}
        >
          {trendUp ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
          {Math.abs(trend).toFixed(1)}%
        </span>
        <span className="text-muted-foreground">{trendLabel}</span>
      </div>
    </div>
  )
}

function Sparkline({ points, color }: { points: number[]; color: string }) {
  if (!points.length) return null
  const w = 64
  const h = 24
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  const coords = points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * w
      const y = h - ((p - min) / span) * h
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(" ")

  const strokeColor: Record<string, string> = {
    primary: "var(--primary)",
    block: "var(--block)",
    hold: "var(--hold)",
    safe: "var(--safe)",
  }

  return (
    <svg width={w} height={h} className="opacity-80">
      <polyline
        fill="none"
        stroke={strokeColor[color] ?? "currentColor"}
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  )
}

export function StatCardSkeleton() {
  return (
    <div className="surface-card p-5">
      <div className="h-[2px] w-full bg-muted -mt-5 -mx-5 mb-5" />
      <div className="flex items-start justify-between">
        <div className="h-9 w-9 rounded-lg bg-muted" />
        <div className="h-6 w-16 rounded bg-muted" />
      </div>
      <div className="mt-5 h-7 w-24 rounded bg-muted" />
      <div className="mt-2 h-3 w-20 rounded bg-muted" />
      <div className="mt-4 h-3 w-28 rounded bg-muted" />
    </div>
  )
}
