export type RiskAction = "ALLOW" | "HOLD" | "BLOCK"
export type PaymentMethod = "UPI" | "IMPS" | "NEFT" | "RTGS" | "CARD"

export interface Transaction {
  txn_id: string
  timestamp: string
  sender_id: string
  sender_name: string
  sender_handle: string
  receiver_id: string
  receiver_name: string
  receiver_handle: string
  amount: number
  method: PaymentMethod
  city: string
  action: RiskAction
  risk_score: number
  rule_score: number
  ml_score: number
  graph_score: number
  signals: {
    velocity: number
    amount: number
    geo: number
    behaviour: number
    network: number
  }
  rules_fired: string[]
  compliance: { pmla: boolean; str: boolean; kyc: boolean }
  explanation: string
  verdict: string
  card_type?: string
}

export interface DashboardStats {
  processed: number
  processed_trend: number
  blocked: number
  blocked_trend: number
  under_review: number
  under_review_trend: number
  capital_saved: number
  capital_saved_trend: number
}

export interface HourlyVolumePoint {
  hour: string
  volume: number
  fraud: number
}

export interface DailyTrendPoint {
  date: string
  transactions: number
  blocked: number
}

export interface PatternSlice {
  name: string
  value: number
  color: string
}

export interface CityStat {
  city: string
  transactions: number
  fraud_rate: number
}

export interface CardTypeStat {
  type: string
  transactions: number
  fraud: number
}

export interface UserSummary {
  user_id: string
  display_name: string
  txns: number
  frauds: number
  avg_spend: number
  usual_city: string
  risk: "LOW" | "MEDIUM" | "HIGH"
}

export interface ModelStatus {
  name: string
  file_size: string
  last_modified: string
  status: "READY" | "STALE" | "TRAINING"
  features?: string[]
}

export interface SystemHealth {
  api: "OK" | "DEGRADED" | "DOWN"
  database: "OK" | "DEGRADED" | "DOWN"
  llm: "OK" | "DEGRADED" | "DOWN"
  status: "operational" | "degraded" | "down"
  uptime_pct: number
  latency_p50_ms: number
  latency_p99_ms: number
  requests_per_min: number
  error_rate: number
}

export type RuleAction = "block" | "review" | "allow"

export interface Rule {
  id: string
  name: string
  description: string
  condition: string
  action: RuleAction
  priority: number
  enabled: boolean
  triggered_count: number
  last_triggered?: string
}
