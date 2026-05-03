"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Eye, EyeOff, Lock, User, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { NetworkCanvas } from "@/components/app/network-canvas"
import { ThemeToggle } from "@/components/app/theme-toggle"
import { BrandLogo } from "@/components/app/brand-logo"
import { login, getStoredToken } from "@/lib/api"
import { formatINR } from "@/lib/format"

export default function LoginPage() {
  const router = useRouter()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [shake, setShake] = useState(false)
  const [protectedToday, setProtectedToday] = useState(2_30_00_00_00_000)

  // Counter tick for "₹X protected today"
  useEffect(() => {
    const id = setInterval(() => {
      setProtectedToday((v) => v + Math.floor(Math.random() * 240000))
    }, 1200)
    return () => clearInterval(id)
  }, [])

  // If already signed in, skip straight to dashboard
  useEffect(() => {
    if (getStoredToken()) router.replace("/dashboard")
  }, [router])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    setErrorMsg(null)
    setLoading(true)
    const result = await login(username.trim(), password)
    setLoading(false)

    if (!result.ok) {
      setErrorMsg(result.error)
      setShake(true)
      toast.error("Authentication failed", {
        description: result.error,
      })
      setTimeout(() => setShake(false), 360)
      return
    }

    toast.success("Welcome back", {
      description:
        result.mode === "live"
          ? "Connected to FraudShield API"
          : "Using demo data — API offline",
    })
    router.replace("/dashboard")
  }

  return (
    <main className="relative min-h-screen bg-background text-foreground grid grid-cols-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      {/* Left — canvas panel */}
      <section className="relative overflow-hidden border-b lg:border-b-0 lg:border-r border-border min-h-[360px]">
        <NetworkCanvas />

        {/* gradient overlay for legibility */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(80% 60% at 20% 80%, color-mix(in oklab, var(--background) 10%, transparent) 0%, color-mix(in oklab, var(--background) 60%, transparent) 70%, transparent 100%)",
          }}
        />

        <div className="relative z-10 flex h-full flex-col justify-end p-8 md:p-12">
          <div className="max-w-xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inset-0 rounded-full bg-live pulse-dot" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-live" />
              </span>
              <span className="mono tracking-wide">LIVE · Mumbai · Bengaluru · Delhi</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-balance">
              FraudShield India
            </h1>
            <p className="mt-3 text-base md:text-lg text-muted-foreground text-pretty max-w-md">
              Protecting India&apos;s digital economy. Real-time risk decisioning
              across UPI, IMPS, NEFT and RTGS — powered by ensemble ML and
              graph intelligence.
            </p>
          </div>
        </div>

        <div className="absolute z-10 bottom-6 right-6 text-right">
          <div className="text-xs text-muted-foreground">Capital protected today</div>
          <div className="mono text-lg md:text-xl font-semibold tabular neon-safe">
            {formatINR(protectedToday, { compact: true })}
          </div>
        </div>
      </section>

      {/* Right — login card */}
      <section className="relative flex items-center justify-center p-6 md:p-10">
        <div className="absolute top-4 right-4 md:top-6 md:right-6">
          <ThemeToggle />
        </div>

        <div
          className={cn(
            "w-full max-w-[380px] surface-card p-8",
            shake && "shake"
          )}
        >
          <div className="flex items-center gap-2 mb-8">
            <BrandLogo size={22} />
            <span className="font-semibold tracking-tight">FraudShield</span>
          </div>

          <h2 className="text-xl font-semibold tracking-tight">Sign in to continue</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Secure access for authorised risk analysts and compliance staff.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <FloatingField
              id="username"
              label="Username"
              icon={<User className="h-4 w-4" />}
              value={username}
              onChange={(v) => setUsername(v)}
              autoComplete="username"
              disabled={loading}
              invalid={!!errorMsg}
            />

            <FloatingField
              id="password"
              label="Password"
              icon={<Lock className="h-4 w-4" />}
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(v) => setPassword(v)}
              autoComplete="current-password"
              disabled={loading}
              invalid={!!errorMsg}
              trailing={
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="text-muted-foreground hover:text-foreground press"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
            />

            {errorMsg && (
              <p
                role="alert"
                className="text-xs text-block flex items-center gap-1.5"
              >
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-block" />
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className={cn(
                "press mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg",
                "bg-primary text-primary-foreground font-medium text-sm h-11",
                "hover:brightness-110 hover:shadow-[0_0_0_1px_color-mix(in_oklab,var(--primary)_45%,transparent),0_6px_20px_-8px_color-mix(in_oklab,var(--primary)_60%,transparent)]",
                "disabled:opacity-70 disabled:cursor-not-allowed"
              )}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Authenticating...</span>
                </>
              ) : (
                <span>Sign In</span>
              )}
            </button>

            <p className="text-[11px] text-center text-muted-foreground">
              Demo credentials: <span className="mono">admin</span> /{" "}
              <span className="mono">admin123</span>
            </p>
          </form>

          <div className="mt-7 pt-5 border-t border-border">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="mono tabular">252K Analyzed</span>
              <span className="text-text-muted">·</span>
              <span className="mono tabular text-block">8.2K Blocked</span>
              <span className="text-text-muted">·</span>
              <span className="mono tabular text-safe">₹47Cr Saved</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  )
}

function FloatingField({
  id,
  label,
  icon,
  value,
  onChange,
  type = "text",
  autoComplete,
  disabled,
  invalid,
  trailing,
}: {
  id: string
  label: string
  icon?: React.ReactNode
  value: string
  onChange: (v: string) => void
  type?: string
  autoComplete?: string
  disabled?: boolean
  invalid?: boolean
  trailing?: React.ReactNode
}) {
  const [focused, setFocused] = useState(false)
  const floated = focused || value.length > 0

  return (
    <div className="relative">
      <div
        className={cn(
          "group relative flex items-center h-12 rounded-lg border bg-elevated px-3",
          "transition-colors duration-200",
          invalid
            ? "border-block"
            : focused
            ? "border-primary"
            : "border-border hover:border-muted-foreground/40"
        )}
      >
        {icon && (
          <span
            className={cn(
              "text-muted-foreground transition-colors duration-200",
              focused && !invalid && "text-primary",
              invalid && "text-block"
            )}
          >
            {icon}
          </span>
        )}
        <label
          htmlFor={id}
          className={cn(
            "pointer-events-none absolute left-9 px-1 text-muted-foreground select-none",
            "transition-all duration-200 ease-out",
            floated
              ? "-top-2 text-[10px] bg-card rounded"
              : "top-1/2 -translate-y-1/2 text-sm"
          )}
        >
          {label}
        </label>
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoComplete={autoComplete}
          disabled={disabled}
          className={cn(
            "ml-2 flex-1 bg-transparent outline-none text-sm text-foreground",
            "disabled:opacity-60"
          )}
        />
        {trailing && <div className="ml-2">{trailing}</div>}
      </div>
    </div>
  )
}
