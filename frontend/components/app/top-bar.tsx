"use client"

import { Bell } from "lucide-react"
import { ThemeToggle } from "@/components/app/theme-toggle"
import { useEffect, useState } from "react"
import { cn } from "@/lib/utils"
import { getStoredUser } from "@/lib/api"
import { getInitials } from "@/lib/format"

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
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [])

  const secondsAgo = lastUpdatedEpoch
    ? Math.max(0, Math.floor((Date.now() - lastUpdatedEpoch) / 1000))
    : tick

  const user = getStoredUser()

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between h-14 px-4 md:px-6 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="min-w-0">
        <h1 className="text-[18px] font-semibold tracking-tight truncate">{title}</h1>
        {breadcrumb && (
          <p className="text-xs text-muted-foreground truncate">{breadcrumb}</p>
        )}
      </div>

      <div className="flex items-center gap-3 md:gap-4">
        <LiveIndicator />

        <div className="hidden md:flex items-center gap-1.5 text-xs text-muted-foreground mono">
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

        <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-primary text-xs font-semibold">
          {getInitials(user?.username ?? "admin")}
        </div>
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
      <span className="mono text-[11px] font-semibold neon-live tracking-wider">LIVE</span>
    </div>
  )
}
