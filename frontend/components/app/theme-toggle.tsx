"use client"

import { useEffect, useState } from "react"
import { useTheme } from "next-themes"
import { Moon, Sun } from "lucide-react"
import { cn } from "@/lib/utils"

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  const isDark = mounted ? resolvedTheme === "dark" : true

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label="Toggle theme"
      suppressHydrationWarning
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className={cn(
        "relative inline-flex h-8 w-16 items-center rounded-full border border-border bg-muted p-1 press",
        "transition-colors duration-300",
        className
      )}
    >
      <span
        className={cn(
          "absolute top-1 left-1 flex h-6 w-6 items-center justify-center rounded-full bg-card shadow-sm",
          "transition-transform duration-300 ease-out",
          isDark ? "translate-x-8" : "translate-x-0"
        )}
      >
        {isDark ? (
          <Moon className="h-3.5 w-3.5 text-primary" />
        ) : (
          <Sun className="h-3.5 w-3.5 text-hold" />
        )}
      </span>
      <Sun
        className={cn(
          "absolute left-2 h-3.5 w-3.5 text-muted-foreground transition-opacity duration-300",
          isDark ? "opacity-40" : "opacity-0"
        )}
      />
      <Moon
        className={cn(
          "absolute right-2 h-3.5 w-3.5 text-muted-foreground transition-opacity duration-300",
          isDark ? "opacity-0" : "opacity-40"
        )}
      />
    </button>
  )
}
