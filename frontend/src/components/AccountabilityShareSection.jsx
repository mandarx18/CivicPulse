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

  const openSharePopup = (platform, url) => {
    window.open(url, '_blank', 'noopener,noreferrer')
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
    const sourceUrl = shareImageUrl || incident.image_preview_url
    if (!sourceUrl) {
      setShareNotice('No uploaded issue photo is available to download.')
      return
    }
    try {
      const response = await fetch(sourceUrl)
      if (!response.ok) throw new Error('Image unavailable')
      const blob = await response.blob()
      const objectUrl = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = objectUrl
      anchor.download = `civicpulse-issue-${issueId}.jpg`
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      URL.revokeObjectURL(objectUrl)
      void recordShare('instagram')
    } catch {
      setShareNotice('Could not download the issue photo right now.')
    }
  }

  const handleInstagramShare = async () => {
    setShareNotice('')
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        let sharePayload = {
          title: `Overdue Civic Issue (${resolved.daysPending} days)`,
          text: activeCopy.socialCaption,
          url: shareUrl,
        }
        const sourceUrl = shareImageUrl || incident.image_preview_url
        if (sourceUrl && typeof navigator.canShare === 'function') {
          try {
            const response = await fetch(sourceUrl)
            if (response.ok) {
              const blob = await response.blob()
              const file = new File([blob], `civicpulse-issue-${issueId}.jpg`, {
                type: blob.type || 'image/jpeg',
              })
              if (navigator.canShare({ files: [file] })) {
                sharePayload = {
                  title: sharePayload.title,
                  text: `${activeCopy.socialCaption} ${shareUrl}`,
                  files: [file],
                }
              }
            }
          } catch {
            // Fall back to URL/text native share
          }
        }
        await navigator.share(sharePayload)
        void recordShare('instagram')
        return
      } catch (err) {
        if (err?.name === 'AbortError') return
      }
    }
    setShowInstagramFallback((prev) => !prev)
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

      <p className="mt-3 rounded-lg border border-amber-200 bg-white p-3 text-xs leading-relaxed font-medium text-navy-900">
        {activeCopy.message}
      </p>

      <div className="mt-3 rounded-lg border border-amber-200/80 bg-white/80 p-3">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
          Prefilled Share Message
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-700">{activeCopy.socialCaption}</p>
      </div>

      {shareNotice && (
        <p role="status" className="mt-2.5 text-xs font-semibold text-amber-950">
          {shareNotice}
        </p>
      )}

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => openSharePopup('x', shareUrls.x)}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-navy-900 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-navy-800"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          X (Twitter)
        </button>

        <button
          type="button"
          onClick={() => openSharePopup('facebook', shareUrls.facebook)}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-600 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-blue-700"
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          Facebook
        </button>

        <button
          type="button"
          onClick={() => openSharePopup('whatsapp', shareUrls.whatsapp)}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-emerald-600"
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          WhatsApp
        </button>

        <button
          type="button"
          onClick={handleInstagramShare}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-pink-300 bg-white px-3 py-2 text-xs font-bold text-pink-800 transition-colors hover:bg-pink-50"
        >
          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
          Instagram
        </button>

        <button
          type="button"
          onClick={() => openSharePopup('linkedin', shareUrls.linkedin)}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-2 text-xs font-bold text-sky-900 transition-colors hover:bg-sky-50"
        >
          <Briefcase className="h-3.5 w-3.5" aria-hidden="true" />
          LinkedIn
        </button>

        <button
          type="button"
          onClick={handleCopyLink}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-navy-900 transition-colors hover:bg-slate-100"
        >
          {copiedLink ? (
            <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
          ) : (
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {copiedLink ? 'Link Copied' : 'Copy Link'}
        </button>
      </div>

      {showInstagramFallback && (
        <div className="mt-3 rounded-lg border border-pink-200 bg-white p-3.5 text-xs text-slate-700">
          <p className="font-bold text-navy-900">Share on Instagram (Desktop Fallback)</p>
          <ol className="mt-1.5 list-decimal space-y-1 pl-4">
            <li>Download the issue photo below.</li>
            <li>Copy the prefilled caption and share link.</li>
            <li>Upload the image in Instagram and paste the caption.</li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            {(shareImageUrl || incident.image_preview_url) && (
              <button
                type="button"
                onClick={handleDownloadImage}
                className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-800"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Download Image
              </button>
            )}
            <button
              type="button"
              onClick={handleCopyCaption}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-navy-900 hover:bg-slate-100"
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
