/**
 * Client-side specular glare + multi-frame 3D depth/parallax analyzer for live captures.
 * Enforces strict physical invariants so real outdoor captures pass without false positives.
 */

export const LIVENESS_FRAME_WIDTH = 160
export const LIVENESS_FRAME_HEIGHT = 120

/**
 * Compute perceptual luminance (0-255) for an RGBA buffer.
 */
export function computeLuminanceArray(rgba, pixelCount) {
  const lum = new Float32Array(pixelCount)
  for (let i = 0; i < pixelCount; i += 1) {
    const offset = i * 4
    lum[i] = 0.2126 * rgba[offset] + 0.7152 * rgba[offset + 1] + 0.0722 * rgba[offset + 2]
  }
  return lum
}

function sampleQuantiles(values) {
  if (!values.length) return { median: 0, p75: 0 }
  const sorted = Array.from(values).sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  const q75 = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.75))
  const median =
    sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
  return { median, p75: sorted[q75] }
}

function computeHotspotClustering(hotspotMask, hotspotCount, width, height) {
  if (hotspotCount === 0) return 0
  let clustered = 0
  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width
    for (let x = 1; x < width - 1; x += 1) {
      const idx = row + x
      if (!hotspotMask[idx]) continue
      const neighbors =
        hotspotMask[idx - 1] +
        hotspotMask[idx + 1] +
        hotspotMask[idx - width] +
        hotspotMask[idx + width]
      if (neighbors >= 2) {
        clustered += 1
      }
    }
  }
  return clustered / hotspotCount
}

/**
 * Analyze delta between baseline and illuminated frames for localized glossy screen reflections.
 */
export function analyzeFlashSpecularDelta({
  baselinePixels,
  litPixels,
  width = LIVENESS_FRAME_WIDTH,
  height = LIVENESS_FRAME_HEIGHT,
  method = 'screen-flash',
}) {
  if (method === 'none' || !baselinePixels || !litPixels) {
    return {
      supported: false,
      method: method || 'none',
      glareDetected: false,
      suspicionLevel: 'unsupported',
      specularRatio: 0,
      clusterCohesion: 0,
      medianDelta: 0,
      peakDelta: 0,
      summary: 'Light challenge unsupported in this camera context; proceeding without block.',
    }
  }

  const pixelCount = Math.min(
    width * height,
    Math.floor(baselinePixels.length / 4),
    Math.floor(litPixels.length / 4)
  )
  if (pixelCount <= 0) {
    return {
      supported: false,
      method: 'none',
      glareDetected: false,
      suspicionLevel: 'unsupported',
      specularRatio: 0,
      clusterCohesion: 0,
      medianDelta: 0,
      peakDelta: 0,
      summary: 'Insufficient pixel buffer for light challenge.',
    }
  }

  const baseLum = computeLuminanceArray(baselinePixels, pixelCount)
  const litLum = computeLuminanceArray(litPixels, pixelCount)

  const strongMask = new Uint8Array(pixelCount)
  const mildMask = new Uint8Array(pixelCount)
  let strongCount = 0
  let mildCount = 0
  let strongDeltaSum = 0
  let mildDeltaSum = 0
  let maxPeakDelta = 0

  const sampledDeltas = []

  for (let i = 0; i < pixelCount; i += 1) {
    const off = i * 4
    const delta = litLum[i] - baseLum[i]
    if (i % 4 === 0) sampledDeltas.push(delta)
    if (delta > maxPeakDelta) maxPeakDelta = delta

    const r = litPixels[off]
    const g = litPixels[off + 1]
    const b = litPixels[off + 2]
    const chromaSpread = Math.max(r, g, b) - Math.min(r, g, b)

    if (litLum[i] >= 242 && chromaSpread <= 26 && delta >= 40) {
      strongMask[i] = 1
      strongCount += 1
      strongDeltaSum += delta
    }

    if (litLum[i] >= 232 && chromaSpread <= 28 && delta >= 32) {
      mildMask[i] = 1
      mildCount += 1
      mildDeltaSum += delta
    }
  }

  const { median: medianDelta, p75: p75Delta } = sampleQuantiles(sampledDeltas)

  const strongRatio = strongCount / pixelCount
  const mildRatio = mildCount / pixelCount
  const strongCohesion = computeHotspotClustering(strongMask, strongCount, width, height)
  const mildCohesion = computeHotspotClustering(mildMask, mildCount, width, height)

  const strongMeanDelta = strongCount > 0 ? strongDeltaSum / strongCount : 0
  const mildMeanDelta = mildCount > 0 ? mildDeltaSum / mildCount : 0

  const isGlobalExposureShift = p75Delta > 16 || medianDelta > 12

  const isHighGlare =
    !isGlobalExposureShift &&
    strongRatio >= 0.004 &&
    strongRatio <= 0.35 &&
    strongCohesion >= 0.58 &&
    strongMeanDelta - Math.max(0, medianDelta) >= 35

  const isSuspectGlare =
    !isHighGlare &&
    !isGlobalExposureShift &&
    mildRatio >= 0.004 &&
    mildRatio <= 0.35 &&
    mildCohesion >= 0.52 &&
    mildMeanDelta - Math.max(0, medianDelta) >= 28

  let suspicionLevel = 'clear'
  if (isHighGlare) suspicionLevel = 'high'
  else if (isSuspectGlare) suspicionLevel = 'suspect'

  const glareDetected = suspicionLevel === 'high' || suspicionLevel === 'suspect'
  const reportedRatio = suspicionLevel === 'suspect' ? mildRatio : strongRatio
  const reportedCohesion = suspicionLevel === 'suspect' ? mildCohesion : strongCohesion
  const reportedPeakDelta =
    suspicionLevel === 'high'
      ? strongMeanDelta
      : suspicionLevel === 'suspect'
        ? mildMeanDelta
        : maxPeakDelta

  let summary =
    method === 'torch'
      ? 'Hardware flash check passed with no glass reflection detected.'
      : 'Display flash check passed with no glass reflection detected.'

  if (suspicionLevel === 'high') {
    summary =
      'Strong localized specular glare detected during flash — consistent with capturing a glossy display screen.'
  } else if (suspicionLevel === 'suspect') {
    summary =
      'Localized specular reflection spotted during flash — report flagged for officer verification.'
  }

  return {
    supported: true,
    method,
    glareDetected,
    suspicionLevel,
    specularRatio: Number(reportedRatio.toFixed(4)),
    clusterCohesion: Number(reportedCohesion.toFixed(3)),
    medianDelta: Number(medianDelta.toFixed(1)),
    peakDelta: Number(reportedPeakDelta.toFixed(1)),
    summary,
  }
}

/**
 * Estimate 3D depth parallax across two live frames captured during the 5-second capture window.
 * Real 3D scenes exhibit differential foreground/background motion when moved slightly, whereas
 * flat planar screens show uniform rigid shift or zero parallax. Static scenes stay non-blocking.
 */
export function analyzeDepthParallax({
  frameAPixels,
  frameBPixels,
  width = LIVENESS_FRAME_WIDTH,
  height = LIVENESS_FRAME_HEIGHT,
}) {
  if (!frameAPixels || !frameBPixels) {
    return {
      depthCheckSupported: false,
      depthStatus: 'unsupported',
      motionMagnitude: 0,
      parallaxVariance: 0,
      summary: 'Depth parallax unavailable; server AI depth inspection will verify scene geometry.',
    }
  }

  const pixelCount = Math.min(
    width * height,
    Math.floor(frameAPixels.length / 4),
    Math.floor(frameBPixels.length / 4)
  )
  if (pixelCount <= 0) {
    return {
      depthCheckSupported: false,
      depthStatus: 'unsupported',
      motionMagnitude: 0,
      parallaxVariance: 0,
      summary: 'Insufficient buffer for depth parallax estimation.',
    }
  }

  const lumA = computeLuminanceArray(frameAPixels, pixelCount)
  const lumB = computeLuminanceArray(frameBPixels, pixelCount)

  // Evaluate 3x3 interior blocks (24x20 each) using small block-matching search radius +/-4 px
  const gridCols = 3
  const gridRows = 3
  const marginX = 16
  const marginY = 12
  const blockW = Math.floor((width - marginX * 2) / gridCols)
  const blockH = Math.floor((height - marginY * 2) / gridRows)
  const searchRadius = 4

  const blockShifts = []

  for (let gr = 0; gr < gridRows; gr += 1) {
    for (let gc = 0; gc < gridCols; gc += 1) {
      const startX = marginX + gc * blockW
      const startY = marginY + gr * blockH

      // Skip low-texture uniform blocks (e.g., blank sky/wall) where block matching is noisy
      let textureSum = 0
      for (let y = startY; y < startY + blockH; y += 2) {
        const row = y * width
        for (let x = startX; x < startX + blockW - 2; x += 2) {
          textureSum += Math.abs(lumA[row + x + 1] - lumA[row + x])
        }
      }
      const sampleCount = Math.ceil(blockH / 2) * Math.ceil((blockW - 2) / 2)
      const avgGrad = sampleCount > 0 ? textureSum / sampleCount : 0
      if (avgGrad < 3.5) continue

      let bestDx = 0
      let bestDy = 0
      let bestSad = Infinity

      for (let dy = -searchRadius; dy <= searchRadius; dy += 1) {
        for (let dx = -searchRadius; dx <= searchRadius; dx += 1) {
          let sad = 0
          for (let y = startY; y < startY + blockH; y += 2) {
            const rowA = y * width
            const rowB = (y + dy) * width
            for (let x = startX; x < startX + blockW; x += 2) {
              sad += Math.abs(lumA[rowA + x] - lumB[rowB + x + dx])
            }
          }
          if (sad < bestSad) {
            bestSad = sad
            bestDx = dx
            bestDy = dy
          }
        }
      }

      blockShifts.push({ dx: bestDx, dy: bestDy })
    }
  }

  if (blockShifts.length < 3) {
    return {
      depthCheckSupported: true,
      depthStatus: 'static',
      motionMagnitude: 0,
      parallaxVariance: 0,
      summary: 'Scene texture too uniform or camera steady; relying on Gemini AI 3D depth check.',
    }
  }

  const meanDx = blockShifts.reduce((s, b) => s + b.dx, 0) / blockShifts.length
  const meanDy = blockShifts.reduce((s, b) => s + b.dy, 0) / blockShifts.length
  const motionMagnitude = Math.hypot(meanDx, meanDy)

  const variance =
    blockShifts.reduce((s, b) => s + (b.dx - meanDx) ** 2 + (b.dy - meanDy) ** 2, 0) /
    blockShifts.length

  // Static camera (no deliberate tilt) stays neutral and defers cleanly to Gemini 3D depth
  if (motionMagnitude < 0.75 && variance < 0.4) {
    return {
      depthCheckSupported: true,
      depthStatus: 'static',
      motionMagnitude: Number(motionMagnitude.toFixed(2)),
      parallaxVariance: Number(variance.toFixed(2)),
      summary: 'Camera held steady during 5s flash window; Gemini AI will verify 3D depth geometry.',
    }
  }

  // Meaningful motion occurred: 3D scenes show multi-depth parallax divergence; planar screens move rigidly
  const depthStatus = variance >= 0.45 ? '3d-parallax' : 'planar-rigid'
  const summary =
    depthStatus === '3d-parallax'
      ? '3D depth parallax detected across live frames (foreground/background motion variance confirmed).'
      : 'Rigid uniform 2D motion detected under camera shift — Gemini AI will verify flat-screen cues.'

  return {
    depthCheckSupported: true,
    depthStatus,
    motionMagnitude: Number(motionMagnitude.toFixed(2)),
    parallaxVariance: Number(variance.toFixed(2)),
    summary,
  }
}

/**
 * Extract downscaled RGBA pixel data from a live HTMLVideoElement onto an offscreen canvas.
 */
export function sampleVideoFramePixels(video, width = LIVENESS_FRAME_WIDTH, height = LIVENESS_FRAME_HEIGHT) {
  if (!video || !video.videoWidth || !video.videoHeight) return null
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null
  ctx.drawImage(video, 0, 0, width, height)
  return ctx.getImageData(0, 0, width, height).data
}
