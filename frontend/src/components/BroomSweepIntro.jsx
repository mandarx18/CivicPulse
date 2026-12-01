import { useCallback, useEffect, useRef, useState } from 'react'
import '../styles/broom-intro.css'

const DELAY_MS = 700
const SWEEP_DURATION_MS = 4600
const FLICK_GRAVITY = 1500
const SESSION_LOG_KEY = 'civicpulse_broom_last_intro_v1'

// Tracks portals revealed in the current browser page load so hard refreshes always replay,
// while tab switches within the same portal stay instant.
const playedInCurrentLoad = new Set()

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v))
}

function randRange(min, max) {
  return min + Math.random() * (max - min)
}

function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) / 2
}

function LitterSvg({ kind }) {
  switch (kind) {
    case 0:
      // Plastic water bottle
      return (
        <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
          <g transform="rotate(-24 32 32)">
            <rect x="26" y="6" width="12" height="7" rx="2" fill="#0284C7" stroke="#0E1116" strokeWidth="2" />
            <path d="M23 14h18l4 8v28a6 6 0 0 1-6 6H25a6 6 0 0 1-6-6V22z" fill="#BAE6FD" stroke="#0E1116" strokeWidth="2.2" />
            <rect x="19" y="27" width="26" height="12" fill="#38BDF8" stroke="#0E1116" strokeWidth="1.8" />
            <path d="M25 20v29" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" opacity="0.7" />
          </g>
        </svg>
      )
    case 1:
      // Soda can
      return (
        <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
          <g transform="rotate(18 32 32)">
            <rect x="20" y="13" width="24" height="38" rx="5" fill="#EF4444" stroke="#0E1116" strokeWidth="2.2" />
            <rect x="20" y="13" width="24" height="6" rx="2" fill="#CBD5E1" stroke="#0E1116" strokeWidth="2" />
            <rect x="20" y="45" width="24" height="6" rx="2" fill="#CBD5E1" stroke="#0E1116" strokeWidth="2" />
            <path d="M22 28l20-6v10l-20 6z" fill="#FEE2E2" opacity="0.85" />
            <path d="M26 22v20" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
          </g>
        </svg>
      )
    case 2:
      // Chip wrapper
      return (
        <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
          <g transform="rotate(-12 32 32)">
            <path d="M16 14l32 4-5 14 4 17-31-3 5-16z" fill="#F59E0B" stroke="#0E1116" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M16 14l32 4M16 46l31 3" stroke="#0E1116" strokeWidth="2.5" />
            <circle cx="32" cy="31" r="8" fill="#FEF3C7" stroke="#0E1116" strokeWidth="1.8" />
            <path d="M28 31h8" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        </svg>
      )
    case 3:
      // Crumpled paper
      return (
        <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
          <path
            d="M21 15l13-4 12 8 6 13-7 16-14 4-14-7-5-15 9-15z"
            fill="#F8FAFC"
            stroke="#0E1116"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M21 26l10 6 12-9M25 42l8-10 11 5" fill="none" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )
    case 4:
      // Banana peel
      return (
        <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
          <path d="M30 14c1-4 5-4 5 0l2 9c8 4 15 13 17 23-6 2-12-3-16-11-3 8-8 14-14 17-4-2-4-8 1-16-6 3-11 4-16 1 3-9 10-16 19-18z" fill="#FACC15" stroke="#0E1116" strokeWidth="2.2" strokeLinejoin="round" />
          <rect x="29" y="10" width="7" height="5" rx="1.5" fill="#78350F" stroke="#0E1116" strokeWidth="1.5" />
        </svg>
      )
    case 5:
      // Coffee cup
      return (
        <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
          <g transform="rotate(14 32 32)">
            <path d="M20 20h24l-4 32H24z" fill="#F5EBE0" stroke="#0E1116" strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M21.5 29h21l-1.5 11H23z" fill="#92400E" stroke="#0E1116" strokeWidth="1.8" />
            <rect x="17" y="14" width="30" height="6" rx="2.5" fill="#FFFFFF" stroke="#0E1116" strokeWidth="2.2" />
            <path d="M24 10h16l1 4H23z" fill="#E2E8F0" stroke="#0E1116" strokeWidth="1.8" />
          </g>
        </svg>
      )
    default:
      // Candy wrapper
      return (
        <svg viewBox="0 0 64 64" width="56" height="56" aria-hidden="true">
          <g transform="rotate(-20 32 32)">
            <path d="M10 24l10 8-10 8V24zM54 24l-10 8 10 8V24z" fill="#EC4899" stroke="#0E1116" strokeWidth="2" strokeLinejoin="round" />
            <rect x="20" y="21" width="24" height="22" rx="7" fill="#F472B6" stroke="#0E1116" strokeWidth="2.2" />
            <path d="M25 27h14M25 35h14" stroke="#FDF2F8" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        </svg>
      )
  }
}

function BroomSvg() {
  return (
    <svg viewBox="0 0 160 380" width="150" height="360" aria-hidden="true">
      <defs>
        <linearGradient id="cp-handle-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#92400E" />
          <stop offset="45%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
        <linearGradient id="cp-straw-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
        <radialGradient id="cp-bristle-glow" cx="50%" cy="55%" r="55%">
          <stop offset="0%" stopColor="#FFD60A" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#FFD60A" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Warm bristle glow */}
      <ellipse cx="80" cy="312" rx="74" ry="52" fill="url(#cp-bristle-glow)" />

      {/* Wooden handle */}
      <rect
        x="71"
        y="12"
        width="18"
        height="226"
        rx="9"
        fill="url(#cp-handle-grad)"
        stroke="#0E1116"
        strokeWidth="3"
      />
      <rect x="74" y="18" width="4" height="206" rx="2" fill="#FBBF24" opacity="0.35" />

      {/* Binding collar / band */}
      <path
        d="M58 232h44l8 26H50z"
        fill="#0E1116"
        stroke="#0E1116"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <rect x="55" y="241" width="50" height="7" rx="3" fill="#FFD60A" />

      {/* Straw bristles */}
      <path
        d="M49 258h62l22 92c-16 8-35 12-53 12s-37-4-53-12z"
        fill="url(#cp-straw-grad)"
        stroke="#0E1116"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <g stroke="#854D0E" strokeWidth="2.1" strokeLinecap="round" opacity="0.72">
        <line x1="60" y1="262" x2="42" y2="352" />
        <line x1="70" y1="262" x2="60" y2="357" />
        <line x1="80" y1="262" x2="80" y2="359" />
        <line x1="90" y1="262" x2="100" y2="357" />
        <line x1="100" y1="262" x2="118" y2="352" />
      </g>
    </svg>
  )
}

function buildLitterItems(vw, vh) {
  const areaRatio = clamp((vw * vh) / (1440 * 900), 0.15, 1.35)
  const count = clamp(Math.round(24 + ((areaRatio - 0.15) / 1.2) * 22), 24, 46)
  const items = []
  for (let i = 0; i < count; i += 1) {
    const xPct = randRange(3, 97)
    const yPct = randRange(14, 94)
    items.push({
      id: i,
      kind: i % 7,
      x: (xPct / 100) * vw,
      y: (yPct / 100) * vh,
      xPct,
      yPct,
      rot: randRange(0, 360),
      scale: randRange(0.8, 1.5),
      vx: 0,
      vy: 0,
      spin: 0,
      opacity: 1,
      state: 'idle', // idle -> scheduled -> flying -> done
      flickAtMs: Infinity,
      flightElapsed: 0,
    })
  }
  return items
}

export function BroomSweepIntro({ portal = 'landing', children }) {
  const [introActive, setIntroActive] = useState(() => {
    if (typeof window === 'undefined') return false
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduced) return false
    return !playedInCurrentLoad.has(portal)
  })
  const [cleanShown, setCleanShown] = useState(!introActive)
  const [litterSeeds, setLitterSeeds] = useState(() =>
    introActive && typeof window !== 'undefined'
      ? buildLitterItems(window.innerWidth, window.innerHeight)
      : []
  )

  const veilRef = useRef(null)
  const broomRef = useRef(null)
  const canvasRef = useRef(null)
  const itemRefs = useRef([])
  const rafRef = useRef(null)
  const activeRef = useRef(introActive)

  const finishIntro = useCallback(() => {
    if (!activeRef.current) return
    activeRef.current = false
    playedInCurrentLoad.add(portal)
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    try {
      sessionStorage.setItem(
        SESSION_LOG_KEY,
        JSON.stringify({ portal, completedAt: Date.now() })
      )
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
    setCleanShown(true)
    setIntroActive(false)
    setLitterSeeds([])
  }, [portal])

  useEffect(() => {
    if (!introActive) return undefined
    activeRef.current = true

    let vw = window.innerWidth
    let vh = window.innerHeight
    const vhScale = () => clamp(vh / 900, 0.5, 1)

    const items = litterSeeds.map((seed) => ({ ...seed }))
    const particles = []

    const spawnDust = (x, y, count = 2, speedBias = 1) => {
      for (let i = 0; i < count; i += 1) {
        particles.push({
          type: 'dust',
          x: x + randRange(-14, 14),
          y: y + randRange(-10, 10),
          vx: randRange(-45, 90) * speedBias,
          vy: randRange(-95, -20),
          r: randRange(8, 16) * vhScale(),
          growRate: randRange(24, 42) * vhScale(),
          alpha: randRange(0.32, 0.55),
          life: 0,
          maxLife: randRange(0.45, 0.8),
        })
      }
    }

    const spawnSparkle = (x, y) => {
      particles.push({
        type: 'sparkle',
        x: x + randRange(-26, 26) * vhScale(),
        y: y + randRange(-20, 16) * vhScale(),
        vx: randRange(-60, 40),
        vy: randRange(-80, 20),
        r: randRange(2.2, 4.8) * vhScale(),
        alpha: 0.95,
        life: 0,
        maxLife: randRange(0.35, 0.7),
      })
    }

    const resizeCanvas = () => {
      vw = window.innerWidth
      vh = window.innerHeight
      const canvas = canvasRef.current
      if (!canvas) return
      const dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(vw * dpr)
      canvas.height = Math.round(vh * dpr)
      const ctx = canvas.getContext('2d')
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
      items.forEach((item) => {
        if (item.state === 'idle') {
          item.x = (item.xPct / 100) * vw
          item.y = (item.yPct / 100) * vh
        }
      })
    }

    resizeCanvas()
    window.addEventListener('resize', resizeCanvas)

    const applyItemTransform = (item, idx) => {
      const el = itemRefs.current[idx]
      if (!el) return
      const s = item.scale * vhScale()
      el.style.transform = `translate3d(${(item.x - 28).toFixed(1)}px, ${(item.y - 28).toFixed(1)}px, 0) rotate(${item.rot.toFixed(1)}deg) scale(${s.toFixed(3)})`
      el.style.opacity = String(item.opacity)
    }

    items.forEach((item, idx) => applyItemTransform(item, idx))

    if (veilRef.current) {
      veilRef.current.style.setProperty('--e', '-20%')
    }

    const startMs = performance.now()
    let lastMs = startMs
    let revealedClean = false

    const frame = (now) => {
      if (!activeRef.current) return
      const dt = Math.min(0.04, Math.max(0.001, (now - lastMs) / 1000))
      lastMs = now

      const elapsedMs = now - startMs
      const sweepElapsed = Math.max(0, elapsedMs - DELAY_MS)
      const rawProgress = clamp(sweepElapsed / SWEEP_DURATION_MS, 0, 1)
      const eased = easeInOutSine(rawProgress)
      const bScale = vhScale()

      const broomX = -160 + (vw + 420) * eased
      const broomY = vh * 0.64 + Math.sin(rawProgress * 2 * Math.PI) * (vh * 0.1)
      const broomRot = -24 + Math.sin(rawProgress * 5 * Math.PI) * 7
      const broomFrontX = broomX + 42 * bScale

      if (broomRef.current) {
        broomRef.current.style.transform = `translate3d(${(broomX - 75).toFixed(1)}px, ${(broomY - 318).toFixed(1)}px, 0) rotate(${broomRot.toFixed(2)}deg) scale(${bScale.toFixed(3)})`
      }

      if (veilRef.current) {
        const maskPct = ((broomFrontX / Math.max(1, vw)) * 100).toFixed(2)
        veilRef.current.style.setProperty('--e', `${maskPct}%`)
      }

      if (!revealedClean && rawProgress >= 0.5) {
        revealedClean = true
        setCleanShown(true)
      }

      if (rawProgress > 0 && rawProgress < 1) {
        if (Math.random() < 0.45) spawnDust(broomFrontX - 18, broomY + 6, 1, 0.6)
        if (Math.random() < 0.72) spawnSparkle(broomFrontX - 10, broomY)
      }

      let activeLitterCount = 0
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i]
        if (item.state === 'idle' && rawProgress > 0 && broomFrontX >= item.x) {
          const delayFromDistance = (Math.abs(item.y - broomY) / Math.max(1, vh)) * 260
          item.state = 'scheduled'
          item.flickAtMs = elapsedMs + delayFromDistance
        }
        if (item.state === 'scheduled' && elapsedMs >= item.flickAtMs) {
          item.state = 'flying'
          item.vx = randRange(300, 720)
          item.vy = -randRange(260, 680)
          item.spin = (Math.random() < 0.5 ? -1 : 1) * randRange(240, 760)
          item.flightElapsed = 0
          spawnDust(item.x, item.y, 2, 1.1)
        }
        if (item.state === 'flying') {
          item.flightElapsed += dt
          item.vy += FLICK_GRAVITY * dt
          item.x += item.vx * dt
          item.y += item.vy * dt
          item.rot += item.spin * dt
          if (item.flightElapsed > 0.55) {
            item.opacity = Math.max(0, 1 - (item.flightElapsed - 0.55) / 0.6)
          }
          if (item.x > vw + 120 || item.y > vh + 140 || item.opacity <= 0) {
            item.state = 'done'
            item.opacity = 0
          }
          applyItemTransform(item, i)
        }
        if (item.state !== 'done') {
          activeLitterCount += 1
        }
      }

      // Draw dust puffs and gold sparkles on canvas
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      if (ctx) {
        ctx.clearRect(0, 0, vw, vh)
        for (let i = particles.length - 1; i >= 0; i -= 1) {
          const p = particles[i]
          p.life += dt
          if (p.life >= p.maxLife) {
            particles.splice(i, 1)
            continue
          }
          p.x += p.vx * dt
          p.y += p.vy * dt
          const progress = p.life / p.maxLife
          const alpha = p.alpha * (1 - progress)
          if (p.type === 'dust') {
            const radius = p.r + p.growRate * p.life
            ctx.beginPath()
            ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
            ctx.fillStyle = `rgba(182, 173, 162, ${alpha.toFixed(3)})`
            ctx.fill()
          } else {
            ctx.save()
            ctx.translate(p.x, p.y)
            ctx.fillStyle = `rgba(255, 214, 10, ${alpha.toFixed(3)})`
            ctx.beginPath()
            const s = p.r * (1 - progress * 0.4)
            ctx.moveTo(0, -s * 1.6)
            ctx.lineTo(s * 0.45, -s * 0.45)
            ctx.lineTo(s * 1.6, 0)
            ctx.lineTo(s * 0.45, s * 0.45)
            ctx.lineTo(0, s * 1.6)
            ctx.lineTo(-s * 0.45, s * 0.45)
            ctx.lineTo(-s * 1.6, 0)
            ctx.lineTo(-s * 0.45, -s * 0.45)
            ctx.closePath()
            ctx.fill()
            ctx.restore()
          }
        }
      }

      if (rawProgress >= 1 && activeLitterCount === 0 && particles.length === 0) {
        finishIntro()
        return
      }

      rafRef.current = requestAnimationFrame(frame)
    }

    rafRef.current = requestAnimationFrame(frame)

    return () => {
      window.removeEventListener('resize', resizeCanvas)
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current)
        rafRef.current = null
      }
    }
  }, [introActive, litterSeeds, finishIntro])

  const cleanClassName = introActive
    ? `cp-clean-shell cp-intro-active ${cleanShown ? 'show' : 'cp-intro-pending'}`
    : 'cp-clean-shell'

  return (
    <>
      <div id="clean" className={cleanClassName}>
        {children}
      </div>

      {introActive && (
        <div className="cp-intro-stage" aria-hidden="false">
          <div id="veil" ref={veilRef} aria-hidden="true" />
          <div id="litter" aria-hidden="true">
            {litterSeeds.map((item, idx) => (
              <div
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el
                }}
                className="cp-litter-item"
              >
                <LitterSvg kind={item.kind} />
              </div>
            ))}
          </div>
          <canvas ref={canvasRef} className="cp-dust-canvas" aria-hidden="true" />
          <div id="broom" ref={broomRef} aria-hidden="true">
            <BroomSvg />
          </div>
          <button
            type="button"
            onClick={finishIntro}
            className="cp-skip-intro-btn"
            aria-label="Skip intro animation"
          >
            Skip →
          </button>
        </div>
      )}
    </>
  )
}
