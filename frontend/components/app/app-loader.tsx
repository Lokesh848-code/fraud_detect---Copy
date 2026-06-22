"use client"

import { useEffect, useState } from "react"
import { Radar, ShieldCheck } from "lucide-react"
import { BrandLogo } from "@/components/app/brand-logo"
import RotatingEarth from "@/components/ui/wireframe-dotted-globe"
import { cn } from "@/lib/utils"

const LOADER_DURATION_MS = 9000
const EXIT_DURATION_MS = 520

export function AppLoader() {
  const [visible, setVisible] = useState(true)
  const [exiting, setExiting] = useState(false)

  useEffect(() => {
    const exitTimer = window.setTimeout(() => setExiting(true), LOADER_DURATION_MS)
    const removeTimer = window.setTimeout(
      () => setVisible(false),
      LOADER_DURATION_MS + EXIT_DURATION_MS
    )

    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(removeTimer)
    }
  }, [])

  if (!visible) return null

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading FraudShield"
      className={cn(
        "fixed inset-0 z-[100] grid place-items-center overflow-hidden bg-background text-foreground",
        "loader-screen",
        exiting && "loader-screen-exit"
      )}
    >
      <div className="loader-stars" />
      <div className="loader-vignette" />
      <div className="loader-letterbox loader-letterbox-top" />
      <div className="loader-letterbox loader-letterbox-bottom" />
      <div className="loader-grid" />
      <div className="loader-sweep" />

      <div className="relative z-10 flex min-h-screen w-full flex-col items-center justify-between px-5 py-6 sm:px-8 sm:py-8">
        <div className="flex w-full items-center justify-between">
          <div className="inline-flex items-center gap-2">
            <BrandLogo size={26} className="loader-brand-mark" />
            <span className="text-sm font-semibold tracking-tight">FraudShield</span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/55 px-3 py-1.5 text-[11px] text-muted-foreground backdrop-blur-md">
            <Radar className="h-3.5 w-3.5 text-live" />
            <span className="mono">LIVE RISK FABRIC</span>
          </div>
        </div>

        <div className="flex w-full flex-1 items-center justify-center">
          <div className="relative grid w-full max-w-5xl place-items-center">
            <div className="loader-glow-core" />
            <div className="loader-scanline" />
            <div className="loader-orbit loader-orbit-one" />
            <div className="loader-orbit loader-orbit-two" />
            <RotatingEarth
              width={760}
              height={560}
              interactive={false}
              showControls={false}
              className="loader-globe no-theme-transition"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-8 mx-auto flex w-full max-w-md flex-col items-center px-4 text-center sm:bottom-4">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-card/70 px-3 py-1.5 text-xs text-muted-foreground backdrop-blur-md">
                <ShieldCheck className="h-3.5 w-3.5 text-safe" />
                <span>Initializing fraud intelligence</span>
              </div>
              <h1 className="text-3xl font-semibold tracking-tight sm:text-5xl">
                Securing the network
              </h1>
              <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground sm:text-base">
                Calibrating risk signals, graph links, and payment velocity models.
              </p>
            </div>
          </div>
        </div>

        <div className="w-full max-w-xl">
          <div className="mb-2 flex items-center justify-between text-[11px] text-muted-foreground">
            <span className="mono">BOOT SEQUENCE</span>
            <span className="mono">9.00s</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-muted">
            <div className="loader-progress h-full rounded-full bg-primary" />
          </div>
        </div>
      </div>
    </div>
  )
}
