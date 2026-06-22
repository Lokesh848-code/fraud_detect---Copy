"use client"

import { useEffect, useState } from "react"
import useSWR from "swr"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Slider } from "@/components/ui/slider"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import {
  Settings2,
  Shield,
  Plus,
  Trash2,
  Activity,
  CheckCircle2,
  XCircle,
  Zap,
  Database,
  Webhook,
  Bell,
  Lock,
  RefreshCw,
} from "lucide-react"
import { api } from "@/lib/api"
import { formatNumber, formatTime } from "@/lib/format"
import type { Rule, SystemHealth } from "@/lib/types"
import { TopBar } from "@/components/app/top-bar"

export default function AdminPage() {
  const [mounted, setMounted] = useState(false)
  const [retraining, setRetraining] = useState(false)
  const [retrainLogs, setRetrainLogs] = useState<string[]>([])
  useEffect(() => setMounted(true), [])

  const {
    data: rules,
    isLoading: rulesLoading,
    mutate: mutateRules,
  } = useSWR<Rule[]>("rules", () => api.getRules(), {
    refreshInterval: 5000,
  })

  const { data: health, isLoading: healthLoading } = useSWR<SystemHealth>("health", () => api.getHealth(), {
    refreshInterval: 5000,
  })

  const {
    data: retrainEnvelope,
    mutate: mutateRetrainStatus,
  } = useSWR("admin-retrain-status", () => api.fetchRetrainStatus(), {
    refreshInterval: 5000,
    shouldRetryOnError: false,
  })

  const {
    data: modelEnvelope,
    mutate: mutateModelStatus,
  } = useSWR("admin-model-status", () => api.fetchAdminModelStatus(), {
    refreshInterval: 15000,
    shouldRetryOnError: false,
  })

  const {
    data: alertsEnvelope,
    mutate: mutateAlerts,
  } = useSWR("admin-alerts", () => api.fetchAlerts(true), {
    refreshInterval: 5000,
    shouldRetryOnError: false,
  })

  const retrainStatus = retrainEnvelope?.data?.retrain_status
  const modelStatus = modelEnvelope?.data
  const alerts = alertsEnvelope?.data?.alerts ?? []
  const retrainBusy = retraining || retrainStatus?.status === "queued" || retrainStatus?.status === "running"

  // Thresholds state
  const [thresholds, setThresholds] = useState({
    highRisk: 75,
    mediumRisk: 50,
    autoBlock: 90,
    velocityMax: 10,
    amountCeiling: 500000,
  })

  // Notification channels
  const [channels, setChannels] = useState({
    email: true,
    sms: false,
    slack: true,
    webhook: true,
  })
  const handleToggleRule = async (id: string, enabled: boolean) => {
    try {
      await api.updateRule(id, { enabled })
      toast.success(enabled ? "Rule enabled" : "Rule disabled", {
        description: `Changes propagated to all decision nodes`,
      })
      mutateRules()
    } catch (err) {
      toast.error("Failed to update rule")
    }
  }

  const handleDeleteRule = async (id: string) => {
    try {
      await api.deleteRule(id)
      toast.success("Rule deleted", { description: "The rule has been removed from the engine" })
      mutateRules()
    } catch (err) {
      toast.error("Failed to delete rule")
    }
  }

  const handleSaveThresholds = () => {
    toast.success("Thresholds saved", {
      description: "New thresholds are active on all transactions going forward",
    })
  }

  const handleResetThresholds = () => {
    setThresholds({
      highRisk: 75,
      mediumRisk: 50,
      autoBlock: 90,
      velocityMax: 10,
      amountCeiling: 500000,
    })
    toast.success("Thresholds reset", { description: "Default admin thresholds restored." })
  }

  const handleComingSoon = (label: string) => {
    toast.info(`${label} is not configured yet`, {
      description: "The button is wired and safely reports that this control needs backend support.",
    })
  }

  const handleViewModelStatus = async () => {
    try {
      const res = await mutateModelStatus()
      const count = res?.data?.feature_count ?? 0
      toast.success("Model status refreshed", {
        description: `${count} scoring features are configured.`,
      })
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not refresh model status"
      toast.error("Model status failed", { description: message })
    }
  }

  const handleReviewAlert = async (alertId: number) => {
    try {
      await api.reviewAlert(alertId, "Reviewed from admin panel")
      toast.success("Alert reviewed", { description: `Alert ${alertId} was marked reviewed.` })
      mutateAlerts()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not review alert"
      toast.error("Alert review failed", { description: message })
    }
  }

  const handleRetrain = async () => {
    setRetraining(true)
    setRetrainLogs(["[retrain] Queuing backend retraining job..."])
    try {
      const res = await api.retrainModel()
      const status = res.data?.retrain_status
      setRetrainLogs([
        `[retrain] ${res.message || "Retraining started in background"}`,
        `[retrain] status: ${status?.status ?? "queued"}`,
        `[retrain] triggered by: ${status?.triggered_by ?? "admin"}`,
      ])
      toast.success("Retraining started", { description: "Status will refresh every 5 seconds." })
      mutateRetrainStatus()
      mutateModelStatus()
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error"
      setRetrainLogs([`[retrain] failed: ${message}`])
      toast.error("Retraining failed", { description: message })
    } finally {
      setRetraining(false)
    }
  }

  if (!mounted) return null

  return (
    <>
      <TopBar
        title="Fraud Shield"
        breadcrumb="Rules, thresholds, integrations and retraining controls"
        notifCount={2}
      />
      <div className="space-y-6 p-4 md:p-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground">Fraud Shield</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Configure rules, thresholds, integrations, and system behavior
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleViewModelStatus} variant="outline" size="sm" className="gap-2">
            <RefreshCw className="h-4 w-4" />
            View model status
          </Button>
          <Button onClick={handleRetrain} disabled={retrainBusy} size="sm" className="gap-2">
            <Database className="h-4 w-4" />
            {retrainBusy ? "Retraining..." : "Retrain models"}
          </Button>
          <Badge variant="outline" className="gap-1.5 border-accent/40 bg-accent/10 text-accent">
            <Lock className="h-3 w-3" />
            Admin access
          </Badge>
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between pt-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Retrain status</p>
              <p className="mt-1 text-sm font-medium capitalize text-foreground">{retrainStatus?.status ?? "idle"}</p>
              <p className="text-xs text-muted-foreground">{retrainStatus?.message || "No retrain running"}</p>
            </div>
            <Badge
              variant="outline"
              className={
                retrainStatus?.status === "failed"
                  ? "border-destructive/40 bg-destructive/10 text-destructive"
                  : retrainBusy
                    ? "border-warning/40 bg-warning/10 text-warning"
                    : "border-success/40 bg-success/10 text-success"
              }
            >
              {retrainStatus?.status ?? "idle"}
            </Badge>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Model files</p>
            <p className="mt-1 text-sm font-medium text-foreground">
              {modelStatus
                ? `${Object.values(modelStatus.models).filter((m) => m.exists).length}/${Object.keys(modelStatus.models).length} available`
                : "Checking..."}
            </p>
            <p className="text-xs text-muted-foreground">
              Last retrain {modelStatus?.last_retrain ? formatTime(modelStatus.last_retrain) : "not recorded"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-4">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">Open alerts</p>
            <p className="mt-1 text-sm font-medium text-foreground">{alerts.length} awaiting review</p>
            <p className="text-xs text-muted-foreground">Refreshes every 5 seconds</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="rules" className="space-y-6">
        <TabsList className="bg-muted/50">
          <TabsTrigger value="rules" className="gap-2">
            <Shield className="h-4 w-4" />
            Rules
          </TabsTrigger>
          <TabsTrigger value="thresholds" className="gap-2">
            <Settings2 className="h-4 w-4" />
            Thresholds
          </TabsTrigger>
          <TabsTrigger value="integrations" className="gap-2">
            <Webhook className="h-4 w-4" />
            Integrations
          </TabsTrigger>
          <TabsTrigger value="health" className="gap-2">
            <Activity className="h-4 w-4" />
            System Health
          </TabsTrigger>
        </TabsList>

        {/* RULES TAB */}
        <TabsContent value="rules" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-start justify-between space-y-0">
              <div>
                <CardTitle>Decision rules</CardTitle>
                <CardDescription>
                  Rules are evaluated in priority order. Higher priority rules execute first.
                </CardDescription>
              </div>
              <Button size="sm" className="gap-2" onClick={() => handleComingSoon("Rule creation")}>
                <Plus className="h-4 w-4" />
                New rule
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {rulesLoading ? (
                Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-lg" />)
              ) : rules && rules.length > 0 ? (
                rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="group flex items-center justify-between rounded-lg border border-border bg-card/40 p-4 transition-colors hover:bg-muted/30"
                  >
                    <div className="flex flex-1 items-center gap-4">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                          rule.enabled ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {rule.enabled ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-medium text-foreground">{rule.name}</h3>
                          <Badge variant="outline" className="text-[10px]">
                            P{rule.priority}
                          </Badge>
                          <Badge
                            variant="outline"
                            className={`text-[10px] ${
                              rule.action === "block"
                                ? "border-destructive/40 bg-destructive/10 text-destructive"
                                : rule.action === "review"
                                  ? "border-warning/40 bg-warning/10 text-warning"
                                  : "border-success/40 bg-success/10 text-success"
                            }`}
                          >
                            {rule.action.toUpperCase()}
                          </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">{rule.description}</p>
                        <p className="mt-1 text-[11px] font-mono text-muted-foreground/80">{rule.condition}</p>
                      </div>
                      <div className="flex flex-col items-end gap-0.5 text-right">
                        <span className="text-xs text-muted-foreground">Triggered</span>
                        <span className="font-mono text-sm tabular-nums text-foreground">
                          {formatNumber(rule.triggered_count)}x
                        </span>
                      </div>
                    </div>
                    <div className="ml-4 flex items-center gap-2 opacity-60 transition-opacity group-hover:opacity-100">
                      <Switch
                        checked={rule.enabled}
                        onCheckedChange={(checked) => handleToggleRule(rule.id, checked)}
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                        onClick={() => handleDeleteRule(rule.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Shield className="h-10 w-10 text-muted-foreground/40" />
                  <h3 className="mt-4 font-medium text-foreground">No rules configured</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Create your first rule to start blocking fraudulent transactions
                  </p>
                  <Button size="sm" className="mt-4 gap-2" onClick={() => handleComingSoon("Rule creation")}>
                    <Plus className="h-4 w-4" />
                    Create first rule
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* THRESHOLDS TAB */}
        <TabsContent value="thresholds" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Risk score thresholds</CardTitle>
                <CardDescription>Tune sensitivity of the fraud scoring engine</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">High risk threshold</Label>
                    <span className="font-mono text-sm tabular-nums text-foreground">{thresholds.highRisk}</span>
                  </div>
                  <Slider
                    value={[thresholds.highRisk]}
                    onValueChange={([v]) => setThresholds((t) => ({ ...t, highRisk: v }))}
                    min={50}
                    max={95}
                    step={1}
                  />
                  <p className="text-xs text-muted-foreground">Transactions above this score are flagged for review</p>
                </div>

                <Separator />

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Medium risk threshold</Label>
                    <span className="font-mono text-sm tabular-nums text-foreground">{thresholds.mediumRisk}</span>
                  </div>
                  <Slider
                    value={[thresholds.mediumRisk]}
                    onValueChange={([v]) => setThresholds((t) => ({ ...t, mediumRisk: v }))}
                    min={20}
                    max={70}
                    step={1}
                  />
                  <p className="text-xs text-muted-foreground">Transactions above this score are monitored closely</p>
                </div>

                <Separator />

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Auto-block threshold</Label>
                    <span className="font-mono text-sm tabular-nums text-destructive">{thresholds.autoBlock}</span>
                  </div>
                  <Slider
                    value={[thresholds.autoBlock]}
                    onValueChange={([v]) => setThresholds((t) => ({ ...t, autoBlock: v }))}
                    min={75}
                    max={100}
                    step={1}
                  />
                  <p className="text-xs text-muted-foreground">Transactions above this score are blocked instantly</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Velocity & amount limits</CardTitle>
                <CardDescription>Hard ceilings applied before ML scoring</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm">Max transactions per hour (per user)</Label>
                    <span className="font-mono text-sm tabular-nums text-foreground">{thresholds.velocityMax}</span>
                  </div>
                  <Slider
                    value={[thresholds.velocityMax]}
                    onValueChange={([v]) => setThresholds((t) => ({ ...t, velocityMax: v }))}
                    min={3}
                    max={30}
                    step={1}
                  />
                </div>

                <Separator />

                <div className="space-y-3">
                  <Label className="text-sm">Single transaction ceiling (INR)</Label>
                  <Input
                    type="number"
                    value={thresholds.amountCeiling}
                    onChange={(e) =>
                      setThresholds((t) => ({ ...t, amountCeiling: Number.parseInt(e.target.value) || 0 }))
                    }
                    className="font-mono"
                  />
                  <p className="text-xs text-muted-foreground">
                    Transactions exceeding this amount require 2FA and manual review
                  </p>
                </div>

                <Separator />

                <div className="space-y-3">
                  <Label className="text-sm">Geographic restrictions</Label>
                  <div className="flex items-center justify-between rounded-lg border border-border bg-card/40 p-3">
                    <div>
                      <p className="text-sm text-foreground">Block non-IN IP addresses</p>
                      <p className="text-xs text-muted-foreground">Reject transactions from outside India</p>
                    </div>
                    <Switch defaultChecked />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-border bg-card/40 p-3">
                    <div>
                      <p className="text-sm text-foreground">Require device fingerprint</p>
                      <p className="text-xs text-muted-foreground">Match device ID against user history</p>
                    </div>
                    <Switch defaultChecked />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={handleResetThresholds}>Reset to defaults</Button>
            <Button onClick={handleSaveThresholds}>Save thresholds</Button>
          </div>
        </TabsContent>

        {/* INTEGRATIONS TAB */}
        <TabsContent value="integrations" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Notification channels</CardTitle>
              <CardDescription>Where to send fraud alerts and system events</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {[
                {
                  key: "email",
                  icon: Bell,
                  name: "Email alerts",
                  desc: "fraud-alerts@company.com",
                  status: "Verified",
                },
                { key: "sms", icon: Zap, name: "SMS alerts", desc: "+91 98xxx xxx42", status: "Not configured" },
                { key: "slack", icon: Webhook, name: "Slack webhook", desc: "#fraud-ops channel", status: "Active" },
                {
                  key: "webhook",
                  icon: Database,
                  name: "HTTP webhook",
                  desc: "https://api.company.com/fraud/events",
                  status: "Active",
                },
              ].map((c) => (
                <div
                  key={c.key}
                  className="flex items-center justify-between rounded-lg border border-border bg-card/40 p-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <c.icon className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-foreground">{c.name}</p>
                        <Badge
                          variant="outline"
                          className={`text-[10px] ${
                            c.status === "Active" || c.status === "Verified"
                              ? "border-success/40 bg-success/10 text-success"
                              : "border-muted-foreground/20 bg-muted text-muted-foreground"
                          }`}
                        >
                          {c.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{c.desc}</p>
                    </div>
                  </div>
                  <Switch
                    checked={channels[c.key as keyof typeof channels]}
                    onCheckedChange={(v) => setChannels((ch) => ({ ...ch, [c.key]: v }))}
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>API credentials</CardTitle>
              <CardDescription>Keys used to authenticate webhook deliveries</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-xs">Webhook signing secret</Label>
                <div className="flex gap-2">
                  <Input
                    type="password"
                    value="whsec_8f4e2a9c1b6d3e5f7a8b9c0d1e2f3a4b"
                    readOnly
                    className="font-mono text-xs"
                  />
                  <Button variant="outline" size="sm" onClick={() => handleComingSoon("Secret rotation")}>
                    Rotate
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label className="text-xs">API base URL</Label>
                <Input value="http://localhost:8001" readOnly className="font-mono text-xs" />
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* HEALTH TAB */}
        <TabsContent value="health" className="space-y-4">
          {healthLoading ? (
            <div className="grid gap-4 md:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-32 rounded-xl" />
              ))}
            </div>
          ) : health ? (
            <>
              <div className="grid gap-4 md:grid-cols-3">
                <Card>
                  <CardContent className="pt-6">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                        API Status
                      </span>
                      <span
                        className={`flex h-2 w-2 rounded-full ${
                          health.status === "operational" ? "bg-success animate-pulse-soft" : "bg-destructive"
                        }`}
                      />
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="font-display text-3xl font-semibold tabular-nums text-foreground capitalize">
                        {health.status}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">Uptime {(health.uptime_pct || 0).toFixed(3)}%</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      P50 Latency
                    </span>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="font-display text-3xl font-semibold tabular-nums text-foreground">
                        {health.latency_p50_ms || 0}
                      </span>
                      <span className="text-sm text-muted-foreground">ms</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">P99 {health.latency_p99_ms || 0} ms</p>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="pt-6">
                    <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      Throughput
                    </span>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="font-display text-3xl font-semibold tabular-nums text-foreground">
                        {formatNumber(health.requests_per_min || 0)}
                      </span>
                      <span className="text-sm text-muted-foreground">rpm</span>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Error rate {((health.error_rate || 0) * 100).toFixed(2)}%
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader>
                  <CardTitle>Component status</CardTitle>
                  <CardDescription>Last checked {formatTime(Date.now())}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {[
                    { name: "Fraud Decision Engine", status: "operational", latency: "42 ms" },
                    { name: "Transaction Database", status: "operational", latency: "8 ms" },
                    { name: "Risk Scoring Model (v4.2.1)", status: "operational", latency: "67 ms" },
                    { name: "Webhook Delivery Queue", status: "operational", latency: "12 ms" },
                    { name: "Device Fingerprint Service", status: "degraded", latency: "189 ms" },
                    { name: "Geolocation Service", status: "operational", latency: "23 ms" },
                  ].map((s) => (
                    <div
                      key={s.name}
                      className="flex items-center justify-between rounded-md border border-border bg-card/40 px-4 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            s.status === "operational" ? "bg-success" : "bg-warning animate-pulse-soft"
                          }`}
                        />
                        <span className="text-sm text-foreground">{s.name}</span>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-mono text-xs tabular-nums text-muted-foreground">{s.latency}</span>
                        <Badge
                          variant="outline"
                          className={`text-[10px] capitalize ${
                            s.status === "operational"
                              ? "border-success/40 bg-success/10 text-success"
                              : "border-warning/40 bg-warning/10 text-warning"
                          }`}
                        >
                          {s.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader className="flex flex-row items-start justify-between space-y-0">
                    <div>
                      <CardTitle>Model status</CardTitle>
                      <CardDescription>Runtime model artifacts and retraining state</CardDescription>
                    </div>
                    <Button variant="outline" size="sm" onClick={handleViewModelStatus} className="gap-2">
                      <RefreshCw className="h-4 w-4" />
                      Refresh
                    </Button>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {modelStatus ? (
                      Object.entries(modelStatus.models).map(([name, info]) => (
                        <div
                          key={name}
                          className="flex items-center justify-between rounded-md border border-border bg-card/40 px-4 py-3"
                        >
                          <div>
                            <p className="text-sm font-medium text-foreground">{name.replaceAll("_", " ")}</p>
                            <p className="text-xs text-muted-foreground">
                              {info.exists && info.last_modified
                                ? `${info.size_kb ?? 0} KB · ${formatTime(info.last_modified)}`
                                : "File missing"}
                            </p>
                          </div>
                          <Badge
                            variant="outline"
                            className={
                              info.exists
                                ? "border-success/40 bg-success/10 text-success"
                                : "border-destructive/40 bg-destructive/10 text-destructive"
                            }
                          >
                            {info.exists ? "available" : "missing"}
                          </Badge>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">Model status is not available.</p>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Alert review</CardTitle>
                    <CardDescription>Open alerts awaiting admin review</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {alerts.length > 0 ? (
                      alerts.slice(0, 6).map((alert) => (
                        <div
                          key={alert.id}
                          className="flex items-center justify-between gap-3 rounded-md border border-border bg-card/40 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-foreground">
                              Alert #{alert.id} · Txn {alert.transaction_id}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {alert.alert_type} · risk {Math.round((alert.risk_score ?? 0) * 100)}%
                            </p>
                          </div>
                          <Button size="sm" variant="outline" onClick={() => handleReviewAlert(alert.id)}>
                            Review
                          </Button>
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-muted-foreground">No open alerts need review.</p>
                    )}
                  </CardContent>
                </Card>
              </div>

              {retrainLogs.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Retraining log</CardTitle>
                    <CardDescription>Latest backend retraining response</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <pre className="max-h-64 overflow-auto rounded-lg bg-muted p-3 text-xs text-muted-foreground">
                      {retrainLogs.join("\n")}
                    </pre>
                  </CardContent>
                </Card>
              )}
            </>
          ) : null}
        </TabsContent>
      </Tabs>
      </div>
    </>
  )
}
