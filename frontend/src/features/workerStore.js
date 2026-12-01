import { apiRequest } from '../api/client'
import { distanceMeters, loadLocalIncidents, saveLocalIncidents } from './citizenStore'
import { appendMotionEvidenceToFormData } from './livenessCheck'
import { computePriorityBreakdown } from './priority'

const WORKER_STORAGE_KEY = 'civicpulse_worker_tasks_v1'

function getSeededWorkerTasks() {
  const now = Date.now()
  const hoursAgo = (h) => new Date(now - h * 3600 * 1000).toISOString()

  return [
    {
      id: 'demo-wrk-301',
      tracking_code: 'CP-DEMO-4108',
      category: 'pothole',
      severity: 5,
      override_reason: 'School bus route junction — immediate two-wheeler hazard override logged.',
      lat: 28.6142,
      lng: 77.2096,
      gps_accuracy: 12,
      location_source: 'gps',
      status: 'Assigned',
      department: 'Roads & Traffic Engineering',
      assigned_worker_name: 'Vikram Patel (Crew #RD-02)',
      assigned_by: 'Ward Officer Meera Nair',
      reporter_count: 7,
      waiting_days: 4,
      description:
        'Deep water-filled pothole right before pedestrian zebra crossing near Ward 14 school gate.',
      before_image_url: null,
      is_demo: true,
      created_at: hoursAgo(96),
      updated_at: hoursAgo(4),
      assigned_at: hoursAgo(4),
      evidence: null,
      events: [
        {
          id: 'wev-301-1',
          event_type: 'report_submitted',
          new_status: 'Reported',
          note: 'Initial report submitted with live GPS (±12m). 6 nearby citizens linked duplicates.',
          created_at: hoursAgo(96),
        },
        {
          id: 'wev-301-2',
          event_type: 'severity_override',
          new_status: 'Reported',
          note: 'Ward officer set Severity 5/5: School bus route junction — immediate hazard.',
          created_at: hoursAgo(5),
        },
        {
          id: 'wev-301-3',
          event_type: 'assigned',
          new_status: 'Assigned',
          note: 'Assigned to Roads & Traffic Engineering — Crew #RD-02.',
          created_at: hoursAgo(4),
        },
      ],
    },
    {
      id: 'demo-wrk-302',
      tracking_code: 'CP-DEMO-4094',
      category: 'overflowing_bin',
      severity: 4,
      override_reason: null,
      lat: 28.6131,
      lng: 77.2081,
      gps_accuracy: 16,
      location_source: 'gps',
      status: 'In Progress',
      department: 'Solid Waste Management',
      assigned_worker_name: 'Vikram Patel (Crew #SW-04)',
      assigned_by: 'Ward Officer Meera Nair',
      reporter_count: 5,
      waiting_days: 3,
      description:
        'Dual community waste bins overflowing onto sidewalk outside Ward 14 market entrance.',
      before_image_url: null,
      is_demo: true,
      created_at: hoursAgo(72),
      updated_at: hoursAgo(2),
      assigned_at: hoursAgo(14),
      evidence: {
        id: 'evd-prev-302',
        verdict: 'Suspicious',
        reason:
          'Demo sample: Previous after-photo submitted 68m away from incident anchor (> 50m limit). Returned to In Progress for on-site live camera & GPS proof.',
        lat: 28.6137,
        lng: 77.2084,
        gps_accuracy: 24,
        distance_from_incident_m: 68,
        review_state: 'returned',
        created_at: hoursAgo(2),
      },
      events: [
        {
          id: 'wev-302-1',
          event_type: 'assigned',
          new_status: 'Assigned',
          note: 'Assigned to Solid Waste Management — Crew #SW-04.',
          created_at: hoursAgo(14),
        },
        {
          id: 'wev-302-2',
          event_type: 'work_started',
          new_status: 'In Progress',
          note: 'Field crew started work on site.',
          created_at: hoursAgo(6),
        },
        {
          id: 'wev-302-3',
          event_type: 'evidence_rejected',
          new_status: 'In Progress',
          note: 'Previous proof flagged Suspicious (68m GPS mismatch). Resubmit live proof on site.',
          created_at: hoursAgo(2),
        },
      ],
    },
    {
      id: 'demo-wrk-303',
      tracking_code: 'CP-DEMO-4082',
      category: 'waterlogging',
      severity: 3,
      override_reason: null,
      lat: 28.6155,
      lng: 77.2112,
      gps_accuracy: 65,
      location_source: 'manual',
      status: 'Verification Pending',
      department: 'Stormwater & Drainage',
      assigned_worker_name: 'Vikram Patel (Crew #DR-01)',
      assigned_by: 'Ward Officer Meera Nair',
      reporter_count: 2,
      waiting_days: 2,
      description: 'Clogged roadside storm drain backing up rainwater near Sector B lane.',
      before_image_url: null,
      is_demo: true,
      created_at: hoursAgo(48),
      updated_at: hoursAgo(1),
      assigned_at: hoursAgo(20),
      evidence: {
        id: 'evd-303',
        verdict: 'Suspicious',
        reason:
          'Demo sample: Submitted in offline manual-review mode; awaiting ward officer inspection of before/after evidence.',
        lat: 28.6154,
        lng: 77.2111,
        gps_accuracy: 15,
        distance_from_incident_m: 14,
        review_state: 'pending_officer',
        created_at: hoursAgo(1),
      },
      events: [
        {
          id: 'wev-303-1',
          event_type: 'assigned',
          new_status: 'Assigned',
          note: 'Assigned to Stormwater & Drainage — Crew #DR-01.',
          created_at: hoursAgo(20),
        },
        {
          id: 'wev-303-2',
          event_type: 'evidence_uploaded',
          new_status: 'Verification Pending',
          note: 'Live camera & GPS proof submitted (14m from pin). Awaiting officer approval.',
          created_at: hoursAgo(1),
        },
      ],
    },
  ]
}

export function loadLocalWorkerTasks() {
  try {
    const raw = localStorage.getItem(WORKER_STORAGE_KEY)
    if (!raw) {
      const seeded = getSeededWorkerTasks()
      localStorage.setItem(WORKER_STORAGE_KEY, JSON.stringify(seeded))
      return seeded
    }
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : getSeededWorkerTasks()
  } catch {
    return getSeededWorkerTasks()
  }
}

function saveLocalWorkerTasks(tasks) {
  try {
    localStorage.setItem(WORKER_STORAGE_KEY, JSON.stringify(tasks))
  } catch {
    // Ignore storage quota errors
  }
}

export function enrichTaskPriority(task) {
  const days =
    task.waiting_days ??
    Math.max(
      0,
      Math.round((Date.now() - new Date(task.created_at).getTime()) / (24 * 3600 * 1000))
    )
  const breakdown = computePriorityBreakdown(task.severity, task.reporter_count || 1, days)
  return {
    ...task,
    waiting_days: days,
    priority: breakdown,
  }
}

export function sortWorkerTasksByUrgency(tasks) {
  return [...tasks]
    .map(enrichTaskPriority)
    .sort((a, b) => {
      // Immediate hazard override (severity 5 + override_reason) sorts first per 05_AI_Engine_PRD.md
      const aOverride = Boolean(a.override_reason && a.severity === 5)
      const bOverride = Boolean(b.override_reason && b.severity === 5)
      if (aOverride !== bOverride) return aOverride ? -1 : 1
      return b.priority.total - a.priority.total
    })
}

const API_STATUS_TO_UI = {
  assigned: 'Assigned',
  in_progress: 'In Progress',
  completed: 'Resolved',
  rejected: 'Reopened',
}

const API_CATEGORY_TO_UI = {
  garbage_overflow: 'overflowing_bin',
}

function adaptApiTask(task) {
  const issue = task.issue || {}
  return {
    ...task,
    tracking_code: `CP-${String(issue.id || task.issue_id || task.id).slice(0, 8).toUpperCase()}`,
    category: API_CATEGORY_TO_UI[issue.category] || issue.category || 'other',
    severity: issue.severity || 1,
    lat: issue.lat,
    lng: issue.lng,
    status: API_STATUS_TO_UI[task.status] || task.status,
    reporter_count: issue.report_count || 1,
    description: issue.ai_reason || 'Assigned civic issue',
    before_image_url: task.beforePhotoUrl || null,
    before_image_fallback_url: task.beforePhotoFallbackUrl || null,
    ward_name_or_number: issue.ward_name_or_number ?? null,
    ward_incharge: issue.ward_incharge ?? null,
    created_at: issue.created_at || task.assigned_at,
    updated_at: issue.updated_at || task.assigned_at,
  }
}

function fileToPreviewUrl(file) {
  return new Promise((resolve) => {
    if (!file) {
      resolve(null)
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const val = typeof reader.result === 'string' ? reader.result : null
      resolve(val && val.length < 450000 ? val : null)
    }
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}

export async function fetchWorkerTasks({ getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function') {
    try {
      const data = await apiRequest('/worker/tasks', { getToken })
      const items = (Array.isArray(data) ? data : data?.items || []).map(adaptApiTask)
      return { source: 'api', items: sortWorkerTasksByUrgency(items) }
    } catch {
      // Fall back cleanly to local demo tasks when backend is offline
    }
  }
  return { source: 'local-demo', items: sortWorkerTasksByUrgency(loadLocalWorkerTasks()) }
}

export async function startWorkerTask({ taskId, getToken, isClerkMode }) {
  if (isClerkMode && typeof getToken === 'function' && !String(taskId).startsWith('demo-')) {
    return apiRequest(`/worker/tasks/${taskId}/start`, { method: 'POST', getToken })
  }

  const nowIso = new Date().toISOString()
  const tasks = loadLocalWorkerTasks()
  const updated = tasks.map((task) => {
    if (task.id !== taskId) return task
    return {
      ...task,
      status: 'In Progress',
      updated_at: nowIso,
      events: [
        ...(task.events || []),
        {
          id: `wev-${Date.now()}`,
          event_type: 'work_started',
          new_status: 'In Progress',
          note: 'Assigned worker started on-site resolution work.',
          created_at: nowIso,
        },
      ],
    }
  })
  saveLocalWorkerTasks(updated)
  const updatedTask = updated.find((t) => t.id === taskId)
  if (updatedTask) {
    const citizenItems = loadLocalIncidents()
    saveLocalIncidents(
      citizenItems.map((c) =>
        c.id === taskId
          ? { ...c, status: updatedTask.status, updated_at: updatedTask.updated_at, events: updatedTask.events }
          : c
      )
    )
  }
  return enrichTaskPriority(updatedTask)
}

export async function analyzeWorkerProof({
  taskId,
  file,
  lat,
  lng,
  motionChallenge = null,
  getToken,
  isClerkMode,
}) {
  if (!file) {
    throw new Error('Capture a live after-resolution photo first.')
  }

  if (motionChallenge?.passed === false) {
    return {
      source: 'local-liveness',
      ai_available: true,
      same_place: false,
      issue_resolved: false,
      confidence: 0,
      mismatch_type: 'scene_liveness',
      motion_geometry_valid: false,
      motion_geometry_reason: motionChallenge.summary,
      reason:
        motionChallenge.summary ||
        '3-second movement & depth verification failed. Retake live camera sequence.',
    }
  }

  if (isClerkMode && typeof getToken === 'function' && !String(taskId).startsWith('demo-')) {
    try {
      const formData = new FormData()
      formData.append('photo', file)
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        formData.append('lat', String(lat))
        formData.append('lng', String(lng))
      }
      if (motionChallenge) {
        appendMotionEvidenceToFormData(formData, motionChallenge)
      }
      const data = await apiRequest(`/worker/tasks/${taskId}/analyze-proof`, {
        method: 'POST',
        body: formData,
        getToken,
      })
      return {
        source: 'api',
        ...data,
        ai_available: true,
      }
    } catch (error) {
      return {
        source: 'local-degraded',
        ai_available: false,
        motion_geometry_valid: motionChallenge?.passed !== false,
        motion_geometry_reason: motionChallenge?.summary || null,
        reason: error?.message || 'AI before/after verification could not complete.',
      }
    }
  }

  return {
    source: 'local-demo',
    ai_available: false,
    motion_geometry_valid: motionChallenge?.passed !== false,
    motion_geometry_reason: motionChallenge?.summary || null,
    reason:
      'Demo task or offline mode: 3-second movement & parallax passed locally; live AI Before/After comparison activates automatically with a signed-in Live Worker task.',
  }
}

export async function submitWorkerProof({
  taskId,
  draftId = null,
  draftToken = null,
  file,
  lat,
  lng,
  accuracy,
  locationSource,
  notes,
  motionChallenge = null,
  getToken,
  isClerkMode,
}) {
  if (isClerkMode && typeof getToken === 'function' && !String(taskId).startsWith('demo-')) {
    const formData = new FormData()
    formData.append('photo', file)
    formData.append('lat', String(lat))
    formData.append('lng', String(lng))
    if (draftId) {
      formData.append('draftId', draftId)
    }
    if (draftToken) {
      formData.append('draftToken', draftToken)
    }
    if (accuracy !== null && accuracy !== undefined) {
      formData.append('accuracy', String(accuracy))
    }
    formData.append('location_source', locationSource)
    if (notes) {
      formData.append('notes', notes)
    }
    if (motionChallenge) {
      appendMotionEvidenceToFormData(formData, motionChallenge)
    }
    const data = await apiRequest(`/worker/tasks/${taskId}/verify`, {
      method: 'POST',
      body: formData,
      getToken,
    })
    return {
      ...data,
      verdict: data.verdict ? `${data.verdict[0].toUpperCase()}${data.verdict.slice(1)}` : 'Failed',
      detected_scene: data.detected_scene || null,
      same_place: Boolean(data.same_place),
      issue_resolved: Boolean(data.issue_resolved),
      confidence: data.confidence ?? null,
      mismatchType: data.mismatchType || (data.status === 'closed' ? 'none' : 'mismatch'),
      distance_from_incident_m: Math.round(data.gps_distance_m || 0),
      after_image_url: data.afterPhotoUrl,
      after_image_fallback_url: data.afterPhotoFallbackUrl || null,
      status:
        data.status === 'closed'
          ? 'Resolved'
          : data.status === 'reopened'
            ? 'Reopened'
            : 'Verification Pending',
    }
  }

  const nowIso = new Date().toISOString()
  const tasks = loadLocalWorkerTasks()
  const target = tasks.find((t) => t.id === taskId)
  if (!target) {
    throw new Error('Assigned task not found.')
  }

  const distM = distanceMeters(target.lat, target.lng, lat, lng)
  const isLocationMismatch = locationSource !== 'gps' || distM > 50 || (accuracy !== null && accuracy > 50)
  const isMotionRejected = motionChallenge?.passed === false
  const afterPreviewUrl = await fileToPreviewUrl(file)

  const verdict = 'Suspicious'
  const reason = isMotionRejected
    ? `3D Scene & Movement Mismatch: ${motionChallenge.summary || '3-second live camera movement check failed.'} Reopened in Admin queue.`
    : isLocationMismatch
      ? `Location Mismatch: Proof captured ${distM}m from incident pin (source: ${locationSource.toUpperCase()}${
          accuracy !== null ? `, ±${accuracy}m` : ''
        }). Reopened in Admin queue.`
      : `Live camera 3s sequence (${motionChallenge?.instructionLabel || 'verified'}) & GPS proof captured ${distM}m from incident pin (±${accuracy ?? '?'}m). Backend AI unavailable offline — queued for officer verification.`

  const nextStatus = isLocationMismatch || isMotionRejected ? 'Reopened' : 'Verification Pending'
  const evidenceRecord = {
    id: `evd-${Date.now()}`,
    verdict,
    reason,
    lat,
    lng,
    gps_accuracy: accuracy,
    location_source: locationSource,
    distance_from_incident_m: distM,
    after_image_url: afterPreviewUrl,
    notes: notes?.trim() || '',
    review_state: 'pending_officer',
    created_at: nowIso,
  }

  const updated = tasks.map((task) => {
    if (task.id !== taskId) return task
    return {
      ...task,
      status: nextStatus,
      updated_at: nowIso,
      evidence: evidenceRecord,
      events: [
        ...(task.events || []),
        {
          id: `wev-${Date.now()}`,
          event_type: 'evidence_uploaded',
          new_status: nextStatus,
          note: `Worker uploaded live camera & ${locationSource.toUpperCase()} proof (${distM}m from pin). Advisory: ${verdict}.`,
          created_at: nowIso,
        },
      ],
    }
  })

  saveLocalWorkerTasks(updated)
  const updatedTask = updated.find((t) => t.id === taskId)
  if (updatedTask) {
    const citizenItems = loadLocalIncidents()
    saveLocalIncidents(
      citizenItems.map((c) =>
        c.id === taskId
          ? {
              ...c,
              status: updatedTask.status,
              updated_at: updatedTask.updated_at,
              evidence: updatedTask.evidence,
              events: updatedTask.events,
            }
          : c
      )
    )
  }
  return {
    source: 'local-demo',
    evidence_id: evidenceRecord.id,
    verdict: evidenceRecord.verdict,
    reason: evidenceRecord.reason,
    after_image_url: evidenceRecord.after_image_url,
    distance_from_incident_m: distM,
    status: nextStatus,
  }
}
