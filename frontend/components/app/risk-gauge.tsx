"use client"

import { useEffect, useState } from "react"

export function RiskGauge({ score, size = 180 }: { score: number; size?: number }) {
  // Animate arc from previous to new value on change
  const [display, setDisplay] = useState(score)
  useEffect(() => {
    const start = display
    const diff = score - start
    const duration = 450
    const startAt = performance.now()
    let raf = 0
    const step = (t: number) => {
      const p = Math.min(1, (t - startAt) / duration)
      // ease-out-cubic
      const eased = 1 - Math.pow(1 - p, 3)
      setDisplay(start + diff * eased)
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [score])

  const stroke = 12
  const radius = (size - stroke) / 2
  const circ = Math.PI * radius // half circle
  const pct = Math.max(0, Math.min(100, display)) / 100
  const dash = circ * pct
  const color =
    display >= 75 ? "var(--block)" : display >= 45 ? "var(--hold)" : "var(--safe)"
  const glow =
    display >= 75
      ? "0 0 18px var(--block-glow)"
      : display >= 45
      ? "0 0 14px var(--hold-glow)"
      : "0 0 14px var(--safe-glow)"

  const center = size / 2
  const r = radius

  return (
    <div
      className="relative"
      style={{ width: size, height: size / 2 + 24 }}
      aria-label={`Risk score ${Math.round(display)}`}
    >
      <svg width={size} height={size / 2 + 12} viewBox={`0 0 ${size} ${size / 2 + 12}`}>
        {/* Track */}
        <path
          d={`M ${stroke / 2} ${center} A ${r} ${r} 0 0 1 ${size - stroke / 2} ${center}`}
          fill="none"
          stroke="var(--border)"
          strokeWidth={stroke}
          strokeLinecap="round"
        />
        {/* Progress */}
        <path
          d={`M ${stroke / 2} ${center} A ${r} ${r} 0 0 1 ${size - stroke / 2} ${center}`}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          style={{ filter: `drop-shadow(${glow})` }}
        />
      </svg>
      <div
        className="absolute inset-x-0 flex flex-col items-center"
        style={{ top: size / 2 - 36 }}
      >
        <div
          className="mono tabular text-[40px] font-semibold leading-none"
          style={{ color }}
        >
          {Math.round(display)}
        </div>
        <div className="mt-1 text-[10px] uppercase tracking-widest text-muted-foreground">
          Risk Score
        </div>
      </div>
    </div>
  )
}
