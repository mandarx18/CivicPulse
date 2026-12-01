import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  Briefcase,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Link2,
  MessageCircle,
  Share2,
} from 'lucide-react'
import {
  buildSocialShareUrls,
  resolveIssueAccountability,
  trackIssueShare,
} from '../features/accountability'
import {
  generateAccountabilityPngBlob,
  triggerBlobDownload,
} from '../features/accountabilityCardImage'
import { ISSUE_CATEGORIES } from '../features/priority'
import { ResilientImage } from './ResilientImage'

function getCategoryLabel(categoryId) {
  return ISSUE_CATEGORIES.find((c) => c.id === categoryId)?.label || 'Civic Issue'
}

/**
 * Displays the overdue accountability notice and social share actions below Ward Info.
 */
export function AccountabilityShareSection({
  incident,
  getToken,
  isClerkMode = false,
  onShareRecorded,
}) {
  const resolved = useMemo(() => resolveIssueAccountability(incident), [incident])
  const languages = resolved.accountability?.languages || {}
  const languageKeys = Object.keys(languages)
  const defaultLang = resolved.accountability?.defaultLanguage || languageKeys[0] || 'en'

  const [selectedLang, setSelectedLang] = useState(defaultLang)
  const [shareCountOverride, setShareCountOverride] = useState(null)
  const [copiedLink, setCopiedLink] = useState(false)
  const [copiedCaption, setCopiedCaption] = useState(false)
  const [savingPhoto, setSavingPhoto] = useState(false)
  const [showInstagramFallback, setShowInstagramFallback] = useState(false)
  const [shareNotice, setShareNotice] = useState('')

  if (!resolved.isOverdue || !resolved.accountability) {
    return null
  }

  const activeLang = languages[selectedLang] ? selectedLang : defaultLang
  const activeCopy = languages[activeLang] || Object.values(languages)[0]
  if (!activeCopy) return null

  const issueId = incident.incident_id || incident.id
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const shareUrl = `${origin}/share/issue/${issueId}`
  const shareImageUrl = String(issueId).startsWith('demo-')
    ? incident.image_preview_url || ''
    : `${origin}/share/issue/${issueId}/image`
  const shareUrls = buildSocialShareUrls({
    shareUrl,
    caption: activeCopy.socialCaption,
  })
  const shareCount = shareCountOverride ?? resolved.shareCount
  const inchargePhotoUrl =
    incident.ward_incharge_photo_url ||
    (String(resolved.accountability.inchargeName || '').trim().toLowerCase() === 'meera nair'
      ? '/share/ward/default-photo'
      : null)

  const recordShare = async (platform) => {
    try {
      const nextCount = await trackIssueShare({
        issueId,
        localId: incident.id,
        platform,
        getToken,
        isClerkMode,
      })
      setShareCountOverride(nextCount)
      onShareRecorded?.(nextCount)
    } catch {
      // Keep sharing smooth even if tracking rate-limit is hit
    }
  }

  const createCardPngBlob = async () => {
    return generateAccountabilityPngBlob({
      trackingCode: incident.tracking_code || `CP-${String(issueId).slice(0, 8).toUpperCase()}`,
      categoryLabel: getCategoryLabel(incident.category),
      status: incident.status || 'Overdue',
      daysPending: resolved.daysPending,
      wardName: resolved.accountability.wardName,
      inchargeName: resolved.accountability.inchargeName,
      inchargeDesignation: resolved.accountability.inchargeDesignation,
      accountabilityMessage: activeCopy.message,
      socialCaption: activeCopy.socialCaption,
      issuePhotoUrl: shareImageUrl || incident.image_preview_url,
      inchargePhotoUrl,
      shareUrl,
    })
  }

  const downloadAccountabilityCard = async () => {
    if (savingPhoto) return null
    setSavingPhoto(true)
    try {
      const blob = await createCardPngBlob()
      const fileSlug = String(incident.tracking_code || issueId)
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
      triggerBlobDownload(blob, `civicpulse-accountability-${fileSlug}.png`)
      setShareNotice('Accountability PNG downloaded to your device.')
      return blob
    } catch {
      setShareNotice('Could not generate accountability PNG right now.')
      return null
    } finally {
      setSavingPhoto(false)
    }
  }

  const openSharePopup = (platform, url) => {
    window.open(url, '_blank', 'noopener,noreferrer')
    void downloadAccountabilityCard()
    void recordShare(platform)
  }

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopiedLink(true)
      setShareNotice('')
      setTimeout(() => setCopiedLink(false), 2000)
      void recordShare('copy_link')
    } catch {
      setShareNotice('Unable to access clipboard. Copy the share link manually below.')
    }
  }

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(`${activeCopy.socialCaption}\n${shareUrl}`)
      setCopiedCaption(true)
      setTimeout(() => setCopiedCaption(false), 2000)
    } catch {
      setShareNotice('Unable to access clipboard. Select and copy the caption text.')
    }
  }

  const handleDownloadImage = async () => {
    await downloadAccountabilityCard()
  }

  const handleInstagramShare = async () => {
    setShareNotice('')
    const blob = await downloadAccountabilityCard()
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        let sharePayload = {
          title: `Overdue Civic Issue (${resolved.daysPending} days)`,
          text: activeCopy.socialCaption,
          url: shareUrl,
        }
        if (blob && typeof navigator.canShare === 'function') {
          const file = new File([blob], `civicpulse-accountability-${issueId}.png`, {
            type: 'image/png',
          })
          if (navigator.canShare({ files: [file] })) {
            sharePayload = {
              title: sharePayload.title,
              text: `${activeCopy.socialCaption} ${shareUrl}`,
              files: [file],
            }
          }
        }
        await navigator.share(sharePayload)
        void recordShare('instagram')
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
      }
    }
    void recordShare('instagram')
    setShowInstagramFallback(true)
  }

  return (
    <section
      aria-labelledby="accountability-heading"
      className="mt-5 rounded-xl border border-amber-300 bg-amber-50/75 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3
            id="accountability-heading"
            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-950"
          >
            <AlertTriangle className="h-4 w-4 text-amber-700" aria-hidden="true" />
            Accountability &amp; Public Share
          </h3>
          <span className="rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-red-800">
            Overdue · {resolved.daysPending}d pending
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-amber-300 bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-900">
            {shareCount} share{shareCount === 1 ? '' : 's'}
          </span>

          {languageKeys.length > 1 && (
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-2 py-1 text-[11px] font-semibold text-navy-900">
              <Globe className="h-3.5 w-3.5 text-civic-blue" aria-hidden="true" />
              <span className="sr-only">Accountability message language</span>
              <select
                aria-label="Accountability message language"
                value={activeLang}
                onChange={(e) => setSelectedLang(e.target.value)}
                className="bg-transparent text-[11px] font-bold text-navy-900 focus:outline-none"
              >
                {languageKeys.map((code) => (
                  <option key={code} value={code}>
                    {languages[code].label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3 rounded-lg border border-amber-200 bg-white p-3 sm:flex-row sm:items-center">
        {inchargePhotoUrl && (
          <img
            src={inchargePhotoUrl}
            alt={resolved.accountability.inchargeName || 'Ward In-charge'}
            className="h-14 w-14 shrink-0 rounded-full border-2 border-navy-900 object-cover"
          />
        )}
        <div className="min-w-0 flex-1">
          {resolved.accountability.inchargeName && (
            <p className="text-[11px] font-bold uppercase tracking-wider text-civic-blue">
              {resolved.accountability.inchargeName} ·{' '}
              {resolved.accountability.inchargeDesignation} ({resolved.accountability.wardName})
            </p>
          )}
          <p className="mt-0.5 text-xs leading-relaxed font-medium text-navy-900">
            {activeCopy.message}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-col gap-3 rounded-lg border border-amber-200/80 bg-white/80 p-3 sm:flex-row sm:items-center">
        {(incident.image_preview_url || incident.image_fallback_url || shareImageUrl) && (
          <ResilientImage
            src={incident.image_preview_url || shareImageUrl}
            fallbackSrc={incident.image_fallback_url || shareImageUrl}
            alt={`Issue evidence for ${incident.tracking_code || issueId}`}
            className="h-20 w-full shrink-0 rounded-lg border border-slate-200 bg-slate-900 object-cover sm:w-28"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Prefilled Share Message (includes uploaded photo preview)
          </p>
          <p className="mt-1 text-xs leading-relaxed text-slate-700">{activeCopy.socialCaption}</p>
        </div>
      </div>

      {shareNotice && (
        <p role="status" className="mt-2.5 text-xs font-semibold text-amber-950">
          {shareNotice}
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={handleDownloadImage}
          disabled={savingPhoto}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-amber-400 bg-amber-100 px-3 py-2 text-xs font-bold text-amber-950 transition-colors hover:bg-amber-200 disabled:opacity-60"
        >
          <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">{savingPhoto ? 'Saving PNG...' : 'Save Photo (PNG)'}</span>
        </button>

        <button
          type="button"
          onClick={() => openSharePopup('x', shareUrls.x)}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-navy-800"
        >
          <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>X (Twitter)</span>
        </button>

        <button
          type="button"
          onClick={() => openSharePopup('facebook', shareUrls.facebook)}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-600 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700"
        >
          <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Facebook</span>
        </button>

        <button
          type="button"
          onClick={() => openSharePopup('whatsapp', shareUrls.whatsapp)}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-600"
        >
          <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>WhatsApp</span>
        </button>

        <button
          type="button"
          onClick={handleInstagramShare}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-pink-300 bg-white px-3 py-2 text-xs font-bold text-pink-800 transition-colors hover:bg-pink-50"
        >
          <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Instagram</span>
        </button>

        <button
          type="button"
          onClick={() => openSharePopup('linkedin', shareUrls.linkedin)}
          className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-2 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-50"
        >
          <Briefcase className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>LinkedIn</span>
        </button>

        <button
          type="button"
          onClick={handleCopyLink}
          className="col-span-2 inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-navy-900 transition-colors hover:bg-slate-100 sm:col-span-1"
        >
          {copiedLink ? (
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
          ) : (
            <Link2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{copiedLink ? 'Link Copied' : 'Copy Link'}</span>
        </button>
      </div>

      {showInstagramFallback && (
        <div className="mt-3 rounded-lg border border-pink-200 bg-white p-3.5 text-xs text-slate-700">
          <p className="font-bold text-navy-900">Share on Instagram (Desktop Fallback)</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            <li>The accountability PNG card has been downloaded to your device (or click Save Photo again).</li>
            <li>Copy the prefilled caption and share link below.</li>
            <li>Upload the PNG image in Instagram and paste the caption.</li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={savingPhoto}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60 sm:min-h-[38px]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {savingPhoto ? 'Saving PNG...' : 'Save Photo (PNG)'}
            </button>
            <button
              type="button"
              onClick={handleCopyCaption}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-navy-900 hover:bg-slate-100 sm:min-h-[38px]"
            >
              {copiedCaption ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {copiedCaption ? 'Caption Copied' : 'Copy Caption'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
