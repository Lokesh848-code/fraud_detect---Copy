"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { clearAuth, hasRealToken } from "@/lib/api"

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const router = useRouter()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!hasRealToken()) {
      clearAuth()
      router.replace("/")
      return
    }
    setReady(true)
  }, [router])

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="h-8 w-8 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
      </div>
    )
  }

  return (
    <div className="dashboard-app-shell min-h-screen bg-background text-foreground">
      <div className="dashboard-ambient" aria-hidden="true" />
      <div className="relative z-10 min-w-0 flex min-h-screen flex-col">{children}</div>
    </div>
  )
}
