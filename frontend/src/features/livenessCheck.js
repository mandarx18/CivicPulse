/**
 * Client-side specular glare + multi-frame 3D depth/parallax analyzer for live captures.
 * Enforces strict physical invariants so real outdoor captures pass without false positives.
 */

export const LIVENESS_FRAME_WIDTH = 160
export const LIVENESS_FRAME_HEIGHT = 120

export const MOVEMENT_CHALLENGES = [
  {
    id: 'left',
    label: 'Move Camera LEFT',
    shortPrompt: 'Move Left',
    instruction: 'Move or pan camera smoothly LEFT slightly over 3 seconds.',
  },
  {
    id: 'right',
    label: 'Move Camera RIGHT',
    shortPrompt: 'Move Right',
    instruction: 'Move or pan camera smoothly RIGHT slightly over 3 seconds.',
  },
  {
    id: 'closer',
    label: 'Move Camera CLOSER',
    shortPrompt: 'Move Closer',
    instruction: 'Move camera smoothly CLOSER toward the scene over 3 seconds.',
  },
  {
    id: 'farther',
    label: 'Move Camera FARTHER',
    shortPrompt: 'Move Farther',
    instruction: 'Pull camera smoothly FARTHER back from the scene over 3 seconds.',
  },
]

export function pickRandomMovementChallenge(excludeId = null) {
  const pool = excludeId
    ? MOVEMENT_CHALLENGES.filter((item) => item.id !== excludeId)
    : MOVEMENT_CHALLENGES
  const source = pool.length ? pool : MOVEMENT_CHALLENGES
  const index = Math.floor(Math.random() * source.length)
  return source[index]
}

export function getMovementChallengeMeta(id) {
  return MOVEMENT_CHALLENGES.find((item) => item.id === id) || MOVEMENT_CHALLENGES[0]
}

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

function measureFramePairBlockShifts({
  lumA,
  lumB,
  width = LIVENESS_FRAME_WIDTH,
  height = LIVENESS_FRAME_HEIGHT,
  searchRadius = 4,
  minAvgGrad = 3.5,
}) {
  const gridCols = 3
  const gridRows = 3
  const marginX = 16
  const marginY = 12
  const blockW = Math.floor((width - marginX * 2) / gridCols)
  const blockH = Math.floor((height - marginY * 2) / gridRows)
  const blockShifts = []

  for (let gr = 0; gr < gridRows; gr += 1) {
    for (let gc = 0; gc < gridCols; gc += 1) {
      const startX = marginX + gc * blockW
      const startY = marginY + gr * blockH

      let textureSum = 0
      for (let y = startY; y < startY + blockH; y += 2) {
        const row = y * width
        for (let x = startX; x < startX + blockW - 2; x += 2) {
          textureSum += Math.abs(lumA[row + x + 1] - lumA[row + x])
        }
      }
      const sampleCount = Math.ceil(blockH / 2) * Math.ceil((blockW - 2) / 2)
      const avgGrad = sampleCount > 0 ? textureSum / sampleCount : 0
      if (avgGrad < minAvgGrad) continue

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

      blockShifts.push({
        dx: bestDx,
        dy: bestDy,
        cx: startX + blockW / 2,
        cy: startY + blockH / 2,
      })
    }
  }

  return blockShifts
}

function summarizeBlockFlow(blockShifts, width, height) {
  const meanDx = blockShifts.reduce((s, b) => s + b.dx, 0) / blockShifts.length
  const meanDy = blockShifts.reduce((s, b) => s + b.dy, 0) / blockShifts.length
  const motionMagnitude = Math.hypot(meanDx, meanDy)
  const variance =
    blockShifts.reduce((s, b) => s + (b.dx - meanDx) ** 2 + (b.dy - meanDy) ** 2, 0) /
    blockShifts.length

  const frameCx = width / 2
  const frameCy = height / 2
  const radialSamples = []
  for (const b of blockShifts) {
    const rx = b.cx - frameCx
    const ry = b.cy - frameCy
    const norm = Math.hypot(rx, ry)
    if (norm < 10) continue
    const ux = b.dx - meanDx
    const uy = b.dy - meanDy
    radialSamples.push((ux * rx + uy * ry) / norm)
  }

  const radialDivergence = radialSamples.length
    ? radialSamples.reduce((s, v) => s + v, 0) / radialSamples.length
    : 0
  const radialVariance = radialSamples.length
    ? radialSamples.reduce((s, v) => s + (v - radialDivergence) ** 2, 0) / radialSamples.length
    : 0

  return { meanDx, meanDy, motionMagnitude, variance, radialDivergence, radialVariance }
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
  const blockShifts = measureFramePairBlockShifts({ lumA, lumB, width, height, searchRadius: 4 })

  if (blockShifts.length < 3) {
    return {
      depthCheckSupported: true,
      depthStatus: 'static',
      motionMagnitude: 0,
      parallaxVariance: 0,
      summary: 'Scene texture too uniform or camera steady; relying on Gemini AI 3D depth check.',
    }
  }

  const { motionMagnitude, variance } = summarizeBlockFlow(blockShifts, width, height)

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
 * Analyze a 3-second multi-frame live video sequence against a randomly chosen movement instruction
 * ('left' | 'right' | 'closer' | 'farther') for movement compliance, depth parallax & scene continuity.
 */
export function analyzeMovementSequence({
  frames,
  instruction = 'left',
  width = LIVENESS_FRAME_WIDTH,
  height = LIVENESS_FRAME_HEIGHT,
}) {
  const challengeMeta = getMovementChallengeMeta(instruction)
  if (!Array.isArray(frames) || frames.length < 2) {
    return {
      supported: false,
      passed: false,
      instruction: challengeMeta.id,
      status: 'insufficient_frames',
      observedDirection: 'unknown',
      depthStatus: 'unsupported',
      motionScore: 0,
      netDx: 0,
      netDy: 0,
      netRadial: 0,
      parallaxVariance: 0,
      frameCount: Array.isArray(frames) ? frames.length : 0,
      summary: 'Not enough live video frames recorded for the 3-second movement check.',
    }
  }

  const lums = frames
    .map((px) => {
      if (!px) return null
      const pixelCount = Math.min(width * height, Math.floor(px.length / 4))
      return pixelCount > 0 ? computeLuminanceArray(px, pixelCount) : null
    })
    .filter(Boolean)

  if (lums.length < 2) {
    return {
      supported: false,
      passed: false,
      instruction: challengeMeta.id,
      status: 'insufficient_frames',
      observedDirection: 'unknown',
      depthStatus: 'unsupported',
      motionScore: 0,
      netDx: 0,
      netDy: 0,
      netRadial: 0,
      parallaxVariance: 0,
      frameCount: lums.length,
      summary: 'Camera video frames could not be sampled cleanly; try capturing again.',
    }
  }

  let netDx = 0
  let netDy = 0
  let netRadial = 0
  let pathMotion = 0
  let maxParallaxVariance = 0
  let maxRadialVariance = 0
  let validSteps = 0

  for (let i = 0; i < lums.length - 1; i += 1) {
    const shifts = measureFramePairBlockShifts({
      lumA: lums[i],
      lumB: lums[i + 1],
      width,
      height,
      searchRadius: 5,
      minAvgGrad: 2.5,
    })
    if (shifts.length < 3) continue
    const step = summarizeBlockFlow(shifts, width, height)
    validSteps += 1
    netDx += step.meanDx
    netDy += step.meanDy
    netRadial += step.radialDivergence
    pathMotion += step.motionMagnitude
    if (step.variance > maxParallaxVariance) maxParallaxVariance = step.variance
    if (step.radialVariance > maxRadialVariance) maxRadialVariance = step.radialVariance
  }

  if (validSteps === 0) {
    return {
      supported: true,
      passed: false,
      instruction: challengeMeta.id,
      status: 'static',
      observedDirection: 'static',
      depthStatus: 'static',
      motionScore: 0,
      netDx: 0,
      netDy: 0,
      netRadial: 0,
      parallaxVariance: 0,
      frameCount: lums.length,
      summary:
        'Scene lacked trackable detail or remained still during the 3-second challenge. Aim at the issue and move slightly as instructed.',
    }
  }

  const netTranslation = Math.hypot(netDx, netDy)
  const motionScore = Math.max(netTranslation, pathMotion * 0.65, Math.abs(netRadial) * 1.35)
  const effectiveVariance =
    challengeMeta.id === 'closer' || challengeMeta.id === 'farther'
      ? Math.max(maxParallaxVariance, maxRadialVariance)
      : maxParallaxVariance

  let observedDirection = 'static'
  if (Math.abs(netRadial) >= 1.1 && Math.abs(netRadial) * 1.3 >= Math.abs(netDx)) {
    observedDirection = netRadial > 0 ? 'closer' : 'farther'
  } else if (Math.abs(netDx) >= 1.4 && Math.abs(netDx) >= Math.abs(netDy) * 0.5) {
    observedDirection = netDx > 0 ? 'left' : 'right'
  } else if (motionScore >= 1.5) {
    observedDirection = 'unclear'
  }

  const motionDetected = motionScore >= 1.5
  let directionMatched = false
  if (motionDetected) {
    if (challengeMeta.id === 'left') {
      directionMatched = netDx >= 1.4 && Math.abs(netDx) >= Math.abs(netDy) * 0.5
    } else if (challengeMeta.id === 'right') {
      directionMatched = netDx <= -1.4 && Math.abs(netDx) >= Math.abs(netDy) * 0.5
    } else if (challengeMeta.id === 'closer') {
      directionMatched = netRadial >= 1.0
    } else if (challengeMeta.id === 'farther') {
      directionMatched = netRadial <= -1.0
    }
  }

  const depthStatus = !motionDetected
    ? 'static'
    : effectiveVariance >= 0.4
      ? '3d-parallax'
      : 'planar-rigid'

  const passed = motionDetected && directionMatched
  const status = !motionDetected
    ? 'static'
    : !directionMatched
      ? 'wrong_direction'
      : depthStatus === '3d-parallax'
        ? 'verified'
        : 'verified_pending_ai'

  let summary = `Completed 3s "${challengeMeta.label}" movement with 3D parallax variance confirmed.`
  if (!motionDetected) {
    summary = `Camera remained static during the 3-second window. Please ${challengeMeta.shortPrompt.toLowerCase()} smoothly while recording.`
  } else if (!directionMatched) {
    summary = `Detected ${observedDirection === 'unclear' ? 'erratic' : observedDirection.toUpperCase()} camera motion instead of requested "${challengeMeta.label}". Follow the 3-second arrow prompt and try again.`
  } else if (depthStatus === 'planar-rigid') {
    summary = `Completed 3s "${challengeMeta.label}" movement; forwarding sequence frames to AI to confirm 3D scene geometry.`
  }

  return {
    supported: true,
    passed,
    instruction: challengeMeta.id,
    instructionLabel: challengeMeta.label,
    status,
    observedDirection,
    depthStatus,
    motionScore: Number(motionScore.toFixed(2)),
    netDx: Number(netDx.toFixed(2)),
    netDy: Number(netDy.toFixed(2)),
    netRadial: Number(netRadial.toFixed(2)),
    parallaxVariance: Number(effectiveVariance.toFixed(2)),
    frameCount: lums.length,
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

/**
 * Capture a downscaled JPEG frame blob from an HTMLVideoElement for AI sequence verification.
 */
export function sampleVideoFrameBlob(video, width = 320, height = 240, quality = 0.78) {
  if (!video || !video.videoWidth || !video.videoHeight) return Promise.resolve(null)
  const aspect = video.videoWidth / video.videoHeight
  const targetW = width
  const targetH = Math.max(120, Math.round(width / (aspect || width / height)))
  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (!ctx) return Promise.resolve(null)
  ctx.drawImage(video, 0, 0, targetW, targetH)
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', quality)
  })
}

/**
 * Append 3-second movement telemetry and compressed sequence keyframes to a FormData upload payload.
 */
export function appendMotionEvidenceToFormData(formData, motionChallenge) {
  if (!formData || !motionChallenge) return
  const payload = {
    passed: Boolean(motionChallenge.passed),
    instruction: motionChallenge.instruction || undefined,
    observedDirection: motionChallenge.observedDirection || undefined,
    depthStatus: motionChallenge.depthStatus || undefined,
    motionScore:
      typeof motionChallenge.motionScore === 'number' ? motionChallenge.motionScore : undefined,
    parallaxVariance:
      typeof motionChallenge.parallaxVariance === 'number'
        ? motionChallenge.parallaxVariance
        : undefined,
    summary: typeof motionChallenge.summary === 'string' ? motionChallenge.summary : undefined,
  }
  formData.append('motionChallenge', JSON.stringify(payload))

  const frames = Array.isArray(motionChallenge.sequenceFrames)
    ? motionChallenge.sequenceFrames.slice(0, 6)
    : []
  frames.forEach((blob, idx) => {
    if (!blob) return
    formData.append('sequenceFrames', blob, `sequence-frame-${idx + 1}.jpg`)
  })
}

function quantileFromSorted(sorted, q) {
  if (!sorted.length) return 0
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * q)))
  return sorted[idx]
}

/**
 * Single-frame forensic inspection tuned on genuine outdoor captures vs re-photographed screen displays.
 * Detects glass ceiling-light reflection bars, cropped dark monitor bezels, and soft backlit lifted blacks.
 */
export function analyzePhotoScreenForensics({ pixels, width = 320, height = 240 }) {
  if (!pixels || width < 32 || height < 32) {
    return {
      supported: false,
      isFakeScreenPhoto: false,
      suspicionLevel: 'unsupported',
      score: 0,
      reasons: [],
      summary: 'Single-frame source forensics unavailable; relying on AI inspection.',
    }
  }

  const pixelCount = Math.min(width * height, Math.floor(pixels.length / 4))
  if (pixelCount < width * height) {
    return {
      supported: false,
      isFakeScreenPhoto: false,
      suspicionLevel: 'unsupported',
      score: 0,
      reasons: [],
      summary: 'Insufficient pixel data for source forensics.',
    }
  }

  const lum = computeLuminanceArray(pixels, pixelCount)
  const chroma = new Float32Array(pixelCount)
  for (let i = 0; i < pixelCount; i += 1) {
    const off = i * 4
    const r = pixels[off]
    const g = pixels[off + 1]
    const b = pixels[off + 2]
    chroma[i] = Math.max(r, g, b) - Math.min(r, g, b)
  }

  // 1) High-frequency Laplacian micro-texture sharpness + luminance quantile floor
  const lapSample = []
  let lapSum = 0
  let lapCount = 0
  const lumSample = []

  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width
    for (let x = 1; x < width - 1; x += 1) {
      const idx = row + x
      const lap = Math.abs(
        lum[idx] * 4 - lum[idx - 1] - lum[idx + 1] - lum[idx - width] - lum[idx + width]
      )
      lapSum += lap
      lapCount += 1
      if ((x + y) % 2 === 0) lapSample.push(lap)
      if (idx % 4 === 0) lumSample.push(lum[idx])
    }
  }

  const hfMean = lapCount > 0 ? lapSum / lapCount : 0
  lapSample.sort((a, b) => a - b)
  lumSample.sort((a, b) => a - b)
  const hfP95 = quantileFromSorted(lapSample, 0.95)
  const p5 = quantileFromSorted(lumSample, 0.05)

  // 2) Collinear cropped display bezel border step on Left / Right / Top / Bottom edges
  const stripDepth = 4
  const innerStart = 14
  const innerEnd = 22

  let leftBezelHits = 0
  let rightBezelHits = 0
  for (let y = 0; y < height; y += 1) {
    const row = y * width
    let outL = 0
    let inL = 0
    let outR = 0
    let inR = 0
    for (let d = 0; d < stripDepth; d += 1) {
      outL += lum[row + d]
      outR += lum[row + (width - 1 - d)]
    }
    for (let d = innerStart; d < innerEnd; d += 1) {
      inL += lum[row + d]
      inR += lum[row + (width - 1 - d)]
    }
    outL /= stripDepth
    outR /= stripDepth
    inL /= innerEnd - innerStart
    inR /= innerEnd - innerStart
    if (outL < 38 && inL - outL >= 32) leftBezelHits += 1
    if (outR < 38 && inR - outR >= 32) rightBezelHits += 1
  }

  let topBezelHits = 0
  let botBezelHits = 0
  for (let x = 0; x < width; x += 1) {
    let outT = 0
    let inT = 0
    let outB = 0
    let inB = 0
    for (let d = 0; d < stripDepth; d += 1) {
      outT += lum[d * width + x]
      outB += lum[(height - 1 - d) * width + x]
    }
    for (let d = innerStart; d < innerEnd; d += 1) {
      inT += lum[d * width + x]
      inB += lum[(height - 1 - d) * width + x]
    }
    outT /= stripDepth
    outB /= stripDepth
    inT /= innerEnd - innerStart
    inB /= innerEnd - innerStart
    if (outT < 38 && inT - outT >= 32) topBezelHits += 1
    if (outB < 38 && inB - outB >= 32) botBezelHits += 1
  }

  const maxBezelRatio = Math.max(
    leftBezelHits / height,
    rightBezelHits / height,
    topBezelHits / width,
    botBezelHits / width
  )

  // 3) Linear horizontal specular glass reflections (overhead lights/tubes) on smooth background
  let glassLightBarRows = 0
  for (let y = 6; y < height - 6; y += 1) {
    const row = y * width
    const rowAbove = (y - 5) * width
    const rowBelow = (y + 5) * width
    let hitsInRow = 0
    for (let x = 0; x < width; x += 1) {
      const cLum = lum[row + x]
      if (cLum < 205 || chroma[row + x] > 28) continue
      const aLum = lum[rowAbove + x]
      const bLum = lum[rowBelow + x]
      if (
        Math.abs(aLum - bLum) < 28 &&
        aLum < 168 &&
        bLum < 168 &&
        cLum - aLum >= 58 &&
        cLum - bLum >= 58
      ) {
        hitsInRow += 1
      }
    }
    if (hitsInRow >= 10) {
      glassLightBarRows += 1
    }
  }

  const softBacklit = hfMean < 14.5 && hfP95 < 62.0
  const liftedBlacks = p5 >= 10.0

  // 4) Broad neutral backlit reflection haze / blown-out white screen glow
  let glarePixels = 0
  for (let i = 0; i < pixelCount; i += 1) {
    if (lum[i] >= 225 && chroma[i] <= 24) glarePixels += 1
  }
  const glareHazeRatio = pixelCount > 0 ? glarePixels / pixelCount : 0

  let score = 0
  const reasons = []
  if (maxBezelRatio >= 0.25) {
    score += 36
    reasons.push(`cropped display bezel border (${Math.round(maxBezelRatio * 100)}% edge step)`)
  }
  if (glassLightBarRows >= 2) {
    score += 36
    reasons.push(`glass reflection light bars (${glassLightBarRows} scan rows)`)
  }
  if (softBacklit && glareHazeRatio >= 0.14) {
    score += 38
    reasons.push(`backlit display glare wash (${Math.round(glareHazeRatio * 100)}% blown-out veil)`)
  }
  if (softBacklit && liftedBlacks) {
    score += 48
    reasons.push(`soft backlit screen focus + lifted glare shadows (hf=${hfMean.toFixed(1)}, p5=${p5.toFixed(1)})`)
  } else if (softBacklit) {
    score += 18
    reasons.push(`soft optical texture (hf=${hfMean.toFixed(1)})`)
  }

  score = Math.min(100, score)
  const suspicionLevel = score >= 70 ? 'high' : score >= 45 ? 'suspect' : 'clear'
  const isFakeScreenPhoto = suspicionLevel === 'high'

  const summary =
    suspicionLevel === 'high'
      ? `Fake screen/source photo cues detected: ${reasons.join('; ')}.`
      : suspicionLevel === 'suspect'
        ? `Mild display/reflection cues spotted (${reasons.join('; ')}); forwarding to AI check.`
        : 'Crisp natural outdoor focus and shadow contrast — consistent with a real direct camera capture.'

  return {
    supported: true,
    isFakeScreenPhoto,
    suspicionLevel,
    score,
    hfMean: Number(hfMean.toFixed(2)),
    shadowFloorP5: Number(p5.toFixed(1)),
    glassLightBarRows,
    maxBezelRatio: Number(maxBezelRatio.toFixed(3)),
    reasons,
    summary,
  }
}

/**
 * Decode a browser File/Blob image onto an offscreen canvas (320x240) and run single-frame forensics.
 */
export async function analyzeImageFileScreenForensics(file, width = 320, height = 240) {
  if (!file || typeof document === 'undefined' || typeof createImageBitmap === 'undefined') {
    return analyzePhotoScreenForensics({ pixels: null })
  }
  try {
    const bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) {
      bitmap.close?.()
      return analyzePhotoScreenForensics({ pixels: null })
    }
    ctx.drawImage(bitmap, 0, 0, width, height)
    bitmap.close?.()
    const { data } = ctx.getImageData(0, 0, width, height)
    return analyzePhotoScreenForensics({ pixels: data, width, height })
  } catch {
    return analyzePhotoScreenForensics({ pixels: null })
  }
}
