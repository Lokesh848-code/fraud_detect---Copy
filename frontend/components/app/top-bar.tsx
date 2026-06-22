"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Bell, LogIn, LogOut, ShieldCheck } from "lucide-react"
import { ThemeToggle } from "@/components/app/theme-toggle"
import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import { clearAuth, getStoredUser } from "@/lib/api"
import { getInitials } from "@/lib/format"
import { toast } from "sonner"

const TOP_NAV = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/dashboard/explorer", label: "Explorer" },
  { href: "/dashboard/users", label: "Users" },
  { href: "/dashboard/analytics", label: "Analytics" },
  { href: "/dashboard/admin", label: "Admin" },
] as const

export function TopBar({
  title,
  breadcrumb,
  lastUpdatedEpoch,
  notifCount = 3,
}: {
  title: string
  breadcrumb?: string
  lastUpdatedEpoch?: number
  notifCount?: number
}) {
  const [tick, setTick] = useState(0)
  const [user, setUser] = useState<{ username: string; role: string } | null>(null)
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    const syncUser = () => setUser(getStoredUser())
    syncUser()
    window.addEventListener("storage", syncUser)
    return () => window.removeEventListener("storage", syncUser)
  }, [])

  const secondsAgo = lastUpdatedEpoch
    ? Math.max(0, Math.floor((Date.now() - lastUpdatedEpoch) / 1000))
    : tick

  const handleLogout = () => {
    clearAuth()
    setUser(null)
    toast.success("Signed out", { description: "Session ended safely." })
    router.replace("/?view=login")
  }

  return (
    <header className="app-topbar sticky top-0 z-20 flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-border bg-background/80 px-4 py-2 backdrop-blur-md md:px-6">
      <div className="min-w-0 flex-1">
        <Link
          href="/?view=landing"
          aria-label={`Open Fraud Shield main page from ${title}`}
          className="group inline-flex items-center gap-2 rounded-full pr-3 transition-colors hover:text-primary"
        >
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-primary/35 bg-primary/10 text-primary shadow-[0_0_24px_rgba(74,181,190,0.18)] transition-transform duration-300 group-hover:scale-105">
            <ShieldCheck className="h-4 w-4" />
          </span>
          <span className="font-display text-[18px] font-semibold tracking-tight text-foreground transition-colors group-hover:text-primary">
            Fraud Shield
          </span>
        </Link>
        {breadcrumb && (
          <p className="app-topbar__breadcrumb text-xs text-muted-foreground truncate">{breadcrumb}</p>
        )}
      </div>

      <nav className="order-last flex w-full items-center gap-1 overflow-x-auto md:order-none md:w-auto">
        {TOP_NAV.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href))

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "press whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium",
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground"
              )}
            >
              {item.label}
            </Link>
          )
        })}
      </nav>

      <div className="app-topbar__actions flex items-center gap-2 md:gap-3">
        <LiveIndicator />

        <div className="hidden xl:flex items-center gap-1.5 text-xs text-muted-foreground mono">
          <span>Updated</span>
          <span className="tabular text-foreground">{secondsAgo}s</span>
          <span>ago</span>
        </div>

        <ThemeToggle />

        <button
          aria-label="Notifications"
          className={cn(
            "press relative inline-flex h-9 w-9 items-center justify-center rounded-lg",
            "border border-border bg-card hover:border-primary/40"
          )}
        >
          <Bell className="h-4 w-4 text-muted-foreground" />
          {notifCount > 0 && (
            <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-block text-[10px] font-semibold text-white tabular">
              {notifCount}
            </span>
          )}
        </button>

        {user ? (
          <>
            <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary text-xs font-semibold">
              {getInitials(user.username)}
            </div>

            <button
              onClick={handleLogout}
              className="press inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-muted-foreground hover:border-block/40 hover:text-block"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </>
        ) : (
          <Link
            href="/?view=login"
            className="press hidden h-9 items-center gap-2 rounded-lg border border-border bg-card px-3 text-xs font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground lg:inline-flex"
          >
            <LogIn className="h-4 w-4" />
            Login
          </Link>
        )}
      </div>
    </header>
  )
}

export function LiveIndicator() {
  return (
    <div className="inline-flex items-center gap-1.5">
      <span className="relative flex h-2 w-2">
        <span className="absolute inset-0 rounded-full bg-safe pulse-dot" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-safe" />
      </span>
      <span className="mono text-[11px] font-semibold neon-live tracking-wider">Fraud Shield</span>
    </div>
  )
}
