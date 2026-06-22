"use client"

import { useEffect, useRef } from "react"
import { useTheme } from "next-themes"

interface Node {
  x: number
  y: number
  r: number
  vx: number
  vy: number
  state: "idle" | "fraud" | "cleared"
  stateTimer: number
}

interface Packet {
  from: number
  to: number
  t: number // 0..1
  speed: number
  color: string
}

export function NetworkCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rafRef = useRef<number>(0)
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d")
    if (!ctx) return

    let width = 0
    let height = 0
    const dpr = Math.min(window.devicePixelRatio || 1, 2)

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      width = rect.width
      height = rect.height
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const NODE_COUNT = 50
    const LINK_RADIUS = 150

    const nodes: Node[] = Array.from({ length: NODE_COUNT }, () => ({
      x: Math.random() * 800 + 40,
      y: Math.random() * 600 + 40,
      r: 2 + Math.random() * 4,
      vx: (Math.random() - 0.5) * 0.12,
      vy: (Math.random() - 0.5) * 0.12,
      state: "idle" as const,
      stateTimer: 0,
    }))
    // Spread using current width/height once available
    nodes.forEach((n) => {
      n.x = Math.random() * (width || 800)
      n.y = Math.random() * (height || 600)
    })

    const packets: Packet[] = []

    let lastPacketAt = 0
    let lastFraudAt = 0
    let lastClearAt = 0
    let lastTs = performance.now()

    const isDark = resolvedTheme !== "light"
    const colors = isDark
      ? {
          bg: "#080C14",
          node: "#1E3A5F",
          nodeActive: "#3B82F6",
          fraud: "#EF4444",
          cleared: "#10B981",
          edge: "rgba(59,130,246,0.08)",
          edgeActive: "rgba(59,130,246,0.35)",
          packet: "#00D4FF",
        }
      : {
          bg: "#F4F7FF",
          node: "#CBD5EA",
          nodeActive: "#3B82F6",
          fraud: "#EF4444",
          cleared: "#10B981",
          edge: "rgba(59,130,246,0.08)",
          edgeActive: "rgba(59,130,246,0.25)",
          packet: "#3B82F6",
        }

    const draw = (ts: number) => {
      const dt = Math.min(48, ts - lastTs)
      lastTs = ts

      // Update nodes
      for (const n of nodes) {
        n.x += n.vx * dt * 0.3
        n.y += n.vy * dt * 0.3
        if (n.x < 20 || n.x > width - 20) n.vx *= -1
        if (n.y < 20 || n.y > height - 20) n.vy *= -1
        if (n.stateTimer > 0) n.stateTimer -= dt
        if (n.stateTimer <= 0 && n.state !== "idle") n.state = "idle"
      }

      // Spawn packet every 1.5s
      if (ts - lastPacketAt > 1500) {
        lastPacketAt = ts
        const fromIdx = Math.floor(Math.random() * nodes.length)
        const from = nodes[fromIdx]
        // pick nearest neighbour within radius
        const candidates: number[] = []
        for (let i = 0; i < nodes.length; i++) {
          if (i === fromIdx) continue
          const dx = nodes[i].x - from.x
          const dy = nodes[i].y - from.y
          if (dx * dx + dy * dy < LINK_RADIUS * LINK_RADIUS) candidates.push(i)
        }
        if (candidates.length) {
          const to = candidates[Math.floor(Math.random() * candidates.length)]
          packets.push({
            from: fromIdx,
            to,
            t: 0,
            speed: 0.0012 + Math.random() * 0.0008,
            color: colors.packet,
          })
        }
      }

      // Fraud pulse every 4s
      if (ts - lastFraudAt > 4000) {
        lastFraudAt = ts
        const idx = Math.floor(Math.random() * nodes.length)
        nodes[idx].state = "fraud"
        nodes[idx].stateTimer = 1400
      }

      // Cleared cluster every 6s
      if (ts - lastClearAt > 6000) {
        lastClearAt = ts
        const idx = Math.floor(Math.random() * nodes.length)
        const center = nodes[idx]
        const count = 3 + Math.floor(Math.random() * 2)
        // find closest
        const distances = nodes
          .map((n, i) => ({ i, d: (n.x - center.x) ** 2 + (n.y - center.y) ** 2 }))
          .sort((a, b) => a.d - b.d)
          .slice(0, count)
        for (const { i } of distances) {
          nodes[i].state = "cleared"
          nodes[i].stateTimer = 1000
        }
      }

      // Clear
      ctx.clearRect(0, 0, width, height)

      // Draw edges
      ctx.lineWidth = 1
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i]
          const b = nodes[j]
          const dx = a.x - b.x
          const dy = a.y - b.y
          const d2 = dx * dx + dy * dy
          if (d2 < LINK_RADIUS * LINK_RADIUS) {
            const t = 1 - Math.sqrt(d2) / LINK_RADIUS
            ctx.strokeStyle = isDark
              ? `rgba(59,130,246,${0.04 + t * 0.12})`
              : `rgba(59,130,246,${0.03 + t * 0.1})`
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()
          }
        }
      }

      // Draw packets
      for (let i = packets.length - 1; i >= 0; i--) {
        const p = packets[i]
        p.t += p.speed * dt
        const from = nodes[p.from]
        const to = nodes[p.to]
        const x = from.x + (to.x - from.x) * p.t
        const y = from.y + (to.y - from.y) * p.t
        // glow
        const grd = ctx.createRadialGradient(x, y, 0, x, y, 10)
        grd.addColorStop(0, p.color)
        grd.addColorStop(1, "rgba(0,212,255,0)")
        ctx.fillStyle = grd
        ctx.beginPath()
        ctx.arc(x, y, 10, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = p.color
        ctx.beginPath()
        ctx.arc(x, y, 2.2, 0, Math.PI * 2)
        ctx.fill()
        if (p.t >= 1) packets.splice(i, 1)
      }

      // Draw nodes
      for (const n of nodes) {
        let color = colors.node
        let glow = 0
        if (n.state === "fraud") {
          color = colors.fraud
          // ripple ring
          const life = n.stateTimer / 1400
          const ringR = n.r + (1 - life) * 28
          ctx.strokeStyle = `rgba(239,68,68,${life * 0.6})`
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.arc(n.x, n.y, ringR, 0, Math.PI * 2)
          ctx.stroke()
          glow = 18
        } else if (n.state === "cleared") {
          color = colors.cleared
          glow = 12
        }

        if (glow > 0) {
          const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, glow)
          g.addColorStop(0, color)
          g.addColorStop(1, "transparent")
          ctx.fillStyle = g
          ctx.beginPath()
          ctx.arc(n.x, n.y, glow, 0, Math.PI * 2)
          ctx.fill()
        }

        ctx.fillStyle = color
        ctx.beginPath()
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2)
        ctx.fill()
      }

      rafRef.current = requestAnimationFrame(draw)
    }

    rafRef.current = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(rafRef.current)
      ro.disconnect()
    }
  }, [resolvedTheme])

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    />
  )
}
