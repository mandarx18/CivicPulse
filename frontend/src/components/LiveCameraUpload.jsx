import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Layers,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  SwitchCamera,
  Trash2,
  Video,
  VideoOff,
  Zap,
} from 'lucide-react'
import {
  analyzeDepthParallax,
  analyzeFlashSpecularDelta,
  sampleVideoFramePixels,
} from '../features/livenessCheck'

const FLASH_HOLD_SECONDS = 5
const FLASH_HOLD_DURATION_MS = FLASH_HOLD_SECONDS * 1000
const FLASH_CAPTURE_DELAY_MS = 2750 // Snapshot inside 2.5s–3.0s mid-flash window

function captureVideoFrameBlob(video, maxDim = 1280) {
  const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight))
  const width = Math.round(video.videoWidth * scale)
  const height = Math.round(video.videoHeight * scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(video, 0, 0, width, height)
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve({ blob, width, height }), 'image/jpeg', 0.9)
  })
}

function formatBytes(bytes) {
  if (!bytes) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function waitMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitForSettledVideoFrames(video, frameCount = 4, minWaitMs = 260) {
  const start = performance.now()
  if (video && typeof video.requestVideoFrameCallback === 'function') {
    let seen = 0
    await new Promise((resolve) => {
      const timeoutId = setTimeout(resolve, minWaitMs + 350)
      const onFrame = () => {
        seen += 1
        if (seen >= frameCount && performance.now() - start >= minWaitMs) {
          clearTimeout(timeoutId)
          resolve()
          return
        }
        if (performance.now() - start >= minWaitMs + 320) {
          clearTimeout(timeoutId)
          resolve()
          return
        }
        video.requestVideoFrameCallback(onFrame)
      }
      video.requestVideoFrameCallback(onFrame)
    })
    return
  }
  await waitMs(minWaitMs)
}

export function LiveCameraUpload({
  file,
  captureMeta,
  onChange,
  enableLightChallenge = false,
}) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const mountedRef = useRef(true)

  const [cameraOpen, setCameraOpen] = useState(false)
  const [facingMode, setFacingMode] = useState('environment')
  const [cameraError, setCameraError] = useState('')
  const [torchSupported, setTorchSupported] = useState(false)
  const [capturingFlash, setCapturingFlash] = useState(false)
  const [screenFlashActive, setScreenFlashActive] = useState(false)
  const [flashSecondsLeft, setFlashSecondsLeft] = useState(0)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  const stopCameraStream = () => {
    setScreenFlashActive(false)
    setFlashSecondsLeft(0)
    setCapturingFlash(false)
    setTorchSupported(false)
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          if (track.getCapabilities?.()?.torch) {
            void track.applyConstraints({ advanced: [{ torch: false }] })
          }
        } catch {
          // Ignore torch cleanup errors on unsupported tracks
        }
        track.stop()
      })
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraOpen(false)
  }

  useEffect(() => () => stopCameraStream(), [])

  const startCamera = async (requestedFacing = facingMode) => {
    setCameraError('')

    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        'Live camera streaming is unavailable in this browser context. Open this page in a camera-enabled browser over HTTPS or localhost.'
      )
      return
    }

    stopCameraStream()

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: requestedFacing },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      })
      streamRef.current = stream
      const videoTrack = stream.getVideoTracks?.()[0]
      setTorchSupported(
        requestedFacing !== 'user' && Boolean(videoTrack?.getCapabilities?.()?.torch)
      )
      setCameraOpen(true)
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
        }
      })
    } catch (err) {
      const denied = err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
      setCameraError(
        denied
          ? 'Camera permission was denied. Allow camera access in your browser settings and try again.'
          : 'No active camera device detected. Connect or enable a camera to capture live evidence.'
      )
      setCameraOpen(false)
    }
  }

  const toggleFacingMode = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment'
    setFacingMode(next)
    if (cameraOpen) {
      startCamera(next)
    }
  }

  const runLightChallenge = async (video) => {
    if (!enableLightChallenge) return null

    const baselinePixels = sampleVideoFramePixels(video)
    if (!baselinePixels) {
      return {
        capturedShot: null,
        livenessCheck: {
          ...analyzeFlashSpecularDelta({
            baselinePixels: null,
            litPixels: null,
            method: 'none',
          }),
          depthCheck: analyzeDepthParallax({ frameAPixels: null, frameBPixels: null }),
        },
      }
    }

    const videoTrack = streamRef.current?.getVideoTracks?.()[0]
    const canUseRearTorch =
      facingMode !== 'user' && Boolean(videoTrack?.getCapabilities?.()?.torch)
    let method = 'screen-flash'
    let usedTorch = false
    let wakeLock = null
    let countdownId = null
    let enteredFullscreen = false
    const rootStyle = typeof document !== 'undefined' ? document.documentElement.style : null
    const prevRootBg = rootStyle ? rootStyle.backgroundColor : ''
    const prevRootFilter = rootStyle ? rootStyle.filter : ''

    const startTime = performance.now()
    setFlashSecondsLeft(FLASH_HOLD_SECONDS)
    countdownId = setInterval(() => {
      if (!mountedRef.current) return
      const elapsed = performance.now() - startTime
      const remaining = Math.max(1, Math.ceil((FLASH_HOLD_DURATION_MS - elapsed) / 1000))
      setFlashSecondsLeft(remaining)
    }, 250)

    try {
      // Request screen wake lock quietly (no permission prompt) if supported during the 5s hold
      if (typeof navigator !== 'undefined' && navigator.wakeLock?.request) {
        wakeLock = await navigator.wakeLock.request('screen').catch(() => null)
      }

      if (canUseRearTorch) {
        try {
          await videoTrack.applyConstraints({ advanced: [{ torch: true }] })
          usedTorch = true
          method = 'torch'
          await waitForSettledVideoFrames(video, 4, 280)
        } catch {
          usedTorch = false
          method = 'screen-flash'
        }
      }

      if (!usedTorch) {
        // Maximize display emission to 100% pure white pixels across the entire viewport (no OS prompt)
        if (
          typeof document !== 'undefined' &&
          !document.fullscreenElement &&
          document.documentElement?.requestFullscreen
        ) {
          try {
            await document.documentElement.requestFullscreen()
            enteredFullscreen = true
          } catch {
            // Continue smoothly if fullscreen is blocked by browser context
          }
        }
        if (rootStyle) {
          rootStyle.backgroundColor = '#ffffff'
          rootStyle.filter = 'brightness(1.25) contrast(1.05)'
        }
        setScreenFlashActive(true)
        await waitForSettledVideoFrames(video, 4, 280)
      }

      const litPixels = sampleVideoFramePixels(video)
      const frameAPixels = litPixels || baselinePixels

      // Capture the actual evidence photograph at 2.75s (within 2.5s–3.0s) while flash is triggered
      const waitUntilCapture = Math.max(0, FLASH_CAPTURE_DELAY_MS - (performance.now() - startTime))
      if (waitUntilCapture > 0) {
        await waitMs(waitUntilCapture)
      }
      const capturedShot = await captureVideoFrameBlob(video)

      // Maintain maximum-luminance flash hold for the remainder of the 5-second window
      const elapsedAfterShot = performance.now() - startTime
      const remainingBeforeDepth = Math.max(250, FLASH_HOLD_DURATION_MS - elapsedAfterShot - 250)
      await waitMs(remainingBeforeDepth)

      const frameBPixels = sampleVideoFramePixels(video)

      const remainingFinal = FLASH_HOLD_DURATION_MS - (performance.now() - startTime)
      if (remainingFinal > 0) {
        await waitMs(remainingFinal)
      }

      const glareResult = analyzeFlashSpecularDelta({
        baselinePixels,
        litPixels,
        method,
      })
      const depthCheck = analyzeDepthParallax({
        frameAPixels,
        frameBPixels,
      })

      return {
        capturedShot,
        livenessCheck: {
          ...glareResult,
          flashDurationSec: FLASH_HOLD_SECONDS,
          depthCheck,
        },
      }
    } catch {
      return {
        capturedShot: null,
        livenessCheck: {
          ...analyzeFlashSpecularDelta({
            baselinePixels: null,
            litPixels: null,
            method: 'none',
          }),
          depthCheck: analyzeDepthParallax({ frameAPixels: null, frameBPixels: null }),
        },
      }
    } finally {
      if (countdownId) clearInterval(countdownId)
      if (rootStyle) {
        rootStyle.backgroundColor = prevRootBg
        rootStyle.filter = prevRootFilter
      }
      if (
        enteredFullscreen &&
        typeof document !== 'undefined' &&
        document.fullscreenElement &&
        document.exitFullscreen
      ) {
        try {
          await document.exitFullscreen()
        } catch {
          // Ignore fullscreen exit error
        }
      }
      if (wakeLock?.release) {
        try {
          await wakeLock.release()
        } catch {
          // Ignore wake lock release error
        }
      }
      if (usedTorch && videoTrack) {
        try {
          await videoTrack.applyConstraints({ advanced: [{ torch: false }] })
        } catch {
          // Ignore torch off cleanup error
        }
      }
      setScreenFlashActive(false)
      setFlashSecondsLeft(0)
    }
  }

  const captureFromVideo = async () => {
    if (capturingFlash) return
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera frame is still warming up. Wait a moment and try capturing again.')
      return
    }

    let livenessCheck = null
    let shot = null

    if (enableLightChallenge) {
      setCapturingFlash(true)
      try {
        const result = await runLightChallenge(video)
        livenessCheck = result?.livenessCheck || null
        shot = result?.capturedShot || null
      } finally {
        setCapturingFlash(false)
      }
    }

    if (!shot?.blob) {
      shot = await captureVideoFrameBlob(video)
    }

    if (!shot?.blob) {
      setCameraError('Failed to capture image from live camera stream.')
      return
    }
    const capturedFile = new File([shot.blob], `civicpulse-live-${Date.now()}.jpg`, {
      type: 'image/jpeg',
    })
    stopCameraStream()
    onChange(capturedFile, {
      source: 'live-camera',
      dimensions: `${shot.width} × ${shot.height}`,
      capturedAt: new Date().toLocaleTimeString(),
      livenessCheck,
    })
  }

  return (
    <section
      aria-labelledby="live-camera-heading"
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-civic-blue">
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            Step 1 · Live Camera Capture
          </span>
          <h2 id="live-camera-heading" className="mt-2 font-display text-lg font-bold text-navy-900">
            Capture Live Photo Evidence
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Live camera capture only (auto-resized to 1280px max). Retaking invalidates any prior AI
            analysis draft.
          </p>
        </div>

        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {!cameraOpen ? (
            <button
              type="button"
              onClick={() => startCamera(facingMode)}
              className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-navy-800 sm:w-auto"
            >
              <Video className="h-4 w-4" aria-hidden="true" />
              {file ? 'Retake Live Photo' : 'Open Live Camera'}
            </button>
          ) : (
            <button
              type="button"
              onClick={stopCameraStream}
              className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100 sm:w-auto"
            >
              <VideoOff className="h-4 w-4" aria-hidden="true" />
              Close Camera
            </button>
          )}
        </div>
      </div>

      {cameraError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs font-medium text-amber-950"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <span>{cameraError}</span>
        </div>
      )}

      {/* Fullscreen max-white flash overlay via portal held for 5s on front camera & laptops */}
      {screenFlashActive &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-live="polite"
            className="pointer-events-none fixed inset-0 z-[99999] flex items-end justify-center bg-white pb-6"
            style={{ filter: 'brightness(1.15)' }}
          >
            <span className="rounded-full border-2 border-[#0E1116] bg-[#FFD60A] px-4 py-1.5 font-mono text-xs font-bold text-[#0E1116] shadow-[3px_3px_0_#0E1116]">
              Max Flash &amp; 3D Depth Check · {flashSecondsLeft || FLASH_HOLD_SECONDS}s (tilt
              slightly)
            </span>
          </div>,
          document.body
        )}

      {/* Active WebRTC Live Camera Viewfinder */}
      {cameraOpen && (
        <div className="mt-4 overflow-hidden rounded-xl border border-navy-900 bg-slate-950">
          <div className="relative aspect-[4/3] w-full bg-black sm:aspect-video">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-navy-900/85 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-xs">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" aria-hidden="true" />
              LIVE CAMERA STREAM
            </div>
            {enableLightChallenge && (
              <div className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-navy-900/85 px-2.5 py-1 text-[11px] font-bold text-[#FFD60A] backdrop-blur-xs">
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                {torchSupported ? 'Mandatory Rear Flash On Capture' : 'Mandatory Display Flash'}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-2.5 bg-navy-900 px-3.5 py-3 text-white sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <button
              type="button"
              onClick={toggleFacingMode}
              disabled={capturingFlash}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/25 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50 sm:w-auto"
            >
              <SwitchCamera className="h-4 w-4" aria-hidden="true" />
              Switch Camera ({facingMode === 'environment' ? 'Rear' : 'Front'})
            </button>

            <button
              type="button"
              onClick={captureFromVideo}
              disabled={capturingFlash}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-xs transition-colors hover:bg-emerald-500 disabled:opacity-60 sm:w-auto sm:text-xs"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              {capturingFlash
                ? `Flash & Depth Check (${flashSecondsLeft || FLASH_HOLD_SECONDS}s)...`
                : 'Capture Live Photo'}
            </button>
          </div>
        </div>
      )}

      {/* Captured Live Photo Preview */}
      {!cameraOpen && previewUrl && file && (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <div className="relative max-h-72 overflow-hidden bg-slate-900">
            <img
              src={previewUrl}
              alt="Captured civic issue preview"
              className="mx-auto max-h-72 w-full object-contain"
            />
            <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-900">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              Live Camera Capture
            </span>
          </div>
          {captureMeta?.livenessCheck && (() => {
            const lc = captureMeta.livenessCheck
            const badgeStyle =
              lc.suspicionLevel === 'high'
                ? 'border-red-300 bg-red-50 text-red-900'
                : lc.suspicionLevel === 'suspect'
                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                  : lc.supported
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                    : 'border-slate-200 bg-white text-slate-700'
            return (
              <div className={`border-b px-4 py-2.5 text-xs font-medium ${badgeStyle}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold">
                    {lc.suspicionLevel === 'high' ? (
                      <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : lc.suspicionLevel === 'suspect' ? (
                      <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    {lc.suspicionLevel === 'high'
                      ? 'Screen Reflection Detected (Spoof Blocked)'
                      : lc.suspicionLevel === 'suspect'
                        ? 'Possible Screen Reflection Warning'
                        : lc.supported
                          ? `Genuine Pic — No Screen Reflection (${lc.method === 'torch' ? 'Hardware Flash' : 'Display Flash'})`
                          : 'Light-Challenge Skipped (Unsupported Device)'}
                  </span>
                  {lc.supported && (
                    <span className="font-mono text-[11px]">
                      Glare {(lc.specularRatio * 100).toFixed(2)}% · Peak Δ{lc.peakDelta}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] opacity-90">{lc.summary}</p>
                {lc.depthCheck && (
                  <p className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] opacity-95">
                    <Layers className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Depth:{' '}
                      <strong>
                        {lc.depthCheck.depthStatus === '3d-parallax'
                          ? '3D Parallax Confirmed'
                          : lc.depthCheck.depthStatus === 'planar-rigid'
                            ? 'Planar 2D Shift (AI Verifying)'
                            : lc.depthCheck.depthStatus === 'static'
                              ? 'Steady Frame (AI Depth Check)'
                              : 'Unsupported'}
                      </strong>{' '}
                      — {lc.depthCheck.summary}
                    </span>
                  </p>
                )}
              </div>
            )
          })()}
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 text-xs text-slate-700 sm:px-4">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 font-mono">
              <span className="break-all font-semibold text-navy-900">{file.name}</span>
              <span>{formatBytes(file.size)}</span>
              {captureMeta?.dimensions && <span>{captureMeta.dimensions}</span>}
              {captureMeta?.capturedAt && <span>at {captureMeta.capturedAt}</span>}
            </div>
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-100 sm:min-h-[38px]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retake
              </button>
              <button
                type="button"
                onClick={() => onChange(null, null)}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 sm:min-h-[38px]"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Empty state prompting live camera capture */}
      {!cameraOpen && !file && (
        <div className="mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-4 py-8 text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-navy-900 text-white">
            <Camera className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-3 text-sm font-bold text-navy-900">Live Camera Ready</p>
          <p className="mt-1 max-w-sm text-xs text-slate-600">
            Click <strong>Open Live Camera</strong> to capture real-time photo evidence directly
            from your device camera.
          </p>
        </div>
      )}
    </section>
  )
}
