import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react'
import { AccountabilityShareSection } from '../components/AccountabilityShareSection'
import { AdminDashboardLayout } from '../components/AdminDashboardLayout'
import { useCivicAuth } from '../auth/authContext'
import { resolveIssueAccountability } from '../features/accountability'
import { ISSUE_CATEGORIES } from '../features/priority'
import { WARD_INFO_MAX_LENGTH, validateWardInfo } from '../features/wardInfo'
import {
  createAdminWard,
  deleteAdminWard,
  fetchAdminIncidents,
  fetchAdminWards,
  fetchAdminWorkers,
  saveIssueWardInfo,
  updateAdminWard,
} from '../features/adminStore'

function getCategoryLabel(categoryId) {
  return ISSUE_CATEGORIES.find((c) => c.id === categoryId)?.label || 'Other Civic Hazard'
}

export function AdminWardInfoPage() {
  const { mode, getToken } = useCivicAuth()
  const isClerkMode = mode === 'clerk'

  const [wards, setWards] = useState([])
  const [incidents, setIncidents] = useState([])
  const [workerCount, setWorkerCount] = useState(null)
  const [dataSource, setDataSource] = useState('local-demo')
  const [loading, setLoading] = useState(true)

  const [editingId, setEditingId] = useState(null)
  const [wardNameInput, setWardNameInput] = useState('')
  const [wardInchargeInput, setWardInchargeInput] = useState('')
  const [photoFile, setPhotoFile] = useState(null)
  const [existingPhotoUrl, setExistingPhotoUrl] = useState(null)
  const [removePhoto, setRemovePhoto] = useState(false)
  const fileInputRef = useRef(null)
  const [fieldErrors, setFieldErrors] = useState({})
  const [formError, setFormError] = useState('')
  const [actionMessage, setActionMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [deletingId, setDeletingId] = useState(null)

  const reloadWards = useCallback(async () => {
    const res = await fetchAdminWards({ getToken, isClerkMode })
    setWards(res.items)
    setDataSource(res.source)
  }, [getToken, isClerkMode])

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAdminWards({ getToken, isClerkMode }),
      fetchAdminIncidents({ getToken, isClerkMode }),
      fetchAdminWorkers({ getToken, isClerkMode }),
    ])
      .then(([wardRes, issueRes, workerRes]) => {
        if (!active) return
        setWards(wardRes.items)
        setDataSource(wardRes.source)
        setIncidents(issueRes.items)
        setWorkerCount(workerRes.items.length)
        setLoading(false)
      })
      .catch((err) => {
        if (!active) return
        setFormError(err?.message || 'Could not load ward directory.')
        setLoading(false)
      })
    return () => {
      active = false
    }
  }, [getToken, isClerkMode])

  const photoPreviewUrl = useMemo(
    () => (photoFile ? URL.createObjectURL(photoFile) : null),
    [photoFile]
  )

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl)
    }
  }, [photoPreviewUrl])

  const resetForm = () => {
    setEditingId(null)
    setWardNameInput('')
    setWardInchargeInput('')
    setPhotoFile(null)
    setExistingPhotoUrl(null)
    setRemovePhoto(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setFieldErrors({})
    setFormError('')
  }

  const startEdit = (ward) => {
    setEditingId(ward.id)
    setWardNameInput(ward.ward_name_or_number || '')
    setWardInchargeInput(ward.ward_incharge || '')
    setPhotoFile(null)
    setExistingPhotoUrl(ward.ward_incharge_photo_url || null)
    setRemovePhoto(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
    setFieldErrors({})
    setFormError('')
    setActionMessage('')
    setConfirmDeleteId(null)
  }

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFieldErrors((prev) => ({
        ...prev,
        ward_incharge_photo: 'Upload a JPEG, PNG, or WebP image.',
      }))
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        ward_incharge_photo: 'Photo must be 8 MB or smaller.',
      }))
      return
    }
    setFieldErrors((prev) => ({ ...prev, ward_incharge_photo: '' }))
    setPhotoFile(file)
    setRemovePhoto(false)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (saving) return

    const { valid, errors, values } = validateWardInfo({
      wardNameOrNumber: wardNameInput,
      wardIncharge: wardInchargeInput,
    })
    if (!valid) {
      setFieldErrors(errors)
      return
    }

    setSaving(true)
    setFormError('')
    setActionMessage('')
    try {
      if (editingId) {
        await updateAdminWard({
          wardId: editingId,
          wardNameOrNumber: values.ward_name_or_number,
          wardIncharge: values.ward_incharge,
          photoFile,
          removePhoto,
          getToken,
          isClerkMode,
        })
        const refreshedIssues = await fetchAdminIncidents({ getToken, isClerkMode })
        setIncidents(refreshedIssues.items)
        setActionMessage(`Updated Ward Info for "${values.ward_name_or_number}".`)
      } else {
        await createAdminWard({
          wardNameOrNumber: values.ward_name_or_number,
          wardIncharge: values.ward_incharge,
          photoFile,
          getToken,
          isClerkMode,
        })
        setActionMessage(`Added Ward Info for "${values.ward_name_or_number}".`)
      }
      await reloadWards()
      resetForm()
    } catch (err) {
      setFormError(err?.message || 'Failed to save ward info.')
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (ward) => {
    if (deletingId) return
    setDeletingId(ward.id)
    setFormError('')
    setActionMessage('')
    try {
      await deleteAdminWard({ wardId: ward.id, getToken, isClerkMode })
      if (editingId === ward.id) resetForm()
      setConfirmDeleteId(null)
      await reloadWards()
      setActionMessage(`Deleted Ward Info "${ward.ward_name_or_number}".`)
    } catch (err) {
      setFormError(err?.message || 'Failed to delete ward info.')
    } finally {
      setDeletingId(null)
    }
  }

  const overdueIncidents = useMemo(
    () => incidents.filter((item) => resolveIssueAccountability(item).isOverdue),
    [incidents]
  )

  const handleAssignWardToOverdue = async (incident, wardId) => {
    const ward = wards.find((w) => w.id === wardId)
    if (!ward) return
    setFormError('')
    setActionMessage('')
    try {
      await saveIssueWardInfo({
        incidentId: incident.id,
        wardId: ward.id,
        wardNameOrNumber: ward.ward_name_or_number,
        wardIncharge: ward.ward_incharge,
        isEdit: Boolean(incident.ward_name_or_number),
        getToken,
        isClerkMode,
      })
      const refreshed = await fetchAdminIncidents({ getToken, isClerkMode })
      setIncidents(refreshed.items)
      setActionMessage(`Assigned ${ward.ward_name_or_number} (${ward.ward_incharge}) to ${incident.tracking_code}.`)
    } catch (err) {
      setFormError(err?.message || 'Could not link ward to issue.')
    }
  }

  return (
    <AdminDashboardLayout
      issueCount={incidents.length}
      workerCount={workerCount}
      wardCount={wards.length}
    >
      <div className="mb-6 flex flex-col justify-between gap-3 border-b border-slate-200 pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-civic-blue">
            Admin Dashboard · Page 3
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-navy-900 sm:text-3xl">
            Ward Info &amp; In-charge Directory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Register and maintain each municipal ward name or number along with its designated Ward
            In-charge.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs font-semibold text-slate-600">
            Source: {dataSource === 'api' ? 'Live Node API' : 'Local Store'}
          </span>
          <Link
            to="/admin"
            className="inline-flex min-h-[42px] shrink-0 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-navy-900 hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to All Citizen Issues
          </Link>
        </div>
      </div>

      {actionMessage && (
        <div
          role="status"
          className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-bold text-emerald-900"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionMessage}</span>
        </div>
      )}

      {formError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs font-semibold text-red-900"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Add / Edit Ward Info Form */}
        <section
          aria-labelledby="ward-form-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <h2
              id="ward-form-heading"
              className="flex items-center gap-2 font-display text-lg font-bold text-navy-900"
            >
              {editingId ? (
                <Pencil className="h-4 w-4 text-civic-blue" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4 text-civic-blue" aria-hidden="true" />
              )}
              {editingId ? 'Edit Ward Info' : 'Add Ward Info'}
            </h2>
            {editingId && (
              <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-bold text-sky-900">
                Editing
              </span>
            )}
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="admin-ward-name"
                  className="block text-xs font-bold text-navy-900"
                >
                  Ward Name / Number <span className="text-red-600">*</span>
                </label>
                <span className="font-mono text-[11px] text-slate-500">
                  {wardNameInput.trim().length}/{WARD_INFO_MAX_LENGTH}
                </span>
              </div>
              <input
                id="admin-ward-name"
                name="ward_name_or_number"
                type="text"
                required
                maxLength={WARD_INFO_MAX_LENGTH}
                value={wardNameInput}
                onChange={(e) => {
                  setWardNameInput(e.target.value)
                  if (fieldErrors.ward_name_or_number) {
                    setFieldErrors((prev) => ({ ...prev, ward_name_or_number: '' }))
                  }
                }}
                aria-invalid={Boolean(fieldErrors.ward_name_or_number)}
                aria-describedby={
                  fieldErrors.ward_name_or_number ? 'admin-ward-name-error' : undefined
                }
                placeholder="e.g., Ward 14 — Central Market"
                className={`mt-1.5 block min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 ${
                  fieldErrors.ward_name_or_number ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              {fieldErrors.ward_name_or_number && (
                <p
                  id="admin-ward-name-error"
                  role="alert"
                  className="mt-1 text-xs font-semibold text-red-700"
                >
                  {fieldErrors.ward_name_or_number}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="admin-ward-incharge"
                  className="block text-xs font-bold text-navy-900"
                >
                  Ward In-charge <span className="text-red-600">*</span>
                </label>
                <span className="font-mono text-[11px] text-slate-500">
                  {wardInchargeInput.trim().length}/{WARD_INFO_MAX_LENGTH}
                </span>
              </div>
              <input
                id="admin-ward-incharge"
                name="ward_incharge"
                type="text"
                required
                maxLength={WARD_INFO_MAX_LENGTH}
                value={wardInchargeInput}
                onChange={(e) => {
                  setWardInchargeInput(e.target.value)
                  if (fieldErrors.ward_incharge) {
                    setFieldErrors((prev) => ({ ...prev, ward_incharge: '' }))
                  }
                }}
                aria-invalid={Boolean(fieldErrors.ward_incharge)}
                aria-describedby={
                  fieldErrors.ward_incharge ? 'admin-ward-incharge-error' : undefined
                }
                placeholder="e.g., Meera Nair"
                className={`mt-1.5 block min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 ${
                  fieldErrors.ward_incharge ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              {fieldErrors.ward_incharge && (
                <p
                  id="admin-ward-incharge-error"
                  role="alert"
                  className="mt-1 text-xs font-semibold text-red-700"
                >
                  {fieldErrors.ward_incharge}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="admin-ward-photo"
                className="block text-xs font-bold text-navy-900"
              >
                Ward In-charge Photo <span className="font-normal text-slate-500">(optional)</span>
              </label>
              <div className="mt-1.5 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                {(photoPreviewUrl || (!removePhoto && existingPhotoUrl)) ? (
                  <img
                    src={photoPreviewUrl || existingPhotoUrl}
                    alt="Ward in-charge preview"
                    className="h-14 w-14 shrink-0 rounded-full border-2 border-navy-900 object-cover"
                  />
                ) : (
                  <span className="inline-flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 bg-white text-slate-400">
                    <Camera className="h-5 w-5" aria-hidden="true" />
                  </span>
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <input
                    ref={fileInputRef}
                    id="admin-ward-photo"
                    name="photo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    className="block w-full text-xs text-slate-600 file:mr-2.5 file:cursor-pointer file:rounded-lg file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-navy-900 hover:file:bg-slate-100"
                  />
                  {(photoPreviewUrl || (!removePhoto && existingPhotoUrl)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoFile(null)
                        setRemovePhoto(true)
                        if (fileInputRef.current) fileInputRef.current.value = ''
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-bold text-red-700 hover:underline"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      Remove photo
                    </button>
                  )}
                </div>
              </div>
              {fieldErrors.ward_incharge_photo && (
                <p role="alert" className="mt-1 text-xs font-semibold text-red-700">
                  {fieldErrors.ward_incharge_photo}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
                {saving ? 'Saving...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={resetForm}
                disabled={saving}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Cancel
              </button>
            </div>
          </form>
        </section>

        {/* Right: Saved Ward Info List */}
        <section
          aria-labelledby="ward-list-heading"
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-4">
            <h2
              id="ward-list-heading"
              className="flex items-center gap-2 font-display text-lg font-bold text-navy-900"
            >
              <Building2 className="h-5 w-5 text-civic-blue" aria-hidden="true" />
              Saved Ward Info ({wards.length})
            </h2>
          </div>

          {loading ? (
            <div className="py-10 text-center text-sm text-slate-600">Loading ward info...</div>
          ) : wards.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
              <p className="font-display text-base font-bold text-navy-900">
                No ward info added yet
              </p>
              <p className="mt-1 text-xs text-slate-600">
                Use the form on the left to add a Ward Name / Number and Ward In-charge.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {wards.map((ward) => {
                const isBeingEdited = editingId === ward.id
                const isConfirmingDelete = confirmDeleteId === ward.id
                return (
                  <article
                    key={ward.id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                      isBeingEdited
                        ? 'border-navy-900 bg-sky-50/40 ring-1 ring-navy-900'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {ward.ward_incharge_photo_url ? (
                        <img
                          src={ward.ward_incharge_photo_url}
                          alt={ward.ward_incharge}
                          className="h-12 w-12 shrink-0 rounded-full border-2 border-navy-900 object-cover"
                        />
                      ) : (
                        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-slate-300 bg-white font-display text-sm font-bold text-navy-900">
                          {(ward.ward_incharge || 'W').slice(0, 2).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="break-words font-display text-base font-bold text-navy-900">
                          {ward.ward_name_or_number}
                        </p>
                        <p className="flex items-center gap-1.5 break-words text-xs font-semibold text-slate-700">
                          <UserCheck className="h-3.5 w-3.5 shrink-0 text-civic-blue" aria-hidden="true" />
                          Ward In-charge:{' '}
                          <span className="font-bold text-navy-900">{ward.ward_incharge}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(ward)}
                        disabled={Boolean(deletingId)}
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-navy-900 hover:bg-slate-100 disabled:opacity-50 sm:min-h-[38px]"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>

                      {!isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(ward.id)}
                          disabled={Boolean(deletingId)}
                          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 sm:min-h-[38px]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Delete
                        </button>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDelete(ward)}
                            disabled={deletingId === ward.id}
                            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600 disabled:opacity-50 sm:min-h-[38px]"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            {deletingId === ward.id ? 'Deleting...' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={deletingId === ward.id}
                            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:min-h-[38px]"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {/* Overdue Issue Accountability & Social Share (Below Ward Info) */}
      <section
        aria-labelledby="ward-accountability-heading"
        className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2
              id="ward-accountability-heading"
              className="flex items-center gap-2 font-display text-lg font-bold text-navy-900"
            >
              <Clock className="h-5 w-5 text-amber-600" aria-hidden="true" />
              Overdue Issue Accountability &amp; Social Share
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Unresolved reports pending for 2 or more days automatically surface an accountability
              message naming the responsible Ward In-charge with one-click sharing (X/Twitter,
              Instagram, Facebook, WhatsApp, LinkedIn).
            </p>
          </div>
          <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 font-mono text-xs font-bold text-amber-950">
            {overdueIncidents.length} Overdue
          </span>
        </div>

        {loading ? (
          <div className="py-8 text-center text-sm text-slate-600">
            Checking issue deadlines...
          </div>
        ) : overdueIncidents.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
            <p className="font-display text-sm font-bold text-navy-900">
              No overdue reports right now ({incidents.length} tracked issue
              {incidents.length === 1 ? '' : 's'})
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Any unresolved issue pending for 2+ days will appear here below Ward Info with its
              accountability notice and social share buttons.
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {overdueIncidents.map((inc) => (
              <article
                key={inc.id}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-civic-blue">
                        {inc.tracking_code}
                      </span>
                      <span className="rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-bold text-navy-900">
                        {inc.status}
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-navy-900">
                      {getCategoryLabel(inc.category)}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">{inc.description}</p>
                  </div>

                  {wards.length > 0 && (
                    <div className="w-full sm:w-64">
                      <label
                        htmlFor={`assign-ward-${inc.id}`}
                        className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                      >
                        Assigned Ward In-charge
                      </label>
                      <select
                        id={`assign-ward-${inc.id}`}
                        value={inc.ward_id || ''}
                        onChange={(e) => handleAssignWardToOverdue(inc, e.target.value)}
                        className="mt-1 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-navy-900 sm:min-h-[38px]"
                      >
                        <option value="">
                          {inc.ward_name_or_number
                            ? `${inc.ward_name_or_number} — ${inc.ward_incharge}`
                            : 'Select saved ward...'}
                        </option>
                        {wards.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.ward_name_or_number} — {w.ward_incharge}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <AccountabilityShareSection
                  key={`ward-acc-${inc.id}:${inc.ward_name_or_number || ''}:${inc.ward_incharge || ''}`}
                  incident={inc}
                  getToken={getToken}
                  isClerkMode={isClerkMode}
                />
              </article>
            ))}
          </div>
        )}
      </section>
    </AdminDashboardLayout>
  )
}
