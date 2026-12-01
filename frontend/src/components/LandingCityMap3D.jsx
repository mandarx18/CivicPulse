import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as THREE from 'three'
import {
  ISSUE_CREWS,
  ISSUE_STATUS_META,
  ISSUE_TYPE_LABELS,
  SAMPLE_CIVIC_ISSUES,
  TRACKER_STEPS,
  getScoreTier,
} from '../features/landingData'

export function IssueTypeGlyph({ type, className }) {
  if (type === 'pothole') {
    return (
      <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
        <ellipse cx="12" cy="14" rx="7" ry="3.5" />
        <path d="M5 9l3 2M19 9l-3 2M12 5v4" />
      </svg>
    )
  }
  if (type === 'garbage') {
    return (
      <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14" />
      </svg>
    )
  }
  if (type === 'drainage') {
    return (
      <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
        <path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z" />
      </svg>
    )
  }
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 21V8M12 8h5v3M9 21h6" />
      <path d="M15 11h4l-1 2h-2z" />
    </svg>
  )
}

export function LandingCityMap3D({ reportPath = '/sign-up' }) {
  const hostRef = useRef(null)
  const labelRefs = useRef({})
  const focusTargetRef = useRef(null)
  const stateRef = useRef({
    playing: true,
    hover: false,
    selectedId: null,
    visibilityMap: {},
  })

  const [typeOn, setTypeOn] = useState({ pothole: true, garbage: true, drainage: true, light: true })
  const [statOn, setStatOn] = useState({ resolved: true, pending: true, progress: true })
  const [selectedId, setSelectedId] = useState(null)
  const [playing, setPlaying] = useState(() => {
    if (typeof window === 'undefined') return true
    return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  })
  const [webglFailed, setWebglFailed] = useState(false)

  const visibleItems = useMemo(
    () => SAMPLE_CIVIC_ISSUES.filter((d) => typeOn[d.t] && statOn[d.s]),
    [typeOn, statOn]
  )

  const statusCounts = useMemo(() => {
    const counts = { resolved: 0, pending: 0, progress: 0 }
    for (const item of visibleItems) {
      counts[item.s] += 1
    }
    return counts
  }, [visibleItems])

  const selectedIssue = useMemo(
    () => visibleItems.find((d) => d.id === selectedId) || null,
    [visibleItems, selectedId]
  )

  useEffect(() => {
    stateRef.current.playing = playing
  }, [playing])

  useEffect(() => {
    stateRef.current.selectedId = selectedIssue?.id || null
  }, [selectedIssue])

  useEffect(() => {
    const map = {}
    for (const d of SAMPLE_CIVIC_ISSUES) {
      map[d.id] = Boolean(typeOn[d.t] && statOn[d.s])
    }
    stateRef.current.visibilityMap = map
  }, [typeOn, statOn])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedId(null)
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [])

  useEffect(() => {
    const host = hostRef.current
    if (!host) return undefined

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      })
    } catch {
      queueMicrotask(() => setWebglFailed(true))
      return undefined
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    host.insertBefore(renderer.domElement, host.firstChild)

    const scene = new THREE.Scene()
    const cam = new THREE.PerspectiveCamera(36, 1, 0.1, 100)
    scene.add(new THREE.AmbientLight(0xffffff, 0.95))
    const dl = new THREE.DirectionalLight(0xffffff, 0.95)
    dl.position.set(6, 12, 8)
    scene.add(dl)
    const rim = new THREE.PointLight(0xffd60a, 0.6, 40)
    rim.position.set(-9, 7, -7)
    scene.add(rim)

    const city = new THREE.Group()
    scene.add(city)

    let seed = 7
    const rnd = () => {
      seed = (seed + 0x6d2b79f5) | 0
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }

    // Road disc slab
    const slab = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.4, 0.5, 72),
      new THREE.MeshStandardMaterial({ color: 0x10151c, roughness: 0.9 })
    )
    slab.position.y = 0
    city.add(slab)

    const edge = new THREE.Mesh(
      new THREE.TorusGeometry(7.2, 0.05, 8, 96),
      new THREE.MeshBasicMaterial({ color: 0xffd60a })
    )
    edge.rotation.x = Math.PI / 2
    edge.position.y = 0.25
    city.add(edge)

    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(6.6, 0.015, 6, 96),
      new THREE.MeshBasicMaterial({ color: 0x3a4350, transparent: true, opacity: 0.9 })
    )
    ring2.rotation.x = Math.PI / 2
    ring2.position.y = 0.26
    city.add(ring2)

    // Roads + intersection nodes
    const roadMat = new THREE.MeshBasicMaterial({ color: 0xffd60a, transparent: true, opacity: 0.95 })
    ;[-4, -2, 0, 2, 4].forEach((p) => {
      const half = Math.sqrt(49 - p * p) - 0.25
      const a = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 0.14), roadMat)
      a.rotation.x = -Math.PI / 2
      a.position.set(0, 0.27, p)
      city.add(a)

      const b = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, 0.14), roadMat)
      b.rotation.x = -Math.PI / 2
      b.rotation.z = Math.PI / 2
      b.position.set(p, 0.27, 0)
      city.add(b)

      ;[-4, -2, 0, 2, 4].forEach((q) => {
        if (Math.hypot(p, q) > 6.3) return
        const node = new THREE.Mesh(
          new THREE.RingGeometry(0.15, 0.21, 24),
          new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
        )
        node.rotation.x = -Math.PI / 2
        node.position.set(p, 0.285, q)
        city.add(node)
      })
    })

    // Buildings & trees
    const winTex = () => {
      const c = document.createElement('canvas')
      c.width = 64
      c.height = 128
      const g = c.getContext('2d')
      g.fillStyle = '#EEF2F6'
      g.fillRect(0, 0, 64, 128)
      const cols = ['#33425A', '#33425A', '#4B5E7D', '#4B5E7D', '#FFC400']
      for (let y = 6; y < 122; y += 10) {
        for (let x = 6; x < 56; x += 10) {
          if (rnd() < 0.62) {
            g.fillStyle = cols[(rnd() * cols.length) | 0]
            g.fillRect(x, y, 5, 6)
          }
        }
      }
      const tex = new THREE.CanvasTexture(c)
      tex.wrapS = THREE.RepeatWrapping
      tex.wrapT = THREE.RepeatWrapping
      return tex
    }

    const bases = [winTex(), winTex(), winTex(), winTex()]
    const topMat = new THREE.MeshStandardMaterial({ color: 0xfafbfd, roughness: 0.6 })
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x2fb66b, roughness: 0.7 })

    for (let i = 0; i < 6; i += 1) {
      for (let j = 0; j < 6; j += 1) {
        const cx = i * 2 - 5
        const cz = j * 2 - 5
        if (Math.hypot(cx, cz) > 6.1) continue
        if (rnd() < 0.16) {
          const tr = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.75, 8), treeMat)
          tr.position.set(cx + (rnd() - 0.5) * 0.4, 0.65, cz + (rnd() - 0.5) * 0.4)
          city.add(tr)
          const tr2 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 8), treeMat)
          tr2.position.set(tr.position.x + 0.45, 0.55, tr.position.z - 0.3)
          city.add(tr2)
          continue
        }
        const dist = Math.hypot(cx, cz)
        const h = 0.7 + rnd() * 1.3 + Math.max(0, 2.2 - dist * 0.38) * rnd() * 1.2
        const w = 1 + rnd() * 0.4
        const dpt = 1 + rnd() * 0.4
        const tx = bases[(rnd() * 4) | 0].clone()
        tx.needsUpdate = true
        tx.repeat.set(Math.max(1, Math.round(w * 1.3)), Math.max(1, Math.round(h * 1.5)))
        const tints = [0xffffff, 0xe6ecf3, 0xd3dce8]
        const side = new THREE.MeshStandardMaterial({
          color: tints[(rnd() * 3) | 0],
          map: tx,
          roughness: 0.85,
        })
        const building = new THREE.Mesh(new THREE.BoxGeometry(w, h, dpt), [
          side,
          side,
          topMat,
          topMat,
          side,
          side,
        ])
        building.position.set(cx, 0.25 + h / 2, cz)
        city.add(building)

        if (h > 2.2) {
          const antenna = new THREE.Mesh(
            new THREE.CylinderGeometry(0.02, 0.02, 0.6, 5),
            new THREE.MeshBasicMaterial({ color: 0x111418 })
          )
          antenna.position.set(cx, 0.25 + h + 0.3, cz)
          city.add(antenna)
          const tip = new THREE.Mesh(
            new THREE.SphereGeometry(0.05, 8, 8),
            new THREE.MeshBasicMaterial({ color: 0xff6b6b })
          )
          tip.position.set(cx, 0.25 + h + 0.62, cz)
          city.add(tip)
        }
      }
    }

    // Moving cars
    const cars = [
      [0xef4444, 'x', -2, 0.3],
      [0x3b82f6, 'z', 2, 0.24],
      [0xffffff, 'x', 4, -0.2],
    ].map(([color, ax, p, sp]) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.3, 0.14, 0.17),
        new THREE.MeshBasicMaterial({ color })
      )
      m.position.y = 0.36
      if (ax === 'z') m.rotation.y = Math.PI / 2
      city.add(m)
      return { m, ax, p, sp, t: rnd() * 10 }
    })

    // Issue markers
    const markers = SAMPLE_CIVIC_ISSUES.map((d) => {
      const g = new THREE.Group()
      g.position.set(d.x, 0.27, d.z)
      const col = ISSUE_STATUS_META[d.s].hex
      const stem = new THREE.Mesh(
        new THREE.ConeGeometry(0.1, 0.55, 10),
        new THREE.MeshBasicMaterial({ color: col })
      )
      stem.rotation.x = Math.PI
      stem.position.y = 0.3
      g.add(stem)

      const head = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 16, 16),
        new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.9,
        })
      )
      head.position.y = 0.75
      g.add(head)

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.36, 32),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
        })
      )
      ring.rotation.x = -Math.PI / 2
      ring.position.y = 0.03
      g.add(ring)

      city.add(g)
      return { data: d, group: g, head, ring, phase: rnd() * 6 }
    })

    // Sizing
    const elev = (36 * Math.PI) / 180
    const resize = () => {
      const w = host.clientWidth
      const h = host.clientHeight
      if (!w || !h) return
      renderer.setSize(w, h)
      cam.aspect = w / h
      const th = Math.tan((cam.fov * Math.PI) / 360)
      cam.userData.dist = Math.max(15.5 / (th * 2 * cam.aspect), 11.5 / (th * 2))
      cam.updateProjectionMatrix()
    }

    let ro
    if ('ResizeObserver' in window) {
      ro = new ResizeObserver(resize)
      ro.observe(host)
    } else {
      window.addEventListener('resize', resize)
    }
    resize()

    // Interaction
    let rotY = 0
    let vel = 0
    let dragging = false
    let lastX = 0
    let lastT = 0
    let moved = false
    let idleAt = 0
    let tween = null
    let px = 0
    let py = 0

    focusTargetRef.current = (d) => {
      const target = Math.atan2(-d.x, d.z)
      const cur = rotY
      const TAU = Math.PI * 2
      const diff = ((((target - cur) % TAU) + TAU + Math.PI) % TAU) - Math.PI
      tween = { a: cur, b: cur + diff, t: 0 }
      idleAt = performance.now()
    }

    const onPointerDown = (e) => {
      if (e.target.closest('.lbl,.pop,.pp')) return
      dragging = true
      moved = false
      lastX = e.clientX
      lastT = performance.now()
      vel = 0
      tween = null
      try {
        host.setPointerCapture(e.pointerId)
      } catch {
        // Ignore capture failure on non-primary pointers
      }
    }

    const onPointerMove = (e) => {
      const r = host.getBoundingClientRect()
      px = ((e.clientX - r.left) / r.width - 0.5) * 2
      py = ((e.clientY - r.top) / r.height - 0.5) * 2
      if (!dragging) return
      const dx = e.clientX - lastX
      if (Math.abs(dx) > 2) moved = true
      const now = performance.now()
      const dt = Math.max(1, now - lastT)
      rotY += dx * 0.008
      vel = (dx * 0.008) / (dt / 1000)
      lastX = e.clientX
      lastT = now
      idleAt = now
    }

    const onPointerUp = () => {
      dragging = false
      idleAt = performance.now()
      setTimeout(() => {
        moved = false
      }, 0)
    }

    const onPointerEnter = () => {
      stateRef.current.hover = true
    }

    const onPointerLeave = () => {
      stateRef.current.hover = false
      px = 0
      py = 0
    }

    const onHostClick = (e) => {
      if ((e.target === host || e.target.tagName === 'CANVAS') && !moved) {
        setSelectedId(null)
      }
    }

    const onKeyDown = (e) => {
      if (e.key === 'ArrowLeft') rotY -= 0.2
      if (e.key === 'ArrowRight') rotY += 0.2
    }

    host.addEventListener('pointerdown', onPointerDown)
    host.addEventListener('pointermove', onPointerMove)
    host.addEventListener('pointerup', onPointerUp)
    host.addEventListener('pointercancel', onPointerUp)
    host.addEventListener('pointerenter', onPointerEnter)
    host.addEventListener('pointerleave', onPointerLeave)
    host.addEventListener('click', onHostClick)
    host.addEventListener('keydown', onKeyDown)

    let visible = true
    let io
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver((es) => {
        visible = es[0].isIntersecting
      })
      io.observe(host)
    }

    let rafId = 0
    let last = performance.now()
    let camX = 0
    let camY = 0
    const tmp = new THREE.Vector3()
    const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2)

    const frame = (now) => {
      rafId = requestAnimationFrame(frame)
      if (!visible || document.hidden) {
        last = now
        return
      }
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now

      if (tween) {
        tween.t += dt / 0.8
        const k = Math.min(1, tween.t)
        rotY = tween.a + (tween.b - tween.a) * ease(k)
        if (k >= 1) tween = null
      } else if (!dragging) {
        if (Math.abs(vel) > 0.01) {
          rotY += vel * dt
          vel *= Math.pow(0.04, dt)
        } else if (
          stateRef.current.playing &&
          !stateRef.current.hover &&
          !stateRef.current.selectedId &&
          now - idleAt > 2000
        ) {
          rotY += dt * 0.14
        }
      }

      city.rotation.y = rotY
      camX += (px * 1.4 - camX) * 0.06
      camY += (py * 0.8 - camY) * 0.06
      const d = cam.userData.dist || 22
      cam.position.set(camX, d * Math.sin(elev) - camY, d * Math.cos(elev))
      cam.lookAt(0, 0.4, 0)

      const t = now / 1000
      cars.forEach((c) => {
        c.t += dt * c.sp * 3
        const u = (((c.t % 12) + 12) % 12) - 6
        if (c.ax === 'x') c.m.position.set(u, 0.36, c.p)
        else c.m.position.set(c.p, 0.36, u)
      })

      const visMap = stateRef.current.visibilityMap
      const currentSel = stateRef.current.selectedId

      markers.forEach((m) => {
        const isOn = Boolean(visMap[m.data.id])
        m.group.visible = isOn
        if (!isOn) return
        m.head.position.y = 0.75 + Math.sin(t * 1.6 + m.phase) * 0.05
        const isSel = m.data.id === currentSel
        m.head.scale.setScalar(isSel ? 1.3 : 1)
        if (m.data.s === 'resolved') {
          m.ring.scale.setScalar(1)
          m.ring.material.opacity = 0.6
        } else {
          const k = (t * 0.7 + m.phase) % 1
          m.ring.scale.setScalar(1 + k * 1.6)
          m.ring.material.opacity = 0.8 * (1 - k)
        }
      })

      renderer.render(scene, cam)

      city.updateMatrixWorld(true)
      cam.updateMatrixWorld(true)
      const w = host.clientWidth
      const h = host.clientHeight
      const cl = cam.position.length()

      markers.forEach((m) => {
        const el = labelRefs.current[m.data.id]
        if (!el || !visMap[m.data.id]) return
        tmp.setFromMatrixPosition(m.group.matrixWorld)
        tmp.y += 1.15
        const far = tmp.distanceTo(cam.position) > cl
        tmp.project(cam)
        const x = (tmp.x * 0.5 + 0.5) * w
        const y = (-tmp.y * 0.5 + 0.5) * h
        el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`
        el.style.zIndex = m.data.id === currentSel ? '2000' : String(Math.round((1 - tmp.z) * 1000))
        el.style.opacity = far && m.data.id !== currentSel ? '0.6' : '1'
      })
    }

    rafId = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(rafId)
      if (ro) ro.disconnect()
      else window.removeEventListener('resize', resize)
      if (io) io.disconnect()
      host.removeEventListener('pointerdown', onPointerDown)
      host.removeEventListener('pointermove', onPointerMove)
      host.removeEventListener('pointerup', onPointerUp)
      host.removeEventListener('pointercancel', onPointerUp)
      host.removeEventListener('pointerenter', onPointerEnter)
      host.removeEventListener('pointerleave', onPointerLeave)
      host.removeEventListener('click', onHostClick)
      host.removeEventListener('keydown', onKeyDown)
      renderer.dispose()
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement)
      }
    }
  }, [])

  const resetAllFilters = () => {
    setTypeOn({ pothole: true, garbage: true, drainage: true, light: true })
    setStatOn({ resolved: true, pending: true, progress: true })
  }

  return (
    <div className="mapcard" aria-label="Interactive 3D civic issue map">
      <div className="mhead">
        <span className="live">
          <i />
          3D CIVIC ISSUE MAP · SAMPLE DATA
        </span>
        <div className="counts" aria-live="polite">
          {Object.entries(ISSUE_STATUS_META).map(([key, meta]) => (
            <span key={key}>
              <i style={{ background: meta.color }} />
              {statusCounts[key]} {meta.label}
            </span>
          ))}
        </div>
      </div>

      <div
        ref={hostRef}
        className="city-stage"
        role="application"
        tabIndex={0}
        aria-label="3D city map. Drag to rotate, select a marker for details."
      >
        {!webglFailed && (
          <div className="labels">
            {SAMPLE_CIVIC_ISSUES.map((d) => {
              const isVisible = typeOn[d.t] && statOn[d.s]
              const isSel = selectedIssue?.id === d.id
              return (
                <button
                  key={d.id}
                  ref={(el) => {
                    labelRefs.current[d.id] = el
                  }}
                  type="button"
                  className={`lbl${isSel ? ' sel' : ''}${isVisible ? '' : ' off'}`}
                  style={{ '--c': ISSUE_STATUS_META[d.s].color }}
                  aria-label={`${ISSUE_TYPE_LABELS[d.t]} ${d.id}, ${ISSUE_STATUS_META[d.s].label}, ward ${d.ward}`}
                  onMouseEnter={() => {
                    stateRef.current.hover = true
                  }}
                  onMouseLeave={() => {
                    stateRef.current.hover = false
                  }}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedId(d.id)
                    focusTargetRef.current?.(d)
                  }}
                >
                  <IssueTypeGlyph type={d.t} />
                  <span>{d.id}</span>
                </button>
              )
            })}
          </div>
        )}

        <div className="hint">Drag to rotate · Click a marker</div>

        <button
          type="button"
          className="pp"
          aria-label={playing ? 'Pause rotation' : 'Resume rotation'}
          onClick={(e) => {
            e.stopPropagation()
            setPlaying((p) => !p)
          }}
        >
          {playing ? (
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 5v14M16 5v14" />
            </svg>
          ) : (
            <svg className="ico" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 5l12 7-12 7z" />
            </svg>
          )}
        </button>

        {webglFailed && (
          <div className="nogl">
            3D view unavailable on this device. Use the legend to explore sample complaints.
          </div>
        )}

        {selectedIssue && (
          <div className="pop" style={{ '--c': ISSUE_STATUS_META[selectedIssue.s].color }}>
            <button
              type="button"
              className="x"
              aria-label="Close details"
              onClick={() => setSelectedId(null)}
            >
              ✕
            </button>
            <div className="id">
              <span>{selectedIssue.id}</span>
              <span className={`pill ${ISSUE_STATUS_META[selectedIssue.s].className}`}>
                <i className="dot" />
                {ISSUE_STATUS_META[selectedIssue.s].label}
              </span>
            </div>
            <h4>{selectedIssue.title}</h4>
            <div className="meta">
              {ISSUE_TYPE_LABELS[selectedIssue.t]} · {selectedIssue.loc}
            </div>
            <p style={{ marginTop: 8, color: '#3b475c' }}>{selectedIssue.d}</p>
            <div className="row">
              <span className="pill">{selectedIssue.rep} reporters</span>
              <span className="pill" style={{ color: getScoreTier(selectedIssue.score).color }}>
                Score {selectedIssue.score.toFixed(1)} · {getScoreTier(selectedIssue.score).label}
              </span>
              <span className="pill">Reported {selectedIssue.date}</span>
            </div>
            <div className="meta" style={{ marginTop: 10 }}>
              Assigned: <b style={{ color: 'var(--text)' }}>{ISSUE_CREWS[selectedIssue.t]}</b>
            </div>
            <div className="tl">
              {[0, 1, 2, 3, 4].map((idx) => (
                <i
                  key={idx}
                  className={selectedIssue.s === 'resolved' || idx <= selectedIssue.step ? 'd' : ''}
                />
              ))}
            </div>
            <div className="tlt">
              <span>Reported</span>
              <span>
                {selectedIssue.s === 'resolved'
                  ? 'Resolved'
                  : TRACKER_STEPS[selectedIssue.step]}
              </span>
            </div>
            <div
              style={{
                marginTop: 12,
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span className="meta">Sample data</span>
              <Link className="btn p sm" to={reportPath}>
                Report a similar issue
              </Link>
            </div>
          </div>
        )}
      </div>

      <div className="legend">
        <button type="button" onClick={resetAllFilters}>
          All
        </button>
        <span className="sep" />
        {Object.entries(ISSUE_TYPE_LABELS).map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={typeOn[key] ? '' : 'off'}
            onClick={() => setTypeOn((prev) => ({ ...prev, [key]: !prev[key] }))}
          >
            <IssueTypeGlyph type={key} />
            {label}
          </button>
        ))}
        <span className="sep" />
        {Object.entries(ISSUE_STATUS_META).map(([key, meta]) => (
          <button
            key={key}
            type="button"
            className={statOn[key] ? '' : 'off'}
            onClick={() => setStatOn((prev) => ({ ...prev, [key]: !prev[key] }))}
          >
            <i style={{ background: meta.color }} />
            {meta.label}
          </button>
        ))}
      </div>
    </div>
  )
}
