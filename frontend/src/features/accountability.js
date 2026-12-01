import { apiRequest } from '../api/client'
import { loadLocalIncidents, saveLocalIncidents } from './citizenStore'

const DEMO_THRESHOLD_DAYS = 2
const MS_PER_DAY = 86_400_000

const DEMO_TEMPLATES = {
  en: {
    label: 'English',
    message: ({ daysPending, wardName, inchargeName, inchargeDesignation }) =>
      inchargeName
        ? `This issue has been pending for ${daysPending} days in ${wardName}. ${inchargeName}, ${inchargeDesignation}, is accountable for resolving it. Citizens deserve timely action.`
        : `This issue has been pending for ${daysPending} days in ${wardName}. The designated ${inchargeDesignation} is accountable for resolving it. Citizens deserve timely action.`,
    caption: ({ daysPending, wardName, inchargeName, inchargeDesignation }) =>
      inchargeName
        ? `${inchargeName} (${wardName}) is responsible for this unresolved issue, pending for ${daysPending} days. Please act now. #FixOurWard`
        : `This civic issue in ${wardName} has been pending for ${daysPending} days and needs urgent attention from the ${inchargeDesignation}. Please act now. #FixOurWard`,
  },
  kn: {
    label: 'ಕನ್ನಡ (Kannada)',
    message: ({ daysPending, wardName, inchargeName, inchargeDesignation }) =>
      inchargeName
        ? `${wardName} ವಾರ್ಡ್‌ನಲ್ಲಿ ಈ ಸಮಸ್ಯೆ ${daysPending} ದಿನಗಳಿಂದ ಬಾಕಿ ಇದೆ. ಇದನ್ನು ಪರಿಹರಿಸಲು ${inchargeName} (${inchargeDesignation}) ಹೊಣೆಗಾರರಾಗಿದ್ದಾರೆ. ನಾಗರಿಕರಿಗೆ ಸಮಯೋಚಿತ ಕ್ರಮ ಅಗತ್ಯವಿದೆ.`
        : `${wardName} ವಾರ್ಡ್‌ನಲ್ಲಿ ಈ ಸಮಸ್ಯೆ ${daysPending} ದಿನಗಳಿಂದ ಬಾಕಿ ಇದೆ. ಸಂಬಂಧಪಟ್ಟ ${inchargeDesignation} ಇದನ್ನು ತ್ವರಿತವಾಗಿ ಪರಿಹರಿಸಬೇಕಾಗಿದೆ.`,
    caption: ({ daysPending, wardName, inchargeName }) =>
      inchargeName
        ? `${wardName} ವಾರ್ಡ್‌ನಲ್ಲಿ ${daysPending} ದಿನಗಳಿಂದ ಬಾಕಿ ಇರುವ ಈ ಸಮಸ್ಯೆಯನ್ನು ${inchargeName} ಪರಿಹರಿಸಬೇಕಾಗಿದೆ. ದಯವಿಟ್ಟು ತಕ್ಷಣ ಕ್ರಮ ಕೈಗೊಳ್ಳಿ. #FixOurWard`
        : `${wardName} ವಾರ್ಡ್‌ನಲ್ಲಿ ಈ ನಾಗರಿಕ ಸಮಸ್ಯೆ ${daysPending} ದಿನಗಳಿಂದ ಬಾಕಿ ಇದೆ. ದಯವಿಟ್ಟು ತಕ್ಷಣ ಕ್ರಮ ಕೈಗೊಳ್ಳಿ. #FixOurWard`,
  },
  hi: {
    label: 'हिन्दी (Hindi)',
    message: ({ daysPending, wardName, inchargeName, inchargeDesignation }) =>
      inchargeName
        ? `${wardName} में यह समस्या ${daysPending} दिनों से लंबित है। इसके समाधान के लिए ${inchargeName}, ${inchargeDesignation}, उत्तरदायी हैं। नागरिकों को समयबद्ध कार्रवाई का अधिकार है।`
        : `${wardName} में यह समस्या ${daysPending} दिनों से लंबित है। इसके शीघ्र समाधान के लिए संबंधित ${inchargeDesignation} उत्तरदायी हैं।`,
    caption: ({ daysPending, wardName, inchargeName }) =>
      inchargeName
        ? `${inchargeName} (${wardName}) इस अनसुलझी समस्या के समाधान के लिए उत्तरदायी हैं, जो ${daysPending} दिनों से लंबित है। कृपया शीघ्र कार्रवाई करें। #FixOurWard`
        : `${wardName} में यह नागरिक समस्या ${daysPending} दिनों से लंबित है। कृपया शीघ्र कार्रवाई करें। #FixOurWard`,
  },
}

/**
 * Normalizes server-computed accountability state (with local demo fallback when offline).
 */
export function resolveIssueAccountability(incident) {
  if (!incident) {
    return { isOverdue: false, daysPending: 0, shareCount: 0, accountability: null }
  }

  // Server-computed values take precedence whenever provided by the API
  if (typeof incident.isOverdue === 'boolean') {
    return {
      isOverdue: incident.isOverdue,
      daysPending: Number(incident.daysPending ?? 0),
      overdueSince: incident.overdueSince ?? null,
      shareCount: Number(incident.accountabilityShareCount ?? 0),
      accountability: incident.accountability || null,
    }
  }

  // Local preview/demo fallback when running without backend API
  const isResolved = String(incident.status || '').toLowerCase() === 'resolved'
  const createdMs = new Date(incident.created_at).getTime()
  const daysPending = Number.isFinite(createdMs)
    ? Math.max(0, Math.floor((Date.now() - createdMs) / MS_PER_DAY))
    : 0
  const isOverdue = !isResolved && daysPending >= DEMO_THRESHOLD_DAYS
  const shareCount = Number(incident.accountability_share_count || 0)

  if (!isOverdue) {
    return { isOverdue: false, daysPending, overdueSince: null, shareCount, accountability: null }
  }

  const wardName = incident.ward_name_or_number?.trim() || 'the assigned ward'
  const inchargeName = incident.ward_incharge?.trim() || null
  const inchargeDesignation = 'Ward Officer'
  const vars = { daysPending, wardName, inchargeName, inchargeDesignation }

  const languages = {}
  for (const [code, tpl] of Object.entries(DEMO_TEMPLATES)) {
    languages[code] = {
      label: tpl.label,
      message: tpl.message(vars),
      socialCaption: tpl.caption(vars),
    }
  }

  return {
    isOverdue: true,
    daysPending,
    overdueSince: new Date(createdMs + DEMO_THRESHOLD_DAYS * MS_PER_DAY).toISOString(),
    shareCount,
    accountability: {
      defaultLanguage: 'en',
      wardName,
      inchargeName,
      inchargeDesignation,
      languages,
    },
  }
}

export function buildSocialShareUrls({ shareUrl, caption }) {
  const encodedUrl = encodeURIComponent(shareUrl)
  const encodedText = encodeURIComponent(caption)
  const encodedCombined = encodeURIComponent(`${caption} ${shareUrl}`)

  return {
    x: `https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`,
    whatsapp: `https://wa.me/?text=${encodedCombined}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
  }
}

export async function trackIssueShare({ issueId, localId, platform, getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function' && !String(issueId).startsWith('demo-')) {
    const data = await apiRequest(`/issues/${issueId}/share`, {
      method: 'POST',
      body: { platform },
      getToken,
    })
    return Number(data?.accountabilityShareCount ?? 0)
  }

  const items = loadLocalIncidents()
  let nextCount = 1
  const updated = items.map((item) => {
    if (item.id !== localId && item.id !== issueId) return item
    nextCount = Number(item.accountability_share_count || 0) + 1
    return {
      ...item,
      accountability_share_count: nextCount,
    }
  })
  saveLocalIncidents(updated)
  return nextCount
}
