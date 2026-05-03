import type {
  Transaction,
  DashboardStats,
  HourlyVolumePoint,
  DailyTrendPoint,
  PatternSlice,
  CityStat,
  CardTypeStat,
  UserSummary,
  ModelStatus,
  SystemHealth,
  PaymentMethod,
  RiskAction,
} from "./types"

// ── Real Indian name pools ────────────────────────────────────────────────────
const FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Reyansh", "Sai", "Krishna",
  "Ishaan", "Shaurya", "Atharv", "Ayaan", "Kabir", "Anaya", "Diya", "Pari",
  "Saanvi", "Aadhya", "Navya", "Kiara", "Myra", "Sia", "Ananya", "Riya",
  "Rohan", "Aditi", "Priya", "Rahul", "Neha", "Karan", "Tanvi", "Meera",
  "Ramesh", "Suresh", "Mahesh", "Rajesh", "Kavya", "Divya", "Pooja", "Sneha",
  "Farhan", "Zara", "Imran", "Nadia", "Ravi", "Deepak", "Vinod", "Pramod",
  "Lakshmi", "Saraswathi", "Kamala", "Radha", "Geetha", "Nirmala",
  "Prakash", "Venkat", "Balaji", "Murali", "Shankar", "Gopal",
  "Amit", "Sumit", "Rohit", "Mohit", "Ankit", "Nikhil", "Gaurav", "Varun",
  "Dev", "Arun", "Tarun", "Puja", "Swati", "Jyoti", "Rani",
]

const LAST_NAMES = [
  "Sharma", "Verma", "Patel", "Iyer", "Menon", "Nair", "Reddy", "Rao",
  "Singh", "Kumar", "Das", "Mukherjee", "Chatterjee", "Ghosh", "Bose",
  "Agarwal", "Gupta", "Jain", "Shah", "Kapoor", "Malhotra", "Khanna",
  "Mishra", "Pandey", "Tiwari", "Dubey", "Srivastava", "Saxena",
  "Krishnamurthy", "Subramaniam", "Venkatesan", "Narayanan", "Balakrishnan",
  "Pillai", "Qureshi", "Khan", "Siddiqui", "Ansari", "Sheikh",
  "Choudhary", "Thakur", "Yadav", "Chauhan", "Desai", "Mehta", "Parikh",
  "Naidu", "Raju", "Babu", "Prasad", "Murthy",
]

// ── Real Indian merchants as receivers ───────────────────────────────────────
const MERCHANTS = [
  { name: "Reliance Fresh",        handle: "reliancefresh@upi"    },
  { name: "D-Mart",                handle: "dmart@axl"            },
  { name: "Big Bazaar",            handle: "bigbazaar@okhdfc"     },
  { name: "Swiggy",                handle: "swiggy@ibl"           },
  { name: "Zomato",                handle: "zomato@ybl"           },
  { name: "IRCTC",                 handle: "irctc@oksbi"          },
  { name: "MakeMyTrip",            handle: "makemytrip@okaxis"    },
  { name: "Airtel Recharge",       handle: "airtel@paytm"         },
  { name: "Apollo Pharmacy",       handle: "apollopharmacy@upi"   },
  { name: "Amazon.in",             handle: "amazon@apl"           },
  { name: "Flipkart",              handle: "flipkart@ibl"         },
  { name: "Myntra",                handle: "myntra@ybl"           },
  { name: "Ola Money",             handle: "ola@okaxis"           },
  { name: "HDFC Bank EMI",         handle: "hdfcbank@axl"         },
  { name: "LIC Premium",           handle: "licpremium@oksbi"     },
  { name: "Indian Oil Fuel",       handle: "indianoil@upi"        },
  { name: "A1 Grocers",            handle: "a1grocers@upi"        },
  { name: "Nature's Basket",       handle: "naturesbasket@okhdfc" },
  { name: "PhonePe Recharge",      handle: "phonepe@ybl"          },
  { name: "Meesho",                handle: "meesho@paytm"         },
]

// ── Fraud receiver archetypes ─────────────────────────────────────────────────
const FRAUD_RECEIVERS = [
  { name: "Unknown Beneficiary",   handle: "unknown_bene7821@upi"        },
  { name: "Fast Cash Services",    handle: "fastcash_services@ybl"       },
  { name: "Crypto Gateway",        handle: "crypto_gateway@paytm"        },
  { name: "Temp Wallet",           handle: "temp_wallet_2024@upi"        },
  { name: "Unverified Vendor",     handle: "vendor_unverified@ybl"       },
  { name: "New Device Bene",       handle: "new_device_bene@okhdfcbank"  },
  { name: "Split Transfer",        handle: "split_transfer@upi"          },
  { name: "Mule Account",          handle: "chain_beneficiary@okaxis"    },
]

const CITIES = [
  "Mumbai", "Delhi", "Bengaluru", "Hyderabad", "Chennai", "Kolkata",
  "Pune", "Ahmedabad", "Jaipur", "Surat", "Lucknow", "Kanpur",
  "Nagpur", "Indore", "Coimbatore", "Kochi",
]

const METHODS: PaymentMethod[] = ["UPI", "IMPS", "NEFT", "RTGS", "CARD"]
const UPI_HANDLES = ["@ybl", "@oksbi", "@paytm", "@axl", "@ibl", "@okhdfc", "@okaxis"]

function rand<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}
function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min
}
function randFloat(min: number, max: number): number {
  return Math.random() * (max - min) + min
}
function seededRand(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
}

// ── Person / receiver factories ───────────────────────────────────────────────
function makeSender(): { full: string; handle: string; id: string } {
  const first = rand(FIRST_NAMES)
  const last  = rand(LAST_NAMES)
  const handle = `${first.toLowerCase()}${randInt(10, 999)}${rand(UPI_HANDLES)}`
  const id     = `USR_${randInt(100000, 999999)}`
  return { full: `${first} ${last}`, handle, id }
}

function makeReceiver(action: RiskAction): { name: string; handle: string } {
  if (action === "BLOCK") {
    return rand(FRAUD_RECEIVERS)
  }
  if (action === "HOLD" && Math.random() < 0.4) {
    return rand(FRAUD_RECEIVERS)
  }
  // Normal — use a real merchant or P2P
  if (Math.random() < 0.65) {
    const m = rand(MERCHANTS)
    return { name: m.name, handle: m.handle }
  }
  // P2P
  const first  = rand(FIRST_NAMES)
  const last   = rand(LAST_NAMES)
  return {
    name:   `${first} ${last}`,
    handle: `${first.toLowerCase()}${randInt(10, 999)}${rand(UPI_HANDLES)}`,
  }
}

const RULES = [
  "VELOCITY_5MIN", "AMOUNT_THRESHOLD", "GEO_MISMATCH",
  "NEW_BENEFICIARY", "ODD_HOUR", "KYC_INCOMPLETE",
  "DEVICE_FINGERPRINT", "NETWORK_CLUSTER", "MULE_ACCOUNT", "SIM_SWAP",
]

export function generateTransaction(forcedAction?: RiskAction, fraudType?: string): Transaction {
  const sender   = makeSender()
  const method   = rand(METHODS)
  let amount: number
  let action: RiskAction

  if (forcedAction) {
    action = forcedAction
  } else {
    const roll = Math.random()
    action = roll < 0.62 ? "ALLOW" : roll < 0.88 ? "HOLD" : "BLOCK"
  }

  switch (action) {
    case "ALLOW":  amount = randInt(50, 25000);       break
    case "HOLD":   amount = randInt(5000, 150000);    break
    case "BLOCK":  amount = randInt(50000, 4500000);  break
  }

  if (method === "RTGS") amount = Math.max(amount, 200000)

  const receiver   = makeReceiver(action)
  const risk       = action === "BLOCK" ? randInt(75, 99)
                   : action === "HOLD"  ? randInt(45, 70)
                   : randInt(5, 30)
  const rule_score  = Math.min(100, risk + randInt(-8,  8))
  const ml_score    = Math.min(100, risk + randInt(-12, 12))
  const graph_score = Math.min(100, risk + randInt(-10, 10))

  const rulesFired: string[] = []
  if (action === "HOLD") {
    rulesFired.push(rand(RULES))
    if (Math.random() > 0.5) rulesFired.push(rand(RULES))
  }
  if (action === "BLOCK") {
    const count = randInt(2, 4)
    while (rulesFired.length < count) {
      const r = rand(RULES)
      if (!rulesFired.includes(r)) rulesFired.push(r)
    }
  }

  const verdict =
    action === "BLOCK" ? "BLOCKED — HIGH RISK FRAUD"
    : action === "HOLD" ? "HOLD — MANUAL REVIEW REQUIRED"
    : "APPROVED — NORMAL PATTERN"

  const explanations: Record<RiskAction, string> = {
    BLOCK:
      "Transaction exhibits strong fraud signals — abnormal amount, mule network linkage, and device fingerprint mismatch against known good device set. Graph analysis flags this beneficiary as part of a laundering cluster observed across 14 other accounts in the last 48 hours.",
    HOLD:
      "Transaction falls outside the sender's typical spend band and was initiated from a city not previously associated with this account. Not conclusive fraud — routing to manual review queue per policy.",
    ALLOW:
      "All rule, ML and graph checks pass. Sender, beneficiary, device and geo signals match established behavioural baseline. No anomalies detected.",
  }

  return {
    txn_id:          `TXN${randInt(100000000, 999999999)}`,
    timestamp:       new Date().toISOString(),
    sender_id:       sender.id,
    sender_name:     sender.full,
    sender_handle:   sender.handle,
    receiver_id:     `RCV_${randInt(100000, 999999)}`,
    receiver_name:   receiver.name,
    receiver_handle: receiver.handle,
    amount,
    method,
    city:            rand(CITIES),
    action,
    risk_score:      risk,
    rule_score,
    ml_score,
    graph_score,
    signals: {
      velocity:  action === "BLOCK" ? randInt(70, 98) : action === "HOLD" ? randInt(40, 70) : randInt(5, 35),
      amount:    action === "BLOCK" ? randInt(65, 95) : action === "HOLD" ? randInt(35, 65) : randInt(10, 40),
      geo:       action === "BLOCK" ? randInt(60, 90) : action === "HOLD" ? randInt(30, 60) : randInt(5, 30),
      behaviour: action === "BLOCK" ? randInt(65, 95) : action === "HOLD" ? randInt(40, 70) : randInt(10, 35),
      network:   action === "BLOCK" ? randInt(70, 99) : action === "HOLD" ? randInt(30, 60) : randInt(5, 25),
    },
    rules_fired: rulesFired,
    compliance: {
      pmla: action === "BLOCK" || (action === "HOLD" && Math.random() > 0.5),
      str:  action === "BLOCK",
      kyc:  Math.random() > 0.85,
    },
    explanation: explanations[action] + (fraudType ? ` (Pattern: ${fraudType})` : ""),
    verdict,
    card_type: method === "CARD" ? rand(["CREDIT", "DEBIT", "PREPAID"]) : undefined,
  }
}

export function generateTransactions(n: number): Transaction[] {
  return Array.from({ length: n }, () => generateTransaction())
}

export function generateStats(): DashboardStats {
  return {
    processed:           252_487 + randInt(0, 500),
    processed_trend:     +randFloat(3, 8).toFixed(1),
    blocked:             8_214   + randInt(0, 40),
    blocked_trend:       +randFloat(-2, 5).toFixed(1),
    under_review:        1_247   + randInt(-20, 20),
    under_review_trend:  +randFloat(-4, 4).toFixed(1),
    capital_saved:       47_23_50_000 + randInt(0, 5_00_000),
    capital_saved_trend: +randFloat(2, 9).toFixed(1),
  }
}

export function generateHourlyVolume(): HourlyVolumePoint[] {
  const rng = seededRand(7)
  return Array.from({ length: 24 }, (_, i) => {
    const hour   = `${String(i).padStart(2, "0")}:00`
    const base   = i < 6 ? 120 : i < 10 ? 600 : i < 14 ? 1400 : i < 18 ? 1800 : i < 22 ? 1600 : 400
    const volume = Math.floor(base + rng() * 500)
    const fraud  = Math.floor(volume * (0.02 + rng() * 0.05))
    return { hour, volume, fraud }
  })
}

export function generateDailyTrend(): DailyTrendPoint[] {
  const rng  = seededRand(42)
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
  return days.map((d) => ({
    date:         d,
    transactions: Math.floor(28000 + rng() * 14000),
    blocked:      Math.floor(600   + rng() * 900),
  }))
}

export function generatePatterns(): PatternSlice[] {
  return [
    { name: "Mule Network",       value: 34, color: "var(--block)"   },
    { name: "Account Takeover",   value: 22, color: "var(--hold)"    },
    { name: "SIM Swap",           value: 14, color: "var(--primary)" },
    { name: "Phishing",           value: 18, color: "var(--chart-5)" },
    { name: "Card Skimming",      value: 12, color: "var(--safe)"    },
  ]
}

export function generateTopRules(): { name: string; count: number }[] {
  return [
    { name: "VELOCITY_5MIN",      count: 2847 },
    { name: "AMOUNT_THRESHOLD",   count: 2134 },
    { name: "NEW_BENEFICIARY",    count: 1892 },
    { name: "GEO_MISMATCH",       count: 1567 },
    { name: "NETWORK_CLUSTER",    count: 1234 },
    { name: "DEVICE_FINGERPRINT", count:  987 },
    { name: "ODD_HOUR",           count:  743 },
    { name: "MULE_ACCOUNT",       count:  612 },
  ]
}

export function generateCities(): CityStat[] {
  return CITIES.slice(0, 10).map((city) => ({
    city,
    transactions: randInt(8000, 42000),
    fraud_rate:   +randFloat(0.8, 4.5).toFixed(2),
  }))
}

export function generateCardTypes(): CardTypeStat[] {
  return [
    { type: "Credit Card",   transactions: 48_327,  fraud: 1_142 },
    { type: "Debit Card",    transactions: 112_438, fraud: 2_891 },
    { type: "Prepaid Card",  transactions: 21_094,  fraud:   617 },
    { type: "UPI",           transactions: 284_591, fraud: 3_208 },
  ]
}

export function generateUsers(n = 18): UserSummary[] {
  return Array.from({ length: n }, () => {
    const first      = rand(FIRST_NAMES)
    const last       = rand(LAST_NAMES)
    const risk       = (["LOW", "LOW", "LOW", "MEDIUM", "MEDIUM", "HIGH"] as const)[randInt(0, 5)]
    return {
      user_id:      `USR_${randInt(100000, 999999)}`,
      display_name: `${first} ${last}`,
      txns:         randInt(20, 840),
      frauds:       risk === "HIGH" ? randInt(3, 18) : risk === "MEDIUM" ? randInt(0, 3) : 0,
      avg_spend:    randInt(1200, 85000),
      usual_city:   rand(CITIES),
      risk,
    }
  })
}

export function generateModels(): ModelStatus[] {
  return [
    {
      name:          "XGBoost Classifier",
      file_size:     "18.4 MB",
      last_modified: "2 hours ago",
      status:        "READY",
      features: [
        "amount_zscore", "velocity_5m", "velocity_1h", "geo_distance",
        "new_beneficiary", "device_trust", "odd_hour",
        "merchant_category", "behaviour_delta",
      ],
    },
    {
      name:          "Isolation Forest",
      file_size:     "6.2 MB",
      last_modified: "2 hours ago",
      status:        "READY",
    },
    {
      name:          "Graph Attention Network",
      file_size:     "42.1 MB",
      last_modified: "11 hours ago",
      status:        "STALE",
    },
  ]
}

export function generateSystemHealth(): SystemHealth {
  return {
    api:              "OK",
    database:         "OK",
    llm:              "OK",
    status:           "operational",
    uptime_pct:       99.982,
    latency_p50_ms:   42,
    latency_p99_ms:   187,
    requests_per_min: 12847,
    error_rate:       0.0014,
  }
}

import type { Rule } from "./types"

export function generateRules(): Rule[] {
  return [
    {
      id: "rule_001", name: "High-value cross-border IMPS",
      description: "Block IMPS transfers above ₹5L to first-time cross-border beneficiaries",
      condition: "method == 'IMPS' AND amount > 500000 AND beneficiary.first_seen < 24h",
      action: "block", priority: 1, enabled: true,
      triggered_count: 1847,
      last_triggered: new Date(Date.now() - 1000 * 60 * 12).toISOString(),
    },
    {
      id: "rule_002", name: "Velocity spike detection",
      description: "Flag accounts with more than 8 transactions in a 10-minute window",
      condition: "count(txn) > 8 WITHIN 10m",
      action: "review", priority: 2, enabled: true,
      triggered_count: 4213,
      last_triggered: new Date(Date.now() - 1000 * 60 * 3).toISOString(),
    },
    {
      id: "rule_003", name: "Geo-anomaly UPI",
      description: "Review UPI transactions outside user's top-3 cities by volume",
      condition: "method == 'UPI' AND city NOT IN top3_cities(user)",
      action: "review", priority: 3, enabled: true,
      triggered_count: 9672,
      last_triggered: new Date(Date.now() - 1000 * 60 * 1).toISOString(),
    },
    {
      id: "rule_004", name: "Card-present after card-not-present",
      description: "Block card-present within 60m of CNP transaction in a different city",
      condition: "card_present AND previous.cnp AND previous.within(60m) AND different_city",
      action: "block", priority: 4, enabled: true,
      triggered_count: 312,
      last_triggered: new Date(Date.now() - 1000 * 60 * 44).toISOString(),
    },
    {
      id: "rule_005", name: "Dormant account reactivation",
      description: "Review transactions from accounts dormant for more than 180 days",
      condition: "last_txn_gap_days > 180",
      action: "review", priority: 5, enabled: false,
      triggered_count: 76,
      last_triggered: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
    },
    {
      id: "rule_006", name: "KYC-less merchant onboarding",
      description: "Block payouts to merchants with incomplete KYC documentation",
      condition: "merchant.kyc_status != 'VERIFIED'",
      action: "block", priority: 6, enabled: true,
      triggered_count: 158,
      last_triggered: new Date(Date.now() - 1000 * 60 * 90).toISOString(),
    },
  ]
}