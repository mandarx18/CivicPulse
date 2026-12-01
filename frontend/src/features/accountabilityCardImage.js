function loadImage(src) {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null)
      return
    }
    const img = new Image()
    img.crossOrigin = 'anonymous'
    const timer = setTimeout(() => resolve(null), 5000)
    img.onload = () => {
      clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      clearTimeout(timer)
      resolve(null)
    }
    img.src = src
  })
}

function roundRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function wrapLines(ctx, text, maxWidth, maxLines = 6) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean)
  const lines = []
  let current = ''

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate
    } else {
      if (current) lines.push(current)
      current = word
      if (lines.length >= maxLines) break
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current)
  }
  if (lines.length === maxLines && words.length > 0) {
    const last = lines[maxLines - 1]
    if (ctx.measureText(`${last}…`).width <= maxWidth) {
      lines[maxLines - 1] = `${last}`
    }
  }
  return lines
}

function getInitials(name) {
  const parts = String(name || 'WO').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'WO'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

/**
 * Generates a high-DPI PNG Blob containing the uploaded issue photo,
 * Ward Name/Number, Ward In-charge details, and predefined accountability message.
 */
export async function generateAccountabilityPngBlob({
  trackingCode,
  categoryLabel,
  status,
  daysPending,
  wardName,
  inchargeName,
  inchargeDesignation,
  accountabilityMessage,
  socialCaption,
  issuePhotoUrl,
  inchargePhotoUrl = null,
  shareUrl,
}) {
  const width = 1200
  const height = 720
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')

  const [issueImg, officialImg] = await Promise.all([
    loadImage(issuePhotoUrl),
    loadImage(inchargePhotoUrl),
  ])

  // Background
  ctx.fillStyle = '#F1F5F9'
  ctx.fillRect(0, 0, width, height)

  // Outer Card
  roundRectPath(ctx, 24, 24, width - 48, height - 48, 22)
  ctx.fillStyle = '#FFFFFF'
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#0F172A'
  ctx.stroke()

  // Header Banner
  ctx.save()
  roundRectPath(ctx, 24, 24, width - 48, 94, 22)
  ctx.clip()
  ctx.fillStyle = '#0F172A'
  ctx.fillRect(24, 24, width - 48, 94)
  ctx.fillRect(24, 90, width - 48, 28)
  ctx.restore()

  // Logo Mark
  roundRectPath(ctx, 52, 46, 48, 48, 12)
  ctx.fillStyle = '#FFD60A'
  ctx.fill()
  ctx.strokeStyle = '#0F172A'
  ctx.lineWidth = 2
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(60, 70)
  ctx.lineTo(68, 70)
  ctx.lineTo(73, 56)
  ctx.lineTo(80, 82)
  ctx.lineTo(85, 70)
  ctx.lineTo(93, 70)
  ctx.strokeStyle = '#0F172A'
  ctx.lineWidth = 3
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()

  ctx.fillStyle = '#FFFFFF'
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif'
  ctx.fillText('CivicPulse AI', 114, 68)
  ctx.fillStyle = '#94A3B8'
  ctx.font = '600 13px ui-monospace, monospace'
  ctx.fillText('PUBLIC ACCOUNTABILITY NOTICE', 114, 91)

  // Overdue Badge
  const badgeText = `OVERDUE · ${daysPending} DAYS PENDING`
  ctx.font = 'bold 15px ui-monospace, monospace'
  const badgeW = ctx.measureText(badgeText).width + 32
  roundRectPath(ctx, width - 52 - badgeW, 50, badgeW, 40, 20)
  ctx.fillStyle = '#DC2626'
  ctx.fill()
  ctx.fillStyle = '#FFFFFF'
  ctx.fillText(badgeText, width - 52 - badgeW + 16, 76)

  // Left Column: Uploaded Issue Photo
  const photoX = 52
  const photoY = 144
  const photoW = 470
  const photoH = 440

  roundRectPath(ctx, photoX, photoY, photoW, photoH, 16)
  ctx.fillStyle = '#0F172A'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#CBD5E1'
  ctx.stroke()

  if (issueImg) {
    ctx.save()
    roundRectPath(ctx, photoX, photoY, photoW, photoH - 48, 16)
    ctx.clip()
    const scale = Math.min(photoW / issueImg.width, (photoH - 48) / issueImg.height)
    const drawW = issueImg.width * scale
    const drawH = issueImg.height * scale
    const dx = photoX + (photoW - drawW) / 2
    const dy = photoY + (photoH - 48 - drawH) / 2
    ctx.drawImage(issueImg, dx, dy, drawW, drawH)
    ctx.restore()
  } else {
    ctx.fillStyle = '#94A3B8'
    ctx.font = '600 18px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('Issue Evidence Photo', photoX + photoW / 2, photoY + (photoH - 48) / 2)
    ctx.textAlign = 'left'
  }

  // Photo caption footer bar
  ctx.fillStyle = '#1E293B'
  ctx.fillRect(photoX + 2, photoY + photoH - 48, photoW - 4, 46)
  ctx.fillStyle = '#FFD60A'
  ctx.font = 'bold 13px ui-monospace, monospace'
  ctx.fillText(String(trackingCode || 'ISSUE').slice(0, 24), photoX + 16, photoY + photoH - 27)
  ctx.fillStyle = '#E2E8F0'
  ctx.font = '600 13px system-ui, sans-serif'
  ctx.fillText(`${categoryLabel || 'Civic Issue'} · ${status || 'Pending'}`, photoX + 16, photoY + photoH - 10)

  // Right Column: Ward In-charge Card + Accountability Message + Caption
  const rightX = 550
  const rightW = width - rightX - 52

  // Ward & In-charge Card
  roundRectPath(ctx, rightX, 144, rightW, 134, 16)
  ctx.fillStyle = '#F8FAFC'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#CBD5E1'
  ctx.stroke()

  // Ward In-charge Avatar / Photo
  const avatarX = rightX + 58
  const avatarY = 211
  const avatarR = 38
  ctx.save()
  ctx.beginPath()
  ctx.arc(avatarX, avatarY, avatarR, 0, Math.PI * 2)
  ctx.closePath()
  if (officialImg) {
    ctx.clip()
    ctx.drawImage(officialImg, avatarX - avatarR, avatarY - avatarR, avatarR * 2, avatarR * 2)
  } else {
    ctx.fillStyle = '#0F172A'
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = '#FFD60A'
    ctx.stroke()
    ctx.fillStyle = '#FFD60A'
    ctx.font = 'bold 24px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(getInitials(inchargeName), avatarX, avatarY)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
  }
  ctx.restore()

  ctx.fillStyle = '#64748B'
  ctx.font = 'bold 12px ui-monospace, monospace'
  ctx.fillText('ASSIGNED WARD & IN-CHARGE', rightX + 114, 174)

  ctx.fillStyle = '#0F172A'
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif'
  const wardLines = wrapLines(ctx, wardName || 'Assigned Ward', rightW - 134, 1)
  ctx.fillText(wardLines[0] || 'Assigned Ward', rightX + 114, 203)

  ctx.fillStyle = '#0369A1'
  ctx.font = 'bold 18px system-ui, -apple-system, sans-serif'
  const officialLabel = inchargeName
    ? `${inchargeName} (${inchargeDesignation || 'Ward Officer'})`
    : `Designated ${inchargeDesignation || 'Ward Officer'}`
  const officialLines = wrapLines(ctx, officialLabel, rightW - 134, 2)
  ctx.fillText(officialLines[0] || '', rightX + 114, 232)
  if (officialLines[1]) {
    ctx.fillText(officialLines[1], rightX + 114, 255)
  }

  // Predefined Accountability Message Box
  roundRectPath(ctx, rightX, 296, rightW, 168, 16)
  ctx.fillStyle = '#FFFBEB'
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = '#F59E0B'
  ctx.stroke()

  ctx.fillStyle = '#92400E'
  ctx.font = 'bold 12px ui-monospace, monospace'
  ctx.fillText('ACCOUNTABILITY NOTICE', rightX + 20, 324)

  ctx.fillStyle = '#0F172A'
  ctx.font = '600 18px system-ui, -apple-system, sans-serif'
  const msgLines = wrapLines(ctx, accountabilityMessage, rightW - 40, 5)
  msgLines.forEach((line, idx) => {
    ctx.fillText(line, rightX + 20, 354 + idx * 25)
  })

  // Prefilled Social Caption Box
  roundRectPath(ctx, rightX, 480, rightW, 104, 16)
  ctx.fillStyle = '#F8FAFC'
  ctx.fill()
  ctx.lineWidth = 1.5
  ctx.strokeStyle = '#CBD5E1'
  ctx.stroke()

  ctx.fillStyle = '#475569'
  ctx.font = 'bold 11px ui-monospace, monospace'
  ctx.fillText('PUBLIC ACTION CALL', rightX + 20, 504)

  ctx.fillStyle = '#1E293B'
  ctx.font = '500 15px system-ui, -apple-system, sans-serif'
  const capLines = wrapLines(ctx, socialCaption, rightW - 40, 3)
  capLines.forEach((line, idx) => {
    ctx.fillText(line, rightX + 20, 528 + idx * 21)
  })

  // Bottom Footer Bar
  ctx.fillStyle = '#64748B'
  ctx.font = '500 13px ui-monospace, monospace'
  ctx.fillText(`Verify & Track: ${String(shareUrl || '').slice(0, 80)}`, 52, 650)
  ctx.fillStyle = '#0F172A'
  ctx.font = 'bold 13px ui-monospace, monospace'
  ctx.textAlign = 'right'
  ctx.fillText('#FixOurWard · CivicPulse AI', width - 52, 650)
  ctx.textAlign = 'left'

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) reject(new Error('Could not generate PNG image.'))
      else resolve(blob)
    }, 'image/png')
  })
}

export function triggerBlobDownload(blob, filename) {
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500)
}
