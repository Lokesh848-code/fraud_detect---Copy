// Indian number formatting: ₹1,00,000 not ₹100,000

export function formatINR(amount: number, opts: { compact?: boolean; withSymbol?: boolean } = {}) {
  const { compact = false, withSymbol = true } = opts
  if (amount == null || Number.isNaN(amount)) return withSymbol ? "₹—" : "—"

  if (compact) {
    const abs = Math.abs(amount)
    if (abs >= 1_00_00_00_000) {
      return `${withSymbol ? "₹" : ""}${(amount / 1_00_00_00_000).toFixed(2)}KCr`
    }
    if (abs >= 1_00_00_000) {
      return `${withSymbol ? "₹" : ""}${(amount / 1_00_00_000).toFixed(2)}Cr`
    }
    if (abs >= 1_00_000) {
      return `${withSymbol ? "₹" : ""}${(amount / 1_00_000).toFixed(2)}L`
    }
    if (abs >= 1_000) {
      return `${withSymbol ? "₹" : ""}${(amount / 1_000).toFixed(1)}K`
    }
  }

  const formatter = new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  })
  return `${withSymbol ? "₹" : ""}${formatter.format(amount)}`
}

export function formatIndianNumber(n: number): string {
  if (n == null || Number.isNaN(n)) return "—"
  return new Intl.NumberFormat("en-IN").format(n)
}

export function formatCompactNumber(n: number): string {
  if (n == null || Number.isNaN(n)) return "—"
  const abs = Math.abs(n)
  if (abs >= 1_00_00_000) return `${(n / 1_00_00_000).toFixed(2)}Cr`
  if (abs >= 1_00_000) return `${(n / 1_00_000).toFixed(2)}L`
  if (abs >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

export function formatRelativeTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate
  const diff = Math.floor((Date.now() - d.getTime()) / 1000)
  if (diff < 5) return "just now"
  if (diff < 60) return `${diff}s ago`
  const m = Math.floor(diff / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const days = Math.floor(h / 24)
  return `${days}d ago`
}

export function formatTime(isoOrDate: string | Date | number): string {
  const d =
    typeof isoOrDate === "string"
      ? new Date(isoOrDate)
      : typeof isoOrDate === "number"
        ? new Date(isoOrDate)
        : isoOrDate
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  })
}

// Alias for consumer-friendly Indian-style integer formatting
export const formatNumber = formatIndianNumber

export function formatDateTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
}

export function getInitials(name: string): string {
  if (!name) return "??"
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
