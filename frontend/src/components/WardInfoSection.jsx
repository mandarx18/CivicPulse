import { useState } from 'react'
import { Building2, Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import { WARD_INFO_MAX_LENGTH, hasWardInfo, validateWardInfo } from '../features/wardInfo'

/**
 * Displays and optionally edits/deletes Ward Name / Number and Ward In-charge for an issue.
 */
export function WardInfoSection({
  wardNameOrNumber = null,
  wardIncharge = null,
  wardInchargePhotoUrl = null,
  wardId = null,
  savedWards = [],
  editable = false,
  onSave,
  onDelete,
}) {
  const savedExists = hasWardInfo({
    ward_name_or_number: wardNameOrNumber,
    ward_incharge: wardIncharge,
  })

  const [isEditing, setIsEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [selectedWardId, setSelectedWardId] = useState(wardId || '')
  const [wardInput, setWardInput] = useState(wardNameOrNumber || '')
  const [inchargeInput, setInchargeInput] = useState(wardIncharge || '')
  const [fieldErrors, setFieldErrors] = useState({})
  const [submitError, setSubmitError] = useState('')
  const [busy, setBusy] = useState(false)

  const openForm = () => {
    setSelectedWardId(wardId || '')
    setWardInput(wardNameOrNumber || '')
    setInchargeInput(wardIncharge || '')
    setFieldErrors({})
    setSubmitError('')
    setConfirmingDelete(false)
    setIsEditing(true)
  }

  const handleCancel = () => {
    setSelectedWardId(wardId || '')
    setWardInput(wardNameOrNumber || '')
    setInchargeInput(wardIncharge || '')
    setFieldErrors({})
    setSubmitError('')
    setIsEditing(false)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (busy || !onSave) return

    const { valid, errors, values } = validateWardInfo({
      wardNameOrNumber: wardInput,
      wardIncharge: inchargeInput,
    })
    if (!valid) {
      setFieldErrors(errors)
      return
    }

    setBusy(true)
    setSubmitError('')
    try {
      await onSave({
        ...values,
        ward_id: selectedWardId || null,
        isEdit: savedExists,
      })
      setIsEditing(false)
    } catch (error) {
      setSubmitError(error?.message || 'Could not save ward info. Please retry.')
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (busy || !onDelete) return
    setBusy(true)
    setSubmitError('')
    try {
      await onDelete()
      setConfirmingDelete(false)
      setIsEditing(false)
    } catch (error) {
      setSubmitError(error?.message || 'Could not delete ward info. Please retry.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section
      aria-labelledby="ward-info-heading"
      className="mt-5 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3
          id="ward-info-heading"
          className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-navy-900"
        >
          <Building2 className="h-4 w-4 text-civic-blue" aria-hidden="true" />
          Ward Info
        </h3>

        {editable && !isEditing && (
          <div className="flex flex-wrap items-center gap-2">
            {savedExists ? (
              <>
                <button
                  type="button"
                  onClick={openForm}
                  disabled={busy}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-navy-900 hover:bg-slate-100 disabled:opacity-50 sm:min-h-[38px]"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>
                {!confirmingDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    disabled={busy}
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50 sm:min-h-[38px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Delete
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleDelete}
                      disabled={busy}
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-600 disabled:opacity-50 sm:min-h-[38px]"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {busy ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(false)}
                      disabled={busy}
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:min-h-[38px]"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={openForm}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg bg-navy-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-navy-800 sm:min-h-[38px]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add Ward Info
              </button>
            )}
          </div>
        )}
      </div>

      {submitError && (
        <p role="alert" className="mt-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800">
          {submitError}
        </p>
      )}

      {isEditing ? (
        <form onSubmit={handleSubmit} noValidate className="mt-3 space-y-3">
          {savedWards.length > 0 && (
            <div>
              <label
                htmlFor="saved-ward-preset"
                className="block text-xs font-semibold text-slate-700"
              >
                Select from Saved Ward Info (optional)
              </label>
              <select
                id="saved-ward-preset"
                value={selectedWardId}
                onChange={(e) => {
                  const chosenId = e.target.value
                  setSelectedWardId(chosenId)
                  const match = savedWards.find((w) => w.id === chosenId)
                  if (match) {
                    setWardInput(match.ward_name_or_number || '')
                    setInchargeInput(match.ward_incharge || '')
                    setFieldErrors({})
                  }
                }}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-navy-900"
              >
                <option value="">Custom entry...</option>
                {savedWards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.ward_name_or_number} — {w.ward_incharge}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="ward-name-or-number"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Ward Name / Number <span className="text-red-600">*</span>
                </label>
                <span className="font-mono text-[10px] text-slate-500">
                  {wardInput.trim().length}/{WARD_INFO_MAX_LENGTH}
                </span>
              </div>
              <input
                id="ward-name-or-number"
                name="ward_name_or_number"
                type="text"
                required
                maxLength={WARD_INFO_MAX_LENGTH}
                value={wardInput}
                onChange={(e) => {
                  setWardInput(e.target.value)
                  if (fieldErrors.ward_name_or_number) {
                    setFieldErrors((prev) => ({ ...prev, ward_name_or_number: '' }))
                  }
                }}
                aria-invalid={Boolean(fieldErrors.ward_name_or_number)}
                aria-describedby={
                  fieldErrors.ward_name_or_number ? 'ward-name-error' : undefined
                }
                placeholder="e.g., Ward 14 — Central Market"
                className={`mt-1 min-h-[40px] w-full rounded-lg border bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 ${
                  fieldErrors.ward_name_or_number ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              {fieldErrors.ward_name_or_number && (
                <p id="ward-name-error" role="alert" className="mt-1 text-[11px] font-semibold text-red-700">
                  {fieldErrors.ward_name_or_number}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="ward-incharge"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Ward In-charge <span className="text-red-600">*</span>
                </label>
                <span className="font-mono text-[10px] text-slate-500">
                  {inchargeInput.trim().length}/{WARD_INFO_MAX_LENGTH}
                </span>
              </div>
              <input
                id="ward-incharge"
                name="ward_incharge"
                type="text"
                required
                maxLength={WARD_INFO_MAX_LENGTH}
                value={inchargeInput}
                onChange={(e) => {
                  setInchargeInput(e.target.value)
                  if (fieldErrors.ward_incharge) {
                    setFieldErrors((prev) => ({ ...prev, ward_incharge: '' }))
                  }
                }}
                aria-invalid={Boolean(fieldErrors.ward_incharge)}
                aria-describedby={fieldErrors.ward_incharge ? 'ward-incharge-error' : undefined}
                placeholder="e.g., Meera Nair"
                className={`mt-1 min-h-[40px] w-full rounded-lg border bg-white px-3 text-xs text-slate-900 placeholder:text-slate-400 ${
                  fieldErrors.ward_incharge ? 'border-red-500' : 'border-slate-300'
                }`}
              />
              {fieldErrors.ward_incharge && (
                <p id="ward-incharge-error" role="alert" className="mt-1 text-[11px] font-semibold text-red-700">
                  {fieldErrors.ward_incharge}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-navy-800 disabled:opacity-60 sm:min-h-[40px]"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              {busy ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={handleCancel}
              disabled={busy}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60 sm:min-h-[40px]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              Cancel
            </button>
          </div>
        </form>
      ) : savedExists ? (
        <dl className="mt-3 grid gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:grid-cols-2">
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Ward Name / Number
            </dt>
            <dd className="mt-0.5 break-words text-xs font-bold text-navy-900">
              {wardNameOrNumber}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Ward In-charge
            </dt>
            <dd className="mt-1 flex items-center gap-2 break-words text-xs font-bold text-navy-900">
              {wardInchargePhotoUrl && (
                <img
                  src={wardInchargePhotoUrl}
                  alt={wardIncharge || 'Ward In-charge'}
                  className="h-7 w-7 shrink-0 rounded-full border border-slate-300 object-cover"
                />
              )}
              <span>{wardIncharge}</span>
            </dd>
          </div>
        </dl>
      ) : (
        <p className="mt-2 text-xs text-slate-600">
          {editable
            ? 'No ward info added yet. Click Add Ward Info to assign a ward and in-charge.'
            : 'Ward info not assigned yet.'}
        </p>
      )}
    </section>
  )
}
