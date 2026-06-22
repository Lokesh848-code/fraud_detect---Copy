"use client"

import React from "react"
import { motion } from "framer-motion"
import { Activity, CreditCard, Network, ShieldCheck } from "lucide-react"
import { BrandLogo } from "@/components/app/brand-logo"
import { cn } from "@/lib/utils"
import { Spotlight } from "@/components/ui/spotlight"
import { AuthForm } from "@/components/ui/sign-in"

interface SignInPageProps {
  username: string
  password: string
  showPassword: boolean
  loading?: boolean
  errorMsg?: string | null
  shake?: boolean
  protectedToday?: number
  onUsernameChange: (value: string) => void
  onPasswordChange: (value: string) => void
  onTogglePassword: () => void
  onSubmit: (event: React.FormEvent) => void
  onCredentialsSubmit?: (username: string, password: string) => void
  onGoogleSignIn?: () => void
  rightAction?: React.ReactNode
  className?: string
}

export function SignInPage({
  username,
  password,
  showPassword,
  loading,
  errorMsg,
  shake,
  protectedToday = 2_30_00_00_00_000,
  onUsernameChange,
  onPasswordChange,
  onCredentialsSubmit,
  onGoogleSignIn,
  rightAction,
  className,
}: SignInPageProps) {
  return (
    <main className={cn("relative min-h-screen overflow-hidden bg-black text-white", className)}>
      <Spotlight className="-top-48 left-[-18%] md:left-[8%] md:-top-28" fill="#ffffff" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_74%_42%,rgba(59,130,246,0.22),transparent_32%),radial-gradient(circle_at_24%_58%,rgba(16,185,129,0.1),transparent_28%),linear-gradient(180deg,#05070d_0%,#000_58%,#000_100%)]" />
      <div className="signin-wave-bg" />
      <div className="absolute inset-0 opacity-[0.18] [background-image:linear-gradient(rgba(255,255,255,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:72px_72px] [mask-image:radial-gradient(circle_at_center,black,transparent_78%)]" />

      <div className="absolute left-6 top-6 z-20 flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] backdrop-blur-md">
        <BrandLogo size={24} className="text-white" />
      </div>
      {rightAction && <div className="absolute right-6 top-6 z-20">{rightAction}</div>}

      <section className="relative z-10 grid min-h-screen grid-cols-1 items-center gap-8 px-5 py-24 lg:grid-cols-[minmax(360px,0.86fr)_minmax(420px,1.14fr)] lg:px-12 xl:px-20">
        <div className="flex justify-center lg:justify-start">
          <motion.div
            initial={{ opacity: 0, x: -34, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className={cn("w-full max-w-md", shake && "shake")}
          >
            <AuthForm
              loading={loading}
              errorMsg={errorMsg}
              onEmailSubmit={({ email, password }) => {
                onUsernameChange(email)
                onPasswordChange(password ?? "")
                onCredentialsSubmit?.(email, password ?? "")
              }}
              onSocialSignIn={(provider) => {
                if (provider === "google") {
                  onGoogleSignIn?.()
                  return
                }
                onGoogleSignIn?.()
              }}
              onEmailLink={onGoogleSignIn}
            />
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, x: 42, scale: 0.96 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          transition={{ duration: 0.72, ease: "easeOut", delay: 0.08 }}
          className="relative hidden min-h-[620px] overflow-hidden lg:block"
        >
          <div className="absolute inset-0 z-[1] bg-[radial-gradient(circle_at_50%_48%,transparent_0%,transparent_42%,rgba(0,0,0,0.72)_100%)]" />
          <div className="absolute left-1/2 top-7 z-10 w-full max-w-md -translate-x-1/2 px-6 text-center">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs text-white/60 backdrop-blur-md">
              <ShieldCheck className="h-3.5 w-3.5 text-safe" />
              AI sentinel online
            </div>
            <h2 className="text-3xl font-semibold tracking-tight text-white xl:text-4xl">
              Adaptive fraud intelligence
            </h2>
            <p className="mt-3 text-sm leading-6 text-white/50">
              A 3D risk assistant watching payment velocity, graph links, and anomaly signals.
            </p>
          </div>
          <div className="signin-risk-visual absolute inset-x-0 bottom-0 top-20">
            <div className="risk-orbit risk-orbit-one" />
            <div className="risk-orbit risk-orbit-two" />
            <div className="risk-core">
              <ShieldCheck className="h-12 w-12 text-safe" />
            </div>
            <div className="risk-node risk-node-card">
              <CreditCard className="h-4 w-4" />
              <span>Payment stream</span>
            </div>
            <div className="risk-node risk-node-graph">
              <Network className="h-4 w-4" />
              <span>Graph links</span>
            </div>
            <div className="risk-node risk-node-score">
              <Activity className="h-4 w-4" />
              <span>Risk score</span>
            </div>
            <div className="risk-scanline" />
          </div>
        </motion.div>
      </section>
    </main>
  )
}
