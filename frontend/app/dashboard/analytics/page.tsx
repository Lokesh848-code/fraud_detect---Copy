"use client"

import { useCallback, useEffect, useState } from "react"
import {
  Bar, BarChart, CartesianGrid, Cell,
  Line, LineChart, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts"
import {
  BarChart3, TrendingUp, Activity, MapPin,
  CreditCard, ShieldAlert, RefreshCw,
} from "lucide-react"
import { TopBar } from "@/components/app/top-bar"
import {
  fetchCities, fetchCardTypes, fetchDailyTrend,
  fetchHourlyVolume, fetchPatterns, fetchTopRules,
} from "@/lib/api"
import type {
  CardTypeStat, CityStat, DailyTrendPoint,
  HourlyVolumePoint, PatternSlice,
} from "@/lib/types"
import { cn } from "@/lib/utils"
import { formatCompactNumber, formatIndianNumber, formatINR } from "@/lib/format"

// Recharts tooltip style — matches the dark theme
const TIP: React.CSSProperties = {
  background: "var(--popover)",
  border: "1px solid var(--border)",
  borderRadius: 8,
  fontSize: 11,
  color: "var(--popover-foreground)",
  boxShadow: "0 4px 20px rgba(0,0,0,0.4)",
}
const POLL_INTERVAL_MS = 5_000

export default function AnalyticsPage() {
  const [loading, setLoading]   = useState(true)
  const [daily, setDaily]       = useState<DailyTrendPoint[]>([])
  const [hourly, setHourly]     = useState<HourlyVolumePoint[]>([])
  const [patterns, setPatterns] = useState<PatternSlice[]>([])
  const [rules, setRules]       = useState<{ name: string; count: number }[]>([])
  const [cities, setCities]     = useState<CityStat[]>([])
  const [cards, setCards]       = useState<CardTypeStat[]>([])
  const [lastUpdated, setLastUpdated] = useState(Date.now())

  // Derived KPIs computed from the loaded data
  const [kpis, setKpis] = useState({
    peakHour: "—", peakVolume: 0,
    topCity: "—",  topCityRate: 0,
    topRule: "—",  topRuleCount: 0,
    highestFraudCard: "—", highestFraudRate: 0,
  })

  const load = useCallback(async () => {
    setLoading((current) => current)
    const [d, h, p, r, c, ct] = await Promise.all([
      fetchDailyTrend(),
      fetchHourlyVolume(),
      fetchPatterns(),
      fetchTopRules(),
      fetchCities(),
      fetchCardTypes(),
    ])

    setDaily(d)
    setHourly(h)
    setPatterns(p)

    // /api/rules/top returns {rule, count} from backend; mock returns {name, count}
    const normRules = (r as any[]).map((x: any) => ({
      name:  x.name ?? x.rule ?? "Unknown",
      count: x.count ?? 0,
    }))
    setRules(normRules)
    setCities(c)

    // /api/cards returns {type, transactions, fraud} — same as mock
    setCards(ct)

    setLastUpdated(Date.now())
    setLoading(false)

    // Compute KPIs
    const peak     = [...h].sort((a, b) => b.volume - a.volume)[0]
    const topCity  = [...c].sort((a, b) => b.fraud_rate - a.fraud_rate)[0]
    const topRule  = normRules[0]
    const topCard  = [...ct]
      .map(x => ({ ...x, rate: x.fraud / Math.max(x.transactions, 1) }))
      .sort((a, b) => b.rate - a.rate)[0]

    setKpis({
      peakHour:         peak?.hour        ?? "—",
      peakVolume:       peak?.volume      ?? 0,
      topCity:          topCity?.city     ?? "—",
      topCityRate:      topCity?.fraud_rate ?? 0,
      topRule:          topRule?.name     ?? "—",
      topRuleCount:     topRule?.count    ?? 0,
      highestFraudCard: topCard?.type     ?? "—",
      highestFraudRate: topCard ? topCard.rate * 100 : 0,
    })
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, POLL_INTERVAL_MS)
    return () => clearInterval(id)
  }, [load])

  return (
    <>
      <TopBar
        title="Fraud Shield"
        breadcrumb="Trends · Patterns · Network intelligence"
        lastUpdatedEpoch={lastUpdated}
      />

      <main className="flex-1 p-4 md:p-6 space-y-6">

        {/* ── KPI strip ── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              label: "Peak Hour",
              value: loading ? "—" : kpis.peakHour,
              sub:   loading ? "" : `${formatIndianNumber(kpis.peakVolume)} txns`,
              icon:  <Activity    className="h-4 w-4"/>,
              cls:   "text-primary",
            },
            {
              label: "Highest Risk City",
              value: loading ? "—" : kpis.topCity,
              sub:   loading ? "" : `${kpis.topCityRate.toFixed(2)}% fraud rate`,
              icon:  <MapPin      className="h-4 w-4"/>,
              cls:   "text-block",
            },
            {
              label: "Top Rule Fired",
              value: loading ? "—" : kpis.topRule.replace(/_/g, " "),
              sub:   loading ? "" : `${formatIndianNumber(kpis.topRuleCount)} triggers`,
              icon:  <ShieldAlert className="h-4 w-4"/>,
              cls:   "text-hold",
            },
            {
              label: "Highest Risk Instrument",
              value: loading ? "—" : kpis.highestFraudCard,
              sub:   loading ? "" : `${kpis.highestFraudRate.toFixed(2)}% fraud rate`,
              icon:  <CreditCard  className="h-4 w-4"/>,
              cls:   "text-safe",
            },
          ].map(k => (
            <div key={k.label} className="surface-card px-4 py-3 flex items-start gap-3">
              <span className={cn("mt-0.5 opacity-70 shrink-0", k.cls)}>{k.icon}</span>
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
                  {k.label}
                </div>
                <div className="font-semibold text-sm truncate">{k.value}</div>
                <div className="text-[11px] text-muted-foreground mono truncate">{k.sub}</div>
              </div>
            </div>
          ))}
        </div>

        {/* ── Charts row 1 ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Daily Trend */}
          <ChartCard
            title="Daily Trend"
            subtitle="Transactions vs blocked — last 7 days"
            icon={<TrendingUp className="h-4 w-4"/>}
            loading={loading}
            onRefresh={load}
          >
            <ResponsiveContainer width="100%" height={240}>
              <LineChart data={daily} margin={{top:8,right:8,left:-18,bottom:0}}>
                <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="2 4" vertical={false}/>
                <XAxis dataKey="date" tickLine={false} axisLine={false}
                  tick={{fill:"var(--muted-foreground)",fontSize:10}}/>
                <YAxis tickLine={false} axisLine={false}
                  tick={{fill:"var(--muted-foreground)",fontSize:10}}
                  tickFormatter={v => formatCompactNumber(v)}/>
                <Tooltip contentStyle={TIP} labelStyle={{color:"var(--muted-foreground)",fontSize:10}}
                  formatter={(v:number) => formatIndianNumber(v)}/>
                <Line type="monotone" dataKey="transactions" stroke="var(--primary)" strokeWidth={2}
                  dot={{fill:"var(--primary)",r:3}} activeDot={{r:5}}/>
                <Line type="monotone" dataKey="blocked" stroke="var(--block)" strokeWidth={2}
                  dot={{fill:"var(--block)",r:3}} activeDot={{r:5}}/>
              </LineChart>
            </ResponsiveContainer>
            <Legend items={[
              {color:"var(--primary)",label:"Transactions"},
              {color:"var(--block)",  label:"Blocked"},
            ]}/>
          </ChartCard>

          {/* Hourly Volume */}
          <ChartCard
            title="Hourly Volume"
            subtitle="Transaction volume + fraud overlay — last 24 h"
            icon={<BarChart3 className="h-4 w-4"/>}
            loading={loading}
            onRefresh={load}
          >
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={hourly} margin={{top:8,right:8,left:-18,bottom:0}}>
                <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="2 4" vertical={false}/>
                <XAxis dataKey="hour" tickLine={false} axisLine={false}
                  tick={{fill:"var(--muted-foreground)",fontSize:10}} interval={3}/>
                <YAxis tickLine={false} axisLine={false}
                  tick={{fill:"var(--muted-foreground)",fontSize:10}}
                  tickFormatter={v => formatCompactNumber(v)}/>
                <Tooltip cursor={{fill:"var(--elevated)"}} contentStyle={TIP}
                  formatter={(v:number) => formatIndianNumber(v)}/>
                <Bar dataKey="volume" fill="var(--primary)" radius={[3,3,0,0]}/>
                <Bar dataKey="fraud"  fill="var(--block)"   radius={[3,3,0,0]}/>
              </BarChart>
            </ResponsiveContainer>
            <Legend items={[
              {color:"var(--primary)",label:"Volume"},
              {color:"var(--block)",  label:"Fraud"},
            ]}/>
          </ChartCard>

          {/* Fraud Patterns */}
          <ChartCard
            title="Fraud Patterns"
            subtitle="Distribution by attack type"
            icon={<ShieldAlert className="h-4 w-4"/>}
            loading={loading}
            onRefresh={load}
          >
            {patterns.length === 0 ? (
              <EmptyChart message="No pattern data yet — run the simulation to populate."/>
            ) : (
              <div className="flex items-center gap-4">
                <ResponsiveContainer width="55%" height={220}>
                  <PieChart>
                    <Pie data={patterns} dataKey="value"
                      innerRadius={52} outerRadius={82}
                      stroke="var(--card)" strokeWidth={2} paddingAngle={2}>
                      {patterns.map((p,i) => <Cell key={i} fill={p.color}/>)}
                    </Pie>
                    <Tooltip contentStyle={TIP}
                      formatter={(v:number) => [`${v}%`, "Share"]}/>
                  </PieChart>
                </ResponsiveContainer>
                <ul className="flex-1 space-y-2.5">
                  {patterns.map(p => (
                    <li key={p.name} className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-2 text-muted-foreground truncate">
                        <span className="h-2 w-2 rounded-sm shrink-0"
                          style={{background:p.color}}/>
                        {p.name}
                      </span>
                      <span className="mono tabular font-semibold ml-2">{p.value}%</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </ChartCard>

          {/* Top Rules */}
          <ChartCard
            title="Top Rules Fired"
            subtitle="Most frequently triggered detection rules"
            icon={<Activity className="h-4 w-4"/>}
            loading={loading}
            onRefresh={load}
          >
            {rules.length === 0 ? (
              <EmptyChart message="No rule data yet — transactions will populate this."/>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={rules.slice(0,8)} layout="vertical"
                  margin={{top:0,right:8,left:8,bottom:0}}>
                  <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="2 4" horizontal={false}/>
                  <XAxis type="number" tickLine={false} axisLine={false}
                    tick={{fill:"var(--muted-foreground)",fontSize:10}}
                    tickFormatter={v => formatCompactNumber(v)}/>
                  <YAxis type="category" dataKey="name" tickLine={false} axisLine={false}
                    tick={{fill:"var(--muted-foreground)",fontSize:9,
                           fontFamily:"var(--font-mono)"}}
                    width={150}/>
                  <Tooltip contentStyle={TIP}
                    formatter={(v:number) => [formatIndianNumber(v),"Triggers"]}/>
                  <Bar dataKey="count" fill="var(--primary)" radius={[0,4,4,0]}
                    label={false}/>
                </BarChart>
              </ResponsiveContainer>
            )}
          </ChartCard>
        </div>

        {/* ── Charts row 2 ── */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Top Cities */}
          <div className="surface-card">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold tracking-tight">Top Cities by Fraud Rate</h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Transaction volume · inline fraud % · colour by severity
                </p>
              </div>
              <MapPin className="h-4 w-4 text-muted-foreground"/>
            </div>

            {loading ? (
              <div className="divide-y divide-border-subtle">
                {Array.from({length:8}).map((_,i) => (
                  <div key={i} className="px-5 py-3 flex items-center gap-4">
                    <div className="h-3 w-20 rounded bg-muted flex-1"/>
                    <div className="h-2 w-32 rounded bg-muted"/>
                    <div className="h-3 w-10 rounded bg-muted"/>
                  </div>
                ))}
              </div>
            ) : cities.length === 0 ? (
              <EmptyChart message="No city data yet."/>
            ) : (
              <div className="divide-y divide-border-subtle">
                {cities.slice(0,10).map(c => {
                  const max = Math.max(...cities.map(x => x.fraud_rate), 0.01)
                  const pct = Math.min(100, (c.fraud_rate / max) * 100)
                  const barCls = c.fraud_rate > 3 ? "bg-block"
                               : c.fraud_rate > 1.5 ? "bg-hold" : "bg-safe"
                  return (
                    <div key={c.city}
                      className="px-5 py-3 grid grid-cols-[1.2fr_1fr_1.6fr_56px] items-center gap-4">
                      <span className="text-xs font-medium truncate">{c.city}</span>
                      <span className="mono tabular text-xs text-muted-foreground">
                        {formatIndianNumber(c.transactions)}
                      </span>
                      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                        <div className={cn("h-full rounded-full transition-[width] duration-300", barCls)}
                          style={{width:`${pct}%`}}/>
                      </div>
                      <span className={cn(
                        "mono tabular text-xs font-bold text-right",
                        c.fraud_rate > 3 ? "text-block" :
                        c.fraud_rate > 1.5 ? "text-hold" : "text-safe"
                      )}>
                        {c.fraud_rate.toFixed(2)}%
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Payment Method Breakdown */}
          <div className="surface-card">
            <div className="px-5 py-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold tracking-tight">Payment Method Breakdown</h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Volume, fraud count & fraud rate by instrument
                </p>
              </div>
              <CreditCard className="h-4 w-4 text-muted-foreground"/>
            </div>

            <table className="w-full text-sm">
              <thead>
                <tr className="text-[10px] uppercase tracking-widest text-muted-foreground">
                  <th className="text-left px-5 py-3">Instrument</th>
                  <th className="text-right px-5 py-3">Volume</th>
                  <th className="text-right px-5 py-3">Fraud</th>
                  <th className="text-right px-5 py-3">Rate</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({length:5}).map((_,i) => (
                    <tr key={i} className="border-t border-border-subtle">
                      {Array.from({length:4}).map((__,j) => (
                        <td key={j} className="px-5 py-3">
                          <div className="h-3 rounded bg-muted"/>
                        </td>
                      ))}
                    </tr>
                  ))
                ) : cards.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-xs text-muted-foreground">
                      No card data yet.
                    </td>
                  </tr>
                ) : (
                  cards.map(c => {
                    const rate = (c.fraud / Math.max(c.transactions, 1)) * 100
                    return (
                      <tr key={c.type}
                        className="border-t border-border-subtle hover:bg-elevated transition-colors">
                        <td className="px-5 py-3 text-sm font-medium">{c.type}</td>
                        <td className="px-5 py-3 text-right mono tabular">
                          {formatIndianNumber(c.transactions)}
                        </td>
                        <td className="px-5 py-3 text-right mono tabular text-block">
                          {formatIndianNumber(c.fraud)}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <span className={cn(
                            "mono inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold",
                            rate > 2.5 ? "badge-neon-block" :
                            rate > 1.2 ? "badge-neon-hold"  : "badge-neon-safe"
                          )}>
                            {rate.toFixed(2)}%
                          </span>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

      </main>
    </>
  )
}

// ── Shared sub-components ─────────────────────────────────────────────────────

function ChartCard({
  title, subtitle, icon, loading, onRefresh, children,
}: {
  title: string; subtitle: string; icon: React.ReactNode
  loading: boolean; onRefresh: () => void
  children: React.ReactNode
}) {
  return (
    <div className="surface-card p-5">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-muted-foreground opacity-70">{icon}</span>
            <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5 ml-6">{subtitle}</p>
        </div>
        <button onClick={onRefresh}
          className="press h-7 w-7 inline-flex items-center justify-center rounded-lg border border-border hover:border-primary/40">
          <RefreshCw className="h-3 w-3 text-muted-foreground"/>
        </button>
      </div>
      {loading
        ? <div className="h-[240px] rounded-lg bg-muted animate-pulse"/>
        : children
      }
    </div>
  )
}

function Legend({ items }: { items: {color:string; label:string}[] }) {
  return (
    <div className="flex items-center gap-4 mt-3 text-[10px] text-muted-foreground">
      {items.map(i => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-sm" style={{background:i.color}}/>
          {i.label}
        </span>
      ))}
    </div>
  )
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="h-[200px] flex items-center justify-center text-xs text-muted-foreground text-center px-6">
      {message}
    </div>
  )
}
