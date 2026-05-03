"use client"

import { X } from "lucide-react"
import { useEffect } from "react"
import { cn } from "@/lib/utils"

export function SlideOver({
  open,
  onClose,
  title,
  children,
  widthClass = "w-full sm:w-[440px] md:w-[520px]",
}: {
  open: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
  widthClass?: string
}) {
  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", handler)
    return () => document.removeEventListener("keydown", handler)
  }, [open, onClose])

  return (
    <div
      aria-hidden={!open}
      className={cn(
        "fixed inset-0 z-50 pointer-events-none",
        open && "pointer-events-auto"
      )}
    >
      <div
        onClick={onClose}
        className={cn(
          "absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity duration-300",
          open ? "opacity-100" : "opacity-0"
        )}
      />
      <aside
        className={cn(
          "absolute top-0 right-0 h-full bg-card border-l border-border",
          "transition-transform duration-300 ease-out shadow-2xl",
          widthClass,
          open ? "translate-x-0" : "translate-x-full"
        )}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="flex items-center justify-between h-14 px-5 border-b border-border">
          <h2 className="text-sm font-semibold tracking-tight truncate">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="press inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </header>
        <div className="h-[calc(100%-3.5rem)] overflow-y-auto scroll-thin">{children}</div>
      </aside>
    </div>
  )
}
