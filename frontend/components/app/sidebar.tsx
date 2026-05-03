"use client"

import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { useState } from "react"
import {
  ShieldCheck,
  Table2,
  BarChart3,
  Users,
  Settings,
  LogOut,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { BrandLogo } from "@/components/app/brand-logo"
import { clearAuth, getStoredUser } from "@/lib/api"
import { toast } from "sonner"
import { getInitials } from "@/lib/format"

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: ShieldCheck },
  { href: "/dashboard/explorer", label: "Explorer", icon: Table2 },
  { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/dashboard/users", label: "Users", icon: Users },
  { href: "/dashboard/admin", label: "Admin", icon: Settings },
] as const

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [expanded, setExpanded] = useState(false)
  const user = getStoredUser()
  const username = user?.username ?? "admin"
  const role = user?.role ?? "Admin"

  const handleLogout = () => {
    clearAuth()
    toast.success("Signed out", { description: "Session ended safely." })
    router.replace("/")
  }

  return (
    <aside
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      className={cn(
        "group/sidebar sticky top-0 z-30 h-screen shrink-0 border-r border-border bg-sidebar",
        "transition-[width] duration-200 ease-out",
        expanded ? "w-[220px]" : "w-[56px]"
      )}
    >
      <div className="flex h-full flex-col">
        {/* Logo */}
        <div
          className={cn(
            "flex items-center h-14 border-b border-border overflow-hidden",
            expanded ? "px-4 gap-2" : "justify-center"
          )}
        >
          <BrandLogo size={22} />
          <span
            className={cn(
              "font-semibold tracking-tight whitespace-nowrap transition-opacity duration-200",
              expanded ? "opacity-100" : "opacity-0"
            )}
          >
            FraudShield
          </span>
        </div>

        {/* Nav */}
        <nav className="flex-1 py-3 space-y-1 overflow-hidden">
          {NAV.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href))
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative mx-2 flex items-center h-10 rounded-lg press",
                  "text-sm font-medium text-muted-foreground",
                  expanded ? "px-3 gap-3" : "justify-center",
                  active
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-accent hover:text-foreground"
                )}
              >
                {active && (
                  <span
                    className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r-full bg-primary"
                    aria-hidden="true"
                  />
                )}
                <Icon className={cn("h-4.5 w-4.5 shrink-0", active && "text-primary")} />
                <span
                  className={cn(
                    "whitespace-nowrap transition-opacity duration-200",
                    expanded ? "opacity-100" : "opacity-0"
                  )}
                >
                  {item.label}
                </span>
              </Link>
            )
          })}
        </nav>

        {/* User */}
        <div
          className={cn(
            "border-t border-border",
            expanded ? "p-3" : "py-3 flex flex-col items-center gap-2"
          )}
        >
          <div
            className={cn(
              "flex items-center",
              expanded ? "gap-3" : "flex-col gap-2"
            )}
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary text-xs font-semibold">
              {getInitials(username)}
            </div>
            {expanded && (
              <div className="min-w-0 flex-1 leading-tight">
                <div className="text-xs font-medium truncate">{username}</div>
                <div className="text-[10px] text-muted-foreground">{role}</div>
              </div>
            )}
            <button
              onClick={handleLogout}
              aria-label="Sign out"
              className="press inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-block hover:bg-block/10"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </aside>
  )
}
