"use client"

import { useEffect, useRef, useState } from "react"
import type { ComponentType } from "react"
import Link from "next/link"
import { toast } from "sonner"
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  BrainCircuit,
  Building2,
  CreditCard,
  Eye,
  Fingerprint,
  Gauge,
  Globe2,
  LockKeyhole,
  Radar,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Timer,
  UserRoundCheck,
  WalletCards,
} from "lucide-react"
import FaultyTerminal from "@/components/FaultyTerminal"
import DotFieldBase from "@/components/DotField"
import { ThemeToggle } from "@/components/app/theme-toggle"
import { SignInPage } from "@/components/ui/sign-in-flow-1"
import { login } from "@/lib/api"

const appLinks = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Explorer", href: "/dashboard/explorer" },
  { label: "Admin", href: "/dashboard/admin" },
  { label: "Analytics", href: "/dashboard/analytics" },
  { label: "Users", href: "/dashboard/users" },
]

const DotField = DotFieldBase as ComponentType<Record<string, unknown>>

const features = [
  {
    icon: Radar,
    title: "Real-time monitoring",
    text: "Every payment is watched as it happens, so risky activity can be stopped before damage spreads.",
  },
  {
    icon: BrainCircuit,
    title: "Behavior-aware AI",
    text: "The platform learns what normal customer behavior looks like and flags unusual patterns instantly.",
  },
  {
    icon: BellRing,
    title: "Instant alerts",
    text: "Risk teams get clear alerts with the reason behind each suspicious transaction.",
  },
  {
    icon: Fingerprint,
    title: "Identity protection",
    text: "Detect account takeovers, stolen credentials, and login attempts that do not look right.",
  },
  {
    icon: WalletCards,
    title: "Transfer safety",
    text: "Spot unusual transfers, mule account behavior, and rapid movement of funds.",
  },
  {
    icon: ShieldCheck,
    title: "Smarter decisions",
    text: "Reduce false alarms while keeping users safe with fast, explainable risk scoring.",
  },
]

const steps = [
  {
    icon: CreditCard,
    title: "Data comes in",
    text: "Payments, logins, and account activity flow into the system in real time.",
  },
  {
    icon: Eye,
    title: "AI analyzes behavior",
    text: "FraudShield compares each action against user history, device signals, and network behavior.",
  },
  {
    icon: ShieldAlert,
    title: "Fraud detected instantly",
    text: "High-risk actions are flagged, reviewed, blocked, or escalated before users are harmed.",
  },
]

const useCases = [
  {
    title: "OTP scam",
    text: "A scammer convinces a customer to share an OTP. FraudShield notices the unusual device, new payee, and rushed transfer behavior before money leaves.",
  },
  {
    title: "Account takeover",
    text: "Someone logs in from a new location and immediately changes account details. The system raises the risk level and alerts your team.",
  },
  {
    title: "Suspicious transfers",
    text: "A series of small transfers suddenly moves funds to unfamiliar accounts. FraudShield connects the pattern and surfaces it as one story.",
  },
]

const benefits = [
  "Protect customers without slowing down trusted payments.",
  "Give risk teams clear explanations, not black-box alarms.",
  "Detect threats as they happen, not hours later.",
  "Build trust with safer digital banking experiences.",
]

function LandingContent() {
  const [loading, setLoading] = useState(true)
  const [progress, setProgress] = useState(0)
  const [terminalPaused, setTerminalPaused] = useState(false)
  const [featuresDotFieldActive, setFeaturesDotFieldActive] = useState(false)
  const [dotFieldActive, setDotFieldActive] = useState(false)
  const [midDotFieldActive, setMidDotFieldActive] = useState(false)
  const [useCasesDotFieldActive, setUseCasesDotFieldActive] = useState(false)
  const navRef = useRef<HTMLElement | null>(null)
  const heroContentRef = useRef<HTMLDivElement | null>(null)
  const heroRef = useRef<HTMLElement | null>(null)
  const featuresRef = useRef<HTMLElement | null>(null)
  const midEffectRef = useRef<HTMLDivElement | null>(null)
  const useCasesRef = useRef<HTMLElement | null>(null)
  const ctaRef = useRef<HTMLElement | null>(null)
  const tiltRefs = useRef<Array<HTMLElement | null>>([])

  useEffect(() => {
    const start = performance.now()
    const duration = 1800
    let frame = 0

    const tick = (now: number) => {
      const next = Math.min(100, Math.round(((now - start) / duration) * 100))
      setProgress(next)
      if (next < 100) {
        frame = requestAnimationFrame(tick)
      } else {
        window.setTimeout(() => setLoading(false), 360)
      }
    }

    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    let frame = 0
    let lastScrolled = false

    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        const y = window.scrollY
        const nextScrolled = y > 20
        if (nextScrolled !== lastScrolled) {
          navRef.current?.classList.toggle("landing-nav--scrolled", nextScrolled)
          lastScrolled = nextScrolled
        }
        if (heroContentRef.current) {
          heroContentRef.current.style.transform = `translate3d(0, ${y * 0.12}px, 0)`
        }
      })
    }

    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener("scroll", onScroll)
    }
  }, [])

  useEffect(() => {
    const items = document.querySelectorAll(".reveal")
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) entry.target.classList.add("is-visible")
        })
      },
      { threshold: 0.16 }
    )

    items.forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const hero = heroRef.current
    const features = featuresRef.current
    const midEffect = midEffectRef.current
    const useCases = useCasesRef.current
    const cta = ctaRef.current
    if (!hero && !features && !midEffect && !useCases && !cta) return

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.target === hero) setTerminalPaused(!entry.isIntersecting)
          if (entry.target === features) setFeaturesDotFieldActive(entry.isIntersecting)
          if (entry.target === midEffect) setMidDotFieldActive(entry.isIntersecting)
          if (entry.target === useCases) setUseCasesDotFieldActive(entry.isIntersecting)
          if (entry.target === cta) setDotFieldActive(entry.isIntersecting)
        })
      },
      { rootMargin: "180px" }
    )

    if (hero) observer.observe(hero)
    if (features) observer.observe(features)
    if (midEffect) observer.observe(midEffect)
    if (useCases) observer.observe(useCases)
    if (cta) observer.observe(cta)
    return () => observer.disconnect()
  }, [])

  const handleTilt = (index: number, event: React.MouseEvent<HTMLElement>) => {
    const card = tiltRefs.current[index]
    if (!card) return

    const rect = card.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    const rotateX = ((y / rect.height) - 0.5) * -10
    const rotateY = ((x / rect.width) - 0.5) * 10
    card.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-8px)`
  }

  const resetTilt = (index: number) => {
    const card = tiltRefs.current[index]
    if (!card) return
    card.style.transform = "perspective(900px) rotateX(0deg) rotateY(0deg) translateY(0)"
  }

  return (
    <main className="landing-page">
      <div className={`landing-loader ${loading ? "" : "landing-loader--done"}`}>
        <div className="loader-mark">
          <ShieldCheck size={34} />
        </div>
        <p>Launching FraudShield</p>
        <div className="loader-bar">
          <span style={{ width: `${progress}%` }} />
        </div>
        <strong>{progress}%</strong>
      </div>

      <nav ref={navRef} className="landing-nav">
        <Link href="/?view=landing" className="landing-logo" aria-label="FraudShield home">
          <ShieldCheck size={22} />
          <span>FraudShield</span>
        </Link>
        <div className="landing-nav__links">
          <a href="#features">Features</a>
          <a href="#how">How It Works</a>
          <a href="#use-cases">Use Cases</a>
          <a href="#contact">Contact</a>
        </div>
        <div className="landing-nav__app-links">
          {appLinks.map((link) => (
            <Link key={link.href} href={link.href}>
              {link.label}
            </Link>
          ))}
        </div>
        <a href="#contact" className="landing-nav__cta">
          Get Started
        </a>
      </nav>

      <section ref={heroRef} className="hero" id="home">
        <div className="hero-bg">
          <FaultyTerminal
            scale={1.5}
            gridMul={[2, 1]}
            digitSize={1.2}
            timeScale={1}
            pause={terminalPaused}
            scanlineIntensity={1}
            glitchAmount={1}
            flickerAmount={1}
            noiseAmp={0.65}
            chromaticAberration={0}
            dither={0}
            curvature={0}
            tint="#68b2f7"
            mouseReact={true}
            mouseStrength={0.5}
            pageLoadAnimation={false}
            brightness={1}
            dpr={1}
            maxFps={48}
            className=""
            style={{}}
          />
        </div>
        <div className="hero-overlay" />
        <div ref={heroContentRef} className="hero-content">
          <div className="eyebrow">
            <Sparkles size={16} />
            AI-powered real-time fraud protection
          </div>
          <h1>Stop Fraud Before It Happens</h1>
          <p>
            FraudShield helps banks, fintech apps, and payment teams detect suspicious financial
            activity instantly, explain what looks wrong, and protect users before money is lost.
          </p>
          <div className="hero-actions">
            <a href="#how" className="btn btn-primary">
              See How It Works
              <ArrowRight size={18} />
            </a>
            <Link href="/dashboard" className="btn btn-secondary">
              Try Demo
            </Link>
          </div>
          <div className="hero-proof">
            <span>
              <Timer size={18} />
              Real-time checks
            </span>
            <span>
              <LockKeyhole size={18} />
              Safer transactions
            </span>
            <span>
              <Gauge size={18} />
              Clear risk scores
            </span>
          </div>
        </div>
      </section>

      <section ref={featuresRef} className="section features-section" id="features">
        <div className="features-dotfield-bg" aria-hidden="true">
          {featuresDotFieldActive && (
            <DotField
              dotRadius={1.5}
              dotSpacing={14}
              bulgeStrength={67}
              glowRadius={160}
              sparkle={false}
              waveAmplitude={0}
              gradientFrom="#eae6ee"
              gradientTo="#4ab5be"
              glowColor="#1e3d44"
              targetFps={42}
            />
          )}
        </div>
        <div className="section-heading reveal">
          <p>Features</p>
          <h2>Everything your risk team needs to move fast</h2>
          <span>
            Simple tools for spotting suspicious activity, reviewing cases, and protecting users in
            the moment that matters.
          </span>
        </div>
        <div className="feature-grid">
          {features.map((feature, index) => {
            const Icon = feature.icon
            return (
              <article
                className="glass-card feature-card reveal"
                key={feature.title}
                style={{ "--feature-index": index } as React.CSSProperties}
              >
                <div className="card-icon">
                  <Icon size={24} />
                </div>
                <h3>{feature.title}</h3>
                <p>{feature.text}</p>
              </article>
            )
          })}
        </div>
      </section>

      <section ref={midEffectRef} className="section section-split mid-effect-section" id="how">
        <div className="mid-dotfield-bg" aria-hidden="true">
          {midDotFieldActive && (
            <DotField
              dotRadius={1.4}
              dotSpacing={16}
              bulgeStrength={58}
              glowRadius={150}
              sparkle={false}
              waveAmplitude={0}
              gradientFrom="rgba(104,178,247,0.42)"
              gradientTo="rgba(74,181,190,0.26)"
              glowColor="#123646"
              targetFps={42}
            />
          )}
        </div>
        <div className="section-heading reveal">
          <p>How it works</p>
          <h2>From payment signal to fraud decision in seconds</h2>
        </div>
        <div className="steps-grid">
          {steps.map((step, index) => {
            const Icon = step.icon
            return (
              <article
                key={step.title}
                ref={(node) => {
                  tiltRefs.current[index] = node
                }}
                className="glass-card step-card reveal"
                onMouseMove={(event) => handleTilt(index, event)}
                onMouseLeave={() => resetTilt(index)}
              >
                <span className="step-number">0{index + 1}</span>
                <Icon size={30} />
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </article>
            )
          })}
        </div>
      </section>

      <section ref={useCasesRef} className="section use-cases-section" id="use-cases">
        <div className="use-cases-dotfield-bg" aria-hidden="true">
          {useCasesDotFieldActive && (
            <DotField
              dotRadius={1.5}
              dotSpacing={14}
              bulgeStrength={67}
              glowRadius={160}
              sparkle={false}
              waveAmplitude={0}
              gradientFrom="#eae6ee"
              gradientTo="#4ab5be"
              glowColor="#1e3d44"
              targetFps={42}
            />
          )}
        </div>
        <div className="section-heading reveal">
          <p>Use cases</p>
          <h2>Designed for real fraud stories</h2>
          <span>Fraud is messy. FraudShield turns scattered signals into clear, human-readable cases.</span>
        </div>
        <div className="case-grid">
          {useCases.map((item) => (
            <article className="case-card reveal" key={item.title}>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section why-section">
        <div className="why-copy reveal">
          <p className="section-kicker">Why it matters</p>
          <h2>Trust is the real currency of digital finance</h2>
          <span>
            Every suspicious payment is a moment where your product either earns trust or loses it.
            FraudShield helps teams act before the user feels the impact.
          </span>
        </div>
        <div className="benefit-list">
          {benefits.map((benefit) => (
            <div className="benefit-item reveal" key={benefit}>
              <BadgeCheck size={22} />
              <span>{benefit}</span>
            </div>
          ))}
        </div>
      </section>

      <section ref={ctaRef} className="cta-section reveal" id="contact">
        <div className="dotfield-bg" aria-hidden="true">
          {dotFieldActive && (
            <DotField
              dotRadius={1.5}
              dotSpacing={14}
              bulgeStrength={67}
              glowRadius={160}
              sparkle={false}
              waveAmplitude={0}
              gradientFrom="#eae6ee"
              gradientTo="#4ab5be"
              glowColor="#1e3d44"
            />
          )}
        </div>
        <div className="cta-content">
          <p className="section-kicker">Ready when you are</p>
          <h2>Protect your users. Prevent fraud in real time.</h2>
          <span>
            Start with a live dashboard, explore suspicious behavior, and give your risk team the
            clarity they need.
          </span>
        </div>
        <div className="cta-actions cta-content">
          <Link href="/dashboard" className="btn btn-primary">
            Open Dashboard
            <ArrowRight size={18} />
          </Link>
          <a href="mailto:hello@fraudshield.ai" className="btn btn-secondary">
            Contact Team
          </a>
        </div>
      </section>

      <footer className="landing-footer">
        <div>
          <ShieldCheck size={20} />
          FraudShield
        </div>
        <span>Real-time financial fraud detection for safer digital payments.</span>
        <div>
          <Building2 size={18} />
          <Globe2 size={18} />
          <UserRoundCheck size={18} />
        </div>
      </footer>
    </main>
  )
}

export default function HomePage() {
  const [authenticated, setAuthenticated] = useState(false)
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loginLoading, setLoginLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [shake, setShake] = useState(false)
  const [protectedToday, setProtectedToday] = useState(2_30_00_00_00_000)

  useEffect(() => {
    const view = new URLSearchParams(window.location.search).get("view")
    if (view === "landing") setAuthenticated(true)
    if (view === "login") setAuthenticated(false)
  }, [])

  useEffect(() => {
    const id = window.setInterval(() => {
      setProtectedToday((value) => value + Math.floor(Math.random() * 240000))
    }, 1200)

    return () => window.clearInterval(id)
  }, [])

  const authenticate = async (nextUsername = username, nextPassword = password) => {
    if (loginLoading) return

    setErrorMsg(null)
    setLoginLoading(true)
    const result = await login(nextUsername.trim(), nextPassword)
    setLoginLoading(false)

    if (!result.ok) {
      setErrorMsg(result.error)
      setShake(true)
      toast.error("Authentication failed", {
        description: result.error,
      })
      window.setTimeout(() => setShake(false), 360)
      return
    }

    toast.success("Welcome back", {
      description:
        result.mode === "live"
          ? "Connected to FraudShield API"
          : "Using demo data - API offline",
    })
    setAuthenticated(true)
  }

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    await authenticate()
  }

  if (!authenticated) {
    return (
      <SignInPage
        username={username}
        password={password}
        showPassword={showPassword}
        loading={loginLoading}
        errorMsg={errorMsg}
        shake={shake}
        protectedToday={protectedToday}
        onUsernameChange={setUsername}
        onPasswordChange={setPassword}
        onTogglePassword={() => setShowPassword((value) => !value)}
        onSubmit={onSubmit}
        onCredentialsSubmit={authenticate}
        onGoogleSignIn={() =>
          toast.info("Google login is not configured yet", {
            description: "Use your backend credentials to sign in.",
          })
        }
        rightAction={<ThemeToggle />}
      />
    )
  }

  return <LandingContent />
}
