import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  RefreshCw,
  SwitchCamera,
  Trash2,
  Video,
  VideoOff,
} from 'lucide-react'

function formatBytes(bytes) {
  if (!bytes) return '0 KB'
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function LiveCameraUpload({ file, captureMeta, onChange }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)

  const [cameraOpen, setCameraOpen] = useState(false)
  const [facingMode, setFacingMode] = useState('environment')
  const [cameraError, setCameraError] = useState('')

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file])

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl)
      }
    }
  }, [previewUrl])

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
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

  const captureFromVideo = () => {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera frame is still warming up. Wait a moment and try capturing again.')
      return
    }

    const maxDim = 1280
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight))
    const width = Math.round(video.videoWidth * scale)
    const height = Math.round(video.videoHeight * scale)

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(video, 0, 0, width, height)

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setCameraError('Failed to capture image from live camera stream.')
          return
        }
        const capturedFile = new File([blob], `civicpulse-live-${Date.now()}.jpg`, {
          type: 'image/jpeg',
        })
        stopCameraStream()
        onChange(capturedFile, {
          source: 'live-camera',
          dimensions: `${width} × ${height}`,
          capturedAt: new Date().toLocaleTimeString(),
        })
      },
      'image/jpeg',
      0.9
    )
  }

  return (
    <section
      aria-labelledby="live-camera-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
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
          </div>
          <div className="flex flex-col gap-2.5 bg-navy-900 px-3.5 py-3 text-white sm:flex-row sm:items-center sm:justify-between sm:px-4">
            <button
              type="button"
              onClick={toggleFacingMode}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-white/25 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 sm:w-auto"
            >
              <SwitchCamera className="h-4 w-4" aria-hidden="true" />
              Switch Camera ({facingMode === 'environment' ? 'Rear' : 'Front'})
            </button>

            <button
              type="button"
              onClick={captureFromVideo}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-5 py-2 text-sm font-bold text-white shadow-xs transition-colors hover:bg-emerald-500 sm:w-auto sm:text-xs"
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Capture Live Photo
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
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-slate-700">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
              <span className="font-semibold text-navy-900">{file.name}</span>
              <span>{formatBytes(file.size)}</span>
              {captureMeta?.dimensions && <span>{captureMeta.dimensions}</span>}
              {captureMeta?.capturedAt && <span>at {captureMeta.capturedAt}</span>}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startCamera(facingMode)}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-100"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retake
              </button>
              <button
                type="button"
                onClick={() => onChange(null, null)}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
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
