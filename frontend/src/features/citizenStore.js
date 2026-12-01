import { apiRequest } from '../api/client'
import { appendMotionEvidenceToFormData } from './livenessCheck'
import { ISSUE_CATEGORIES } from './priority'

const STORAGE_KEY = 'civicpulse_citizen_incidents_v1'
const EARTH_RADIUS_M = 6371000
const CATEGORY_TO_API = { overflowing_bin: 'garbage_overflow' }
const CATEGORY_FROM_API = { garbage_overflow: 'overflowing_bin' }
const STATUS_FROM_API = {
  new: 'Reported', assigned: 'Assigned', pending_verify: 'Verification Pending',
  closed: 'Resolved', reopened: 'Reopened',
}

function deviceHash() {
  const key = 'civicpulse_device_hash'
  let value = localStorage.getItem(key)
  if (!value) {
    value = globalThis.crypto?.randomUUID?.() || `browser_${Date.now()}_${Math.random()}`
    localStorage.setItem(key, value)
  }
  return value
}

/**
 * Exact Haversine distance in meters from 05_AI_Engine_PRD.md.
 */
export function distanceMeters(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const p = toRad(lat1)
  const q = toRad(lat2)
  const dp = q - p
  const dl = toRad(lng2 - lng1)
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p) * Math.cos(q) * Math.sin(dl / 2) ** 2
  return Math.round(2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h)))))
}

function getSeededDemoIncidents() {
  const now = Date.now()
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString()

  return [
    {
      id: 'demo-inc-101',
      tracking_code: 'CP-DEMO-2041',
      category: 'overflowing_bin',
      severity: 4,
      lat: 28.6139,
      lng: 77.209,
      gps_accuracy: 14,
      location_source: 'gps',
      status: 'Verification Pending',
      department: 'Solid Waste Management',
      reporter_count: 3,
      description: 'Community bin near Ward 14 bus stop overflowing onto pedestrian walkway.',
      image_preview_url: null,
      ai_mode: 'demo-sample',
      is_demo: true,
      created_at: hoursAgo(52),
      updated_at: hoursAgo(3),
      evidence: {
        verdict: 'Verified',
        reason: 'Demo sample: post-repair photo shows cleared bin perimeter within 18m GPS radius; awaiting officer sign-off.',
        captured_at: hoursAgo(3),
        gps_accuracy: 18,
      },
      feedback: null,
      events: [
        {
          id: 'ev-101-1',
          event_type: 'report_submitted',
          old_status: null,
          new_status: 'Reported',
          note: 'Initial photo report & live GPS attendance logged (±14m).',
          created_at: hoursAgo(52),
        },
        {
          id: 'ev-101-2',
          event_type: 'duplicate_linked',
          old_status: 'Reported',
          new_status: 'Reported',
          note: '2 nearby citizen reports confirmed and grouped (unique reporters: 3).',
          created_at: hoursAgo(38),
        },
        {
          id: 'ev-101-3',
          event_type: 'assigned',
          old_status: 'Reported',
          new_status: 'Assigned',
          note: 'Assigned to Solid Waste Management crew #SW-04.',
          created_at: hoursAgo(26),
        },
        {
          id: 'ev-101-4',
          event_type: 'evidence_uploaded',
          old_status: 'In Progress',
          new_status: 'Verification Pending',
          note: 'Crew uploaded after-photo evidence. Advisory verdict: Verified. Pending officer review.',
          created_at: hoursAgo(3),
        },
      ],
    },
    {
      id: 'demo-inc-102',
      tracking_code: 'CP-DEMO-2038',
      category: 'pothole',
      severity: 3,
      lat: 28.6148,
      lng: 77.2105,
      gps_accuracy: 11,
      location_source: 'gps',
      status: 'In Progress',
      department: 'Roads & Traffic Engineering',
      reporter_count: 2,
      description: 'Deep asphalt crater at school crossing lane causing two-wheeler swerving.',
      image_preview_url: null,
      ai_mode: 'demo-sample',
      is_demo: true,
      created_at: hoursAgo(74),
      updated_at: hoursAgo(9),
      evidence: null,
      feedback: null,
      events: [
        {
          id: 'ev-102-1',
          event_type: 'report_submitted',
          old_status: null,
          new_status: 'Reported',
          note: 'Citizen submitted live camera capture with GPS attendance (±11m).',
          created_at: hoursAgo(74),
        },
        {
          id: 'ev-102-2',
          event_type: 'assigned',
          old_status: 'Reported',
          new_status: 'Assigned',
          note: 'Ward officer prioritized via 40:30:30 queue and assigned Roads & Traffic Engineering.',
          created_at: hoursAgo(30),
        },
        {
          id: 'ev-102-3',
          event_type: 'work_started',
          old_status: 'Assigned',
          new_status: 'In Progress',
          note: 'Assigned field worker marked repair work In Progress.',
          created_at: hoursAgo(9),
        },
      ],
    },
    {
      id: 'demo-inc-103',
      tracking_code: 'CP-DEMO-2019',
      category: 'waterlogging',
      severity: 4,
      lat: 28.6122,
      lng: 77.2072,
      gps_accuracy: 19,
      location_source: 'gps',
      status: 'Resolved',
      department: 'Stormwater & Drainage',
      reporter_count: 4,
      description: 'Blocked stormwater grate causing standing water across intersection.',
      image_preview_url: null,
      ai_mode: 'demo-sample',
      is_demo: true,
      created_at: hoursAgo(120),
      updated_at: hoursAgo(18),
      evidence: {
        verdict: 'Verified',
        reason: 'Demo sample: officer approved drain clearance after reviewing before/after photos.',
        captured_at: hoursAgo(20),
        gps_accuracy: 15,
      },
      feedback: null,
      events: [
        {
          id: 'ev-103-1',
          event_type: 'report_submitted',
          old_status: null,
          new_status: 'Reported',
          note: 'Initial report submitted with GPS coordinates (±19m).',
          created_at: hoursAgo(120),
        },
        {
          id: 'ev-103-2',
          event_type: 'assigned',
          old_status: 'Reported',
          new_status: 'Assigned',
          note: 'Assigned to Stormwater & Drainage team.',
          created_at: hoursAgo(96),
        },
        {
          id: 'ev-103-3',
          event_type: 'evidence_uploaded',
          old_status: 'In Progress',
          new_status: 'Verification Pending',
          note: 'Field worker uploaded after-clearance photo.',
          created_at: hoursAgo(20),
        },
        {
          id: 'ev-103-4',
          event_type: 'approved',
          old_status: 'Verification Pending',
          new_status: 'Resolved',
          note: 'Ward officer approved resolution evidence. Ready for citizen confirmation.',
          created_at: hoursAgo(18),
        },
      ],
    },
  ]
}

export function loadLocalIncidents() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      const seeded = getSeededDemoIncidents()
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : getSeededDemoIncidents()
  } catch {
    return getSeededDemoIncidents()
  }
}

export function saveLocalIncidents(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch {
    // Ignore storage quota issues in restricted browsers
  }
}

export function findLocalDuplicateCandidates(lat, lng, category = null) {
  const incidents = loadLocalIncidents()
  return incidents
    .filter((inc) => inc.status !== 'Resolved')
    .filter((inc) => (!category ? true : inc.category === category))
    .map((inc) => ({
      incident_id: inc.id,
      tracking_code: inc.tracking_code,
      category: inc.category,
      distance_m: distanceMeters(lat, lng, inc.lat, inc.lng),
      cosine_similarity: null,
      hash_distance: null,
      reporter_count: inc.reporter_count,
      status: inc.status,
      description: inc.description,
    }))
    .filter((cand) => cand.distance_m <= 50)
    .sort((a, b) => a.distance_m - b.distance_m)
    .slice(0, 3)
}

function fileToPreviewDataUrl(file) {
  return new Promise((resolve) => {
    if (!file) {
      resolve(null)
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null
      // Guard localStorage quota by capping stored preview string length
      resolve(result && result.length < 450000 ? result : null)
    }
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}

export async function analyzeCitizenReport({
  file,
  lat,
  lng,
  accuracy,
  locationSource,
  description,
  lightChallenge = null,
  motionChallenge = null,
  getToken,
}) {
  let apiFailure = null
  try {
    const formData = new FormData()
    formData.append('photo', file)
    formData.append('lat', String(lat))
    formData.append('lng', String(lng))
    if (accuracy !== null && accuracy !== undefined) {
      formData.append('accuracy', String(accuracy))
    }
    formData.append('location_source', locationSource)
    if (description) {
      formData.append('description', description)
    }
    if (lightChallenge) {
      formData.append('lightChallenge', JSON.stringify(lightChallenge))
    }
    if (motionChallenge) {
      appendMotionEvidenceToFormData(formData, motionChallenge)
    }

    const data = await apiRequest('/reports/analyze', {
      method: 'POST',
      body: formData,
      getToken,
    })
    return {
      source: 'api', ...data,
      category: CATEGORY_FROM_API[data.category] || data.category,
      candidates: (data.candidates || []).map((item) => ({
        ...item,
        category: CATEGORY_FROM_API[item.category] || item.category,
        status: STATUS_FROM_API[item.status] || item.status,
      })),
    }
  } catch (error) {
    apiFailure = error?.message || 'AI analysis request failed'
  }

  // Honest degraded mode: never fabricate CLIP confidence or fake AI categories
  const candidates = findLocalDuplicateCandidates(lat, lng, null)
  const isMotionRejected = motionChallenge?.passed === false
  const isScreenReplayBlocked = lightChallenge?.suspicionLevel === 'high' || isMotionRejected
  const isScreenReplayWarning = !isScreenReplayBlocked && lightChallenge?.suspicionLevel === 'suspect'
  return {
    source: 'local-degraded',
    draft_id: `local_draft_${Date.now()}`,
    category: null,
    severity_suggestion: 3,
    reason: `${apiFailure}. Manual category selection is active (no fabricated AI scores).`,
    is_screen_replay: isScreenReplayBlocked,
    screen_replay_warning: isScreenReplayWarning,
    motion_geometry_valid: !isMotionRejected,
    motion_geometry_reason: motionChallenge?.summary || null,
    observed_direction: motionChallenge?.observedDirection || null,
    candidates,
    ai_available: false,
  }
}

export async function submitCitizenReport({
  draftId,
  draftToken = null,
  category,
  duplicateIncidentId,
  file,
  lat,
  lng,
  accuracy,
  locationSource,
  description,
  lightChallenge = null,
  motionChallenge = null,
  getToken,
  isClerkMode,
}) {
  if (isClerkMode && typeof getToken === 'function') {
    const formData = new FormData()
    formData.append('photo', file)
    formData.append('lat', String(lat))
    formData.append('lng', String(lng))
    formData.append('deviceHash', deviceHash())
    formData.append('category', CATEGORY_TO_API[category] || category)
    if (draftId && !draftId.startsWith('local_draft_')) formData.append('draftId', draftId)
    if (draftToken) formData.append('draftToken', draftToken)
    if (description) formData.append('description', description)
    if (accuracy !== null && accuracy !== undefined) formData.append('gpsAccuracy', String(accuracy))
    if (lightChallenge) formData.append('lightChallenge', JSON.stringify(lightChallenge))
    if (motionChallenge) appendMotionEvidenceToFormData(formData, motionChallenge)
    const data = await apiRequest('/reports', {
      method: 'POST',
      body: formData,
      getToken,
    })
    return {
      source: 'api',
      incident_id: data.issueId,
      tracking_code: data.ticketToken,
      status: STATUS_FROM_API[data.status] || data.status,
      linked: data.merged,
    }
  }

  const nowIso = new Date().toISOString()
  const incidents = loadLocalIncidents()
  const catMeta = ISSUE_CATEGORIES.find((c) => c.id === category) || ISSUE_CATEGORIES[0]

  if (duplicateIncidentId) {
    const updated = incidents.map((inc) => {
      if (inc.id !== duplicateIncidentId) return inc
      const nextCount = (inc.reporter_count || 1) + 1
      return {
        ...inc,
        reporter_count: nextCount,
        updated_at: nowIso,
        events: [
          ...(inc.events || []),
          {
            id: `ev-${Date.now()}`,
            event_type: 'duplicate_linked',
            old_status: inc.status,
            new_status: inc.status,
            note: `Citizen confirmed duplicate & linked report via ${locationSource.toUpperCase()} attendance (unique reporters: ${nextCount}).`,
            created_at: nowIso,
          },
        ],
      }
    })
    saveLocalIncidents(updated)
    const linked = updated.find((inc) => inc.id === duplicateIncidentId)
    return {
      source: 'local-demo',
      incident_id: linked.id,
      tracking_code: linked.tracking_code,
      status: linked.status,
      linked: true,
    }
  }

  const previewUrl = await fileToPreviewDataUrl(file)
  const codeSuffix = String(Math.floor(3000 + Math.random() * 6999))
  const newIncident = {
    id: `demo-inc-${Date.now()}`,
    tracking_code: `CP-DEMO-${codeSuffix}`,
    category,
    severity: catMeta.defaultSeverity,
    lat,
    lng,
    gps_accuracy: accuracy,
    location_source: locationSource,
    status: 'Reported',
    department: catMeta.department,
    reporter_count: 1,
    description: description?.trim() || 'Submitted via Citizen Live Camera & GPS Attendance.',
    image_preview_url: previewUrl,
    ai_mode: 'manual-degraded',
    is_demo: true,
    ward_name_or_number: null,
    ward_incharge: null,
    created_at: nowIso,
    updated_at: nowIso,
    evidence: null,
    feedback: null,
    events: [
      {
        id: `ev-${Date.now()}`,
        event_type: 'report_submitted',
        old_status: null,
        new_status: 'Reported',
        note: `Report submitted with ${
          locationSource === 'gps'
            ? `live GPS attendance (±${accuracy ?? '?'}m)`
            : 'manual map pin fallback'
        }.`,
        created_at: nowIso,
      },
    ],
  }

  saveLocalIncidents([newIncident, ...incidents])
  return {
    source: 'local-demo',
    incident_id: newIncident.id,
    tracking_code: newIncident.tracking_code,
    status: newIncident.status,
    linked: false,
  }
}

export async function fetchCitizenIncidents({ getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function') {
    try {
      const data = await apiRequest('/reports/mine', { getToken })
      const items = (Array.isArray(data) ? data : []).map((report) => {
        const issue = report.issues || {}
        const verifications = [...(issue.verifications || [])].sort(
          (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
        )
        const verification = verifications.at(-1)
        return {
          id: report.id,
          incident_id: issue.id,
          tracking_code: report.ticket_token,
          category: CATEGORY_FROM_API[issue.category] || issue.category,
          severity: issue.severity,
          lat: report.lat,
          lng: report.lng,
          gps_accuracy: report.gps_accuracy,
          status: STATUS_FROM_API[issue.status] || issue.status,
          reporter_count: issue.report_count || 1,
          description: report.description || issue.ai_reason,
          image_preview_url: report.photoUrl,
          image_fallback_url: report.photoFallbackUrl || (issue.id ? `/api/share/issue/${issue.id}/image` : null),
          ward_name_or_number: issue.ward_name_or_number ?? null,
          ward_incharge: issue.ward_incharge ?? null,
          ward_incharge_photo_url: issue.wardInchargePhotoUrl ?? null,
          isOverdue: typeof issue.isOverdue === 'boolean' ? issue.isOverdue : undefined,
          daysPending: typeof issue.daysPending === 'number' ? issue.daysPending : undefined,
          overdueSince: issue.overdueSince ?? issue.overdue_since ?? null,
          accountabilityShareCount: Number(
            issue.accountabilityShareCount ?? issue.accountability_share_count ?? 0
          ),
          accountability: issue.accountability ?? null,
          created_at: report.created_at,
          updated_at: issue.updated_at,
          evidence: verification ? {
            verdict: verification.verdict,
            reason: verification.reason,
            after_image_url: verification.afterPhotoUrl || null,
            after_image_fallback_url: verification.afterPhotoFallbackUrl || null,
            captured_at: verification.created_at,
            distance_from_incident_m:
              verification.gps_distance_m !== undefined && verification.gps_distance_m !== null
                ? Math.round(verification.gps_distance_m)
                : null,
          } : null,
          events: [],
        }
      })
      return { source: 'api', items }
    } catch {
      // Fallback to local demo store if API is not running
    }
  }
  return { source: 'local-demo', items: loadLocalIncidents() }
}

export async function submitCitizenFeedback({ incidentId, fixed, comment, getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function' && !String(incidentId).startsWith('demo-')) {
    return apiRequest(`/reports/${incidentId}/feedback`, {
      method: 'POST',
      body: { fixed, comment },
      getToken,
    })
  }

  const nowIso = new Date().toISOString()
  const incidents = loadLocalIncidents()
  const updated = incidents.map((inc) => {
    if (inc.id !== incidentId) return inc
    return {
      ...inc,
      updated_at: nowIso,
      feedback: { fixed, comment: comment?.trim() || '', created_at: nowIso },
      events: [
        ...(inc.events || []),
        {
          id: `ev-fb-${Date.now()}`,
          event_type: 'citizen_feedback',
          old_status: inc.status,
          new_status: inc.status,
          note: fixed
            ? 'Citizen confirmed the repair is fixed.'
            : `Citizen requested review: "${comment?.trim() || 'Issue persists'}".`,
          created_at: nowIso,
        },
      ],
    }
  })
  saveLocalIncidents(updated)
  return updated.find((inc) => inc.id === incidentId)
}
