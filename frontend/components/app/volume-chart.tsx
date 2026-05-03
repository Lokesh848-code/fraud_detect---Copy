"use client"

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import type { HourlyVolumePoint } from "@/lib/types"
import { formatIndianNumber } from "@/lib/format"

export function VolumeChart({ data }: { data: HourlyVolumePoint[] }) {
  return (
    <div className="surface-card p-5">
      <header className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">
            Transaction Volume — Last 24 Hours
          </h3>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Hourly breakdown · bars coloured by fraud rate threshold
          </p>
        </div>
        <Legend />
      </header>
      <div className="h-[220px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 6, right: 0, bottom: 0, left: -18 }}>
            <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="2 4" vertical={false} />
            <XAxis
              dataKey="hour"
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
              interval={2}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
              tickFormatter={(v) => (v >= 1000 ? `${v / 1000}k` : `${v}`)}
            />
            <Tooltip
              cursor={{ fill: "var(--elevated)" }}
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                fontSize: 11,
                color: "var(--popover-foreground)",
              }}
              labelStyle={{ color: "var(--muted-foreground)", fontSize: 10 }}
              formatter={(v: number, k) => [formatIndianNumber(v), k === "volume" ? "Volume" : "Fraud"]}
            />
            <Bar dataKey="volume" radius={[4, 4, 0, 0]}>
              {data.map((d, i) => {
                const rate = d.fraud / Math.max(1, d.volume)
                const color =
                  rate > 0.05
                    ? "var(--block)"
                    : rate > 0.03
                    ? "var(--hold)"
                    : "var(--primary)"
                return <Cell key={i} fill={color} />
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

function Legend() {
  const items = [
    { color: "var(--primary)", label: "< 3% fraud" },
    { color: "var(--hold)", label: "3 – 5%" },
    { color: "var(--block)", label: "> 5%" },
  ]
  return (
    <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  )
}

export function VolumeChartSkeleton() {
  return (
    <div className="surface-card p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="space-y-2">
          <div className="h-4 w-56 rounded bg-muted" />
          <div className="h-3 w-44 rounded bg-muted" />
        </div>
        <div className="h-3 w-40 rounded bg-muted" />
      </div>
      <div className="h-[220px] rounded bg-muted" />
    </div>
  )
}
