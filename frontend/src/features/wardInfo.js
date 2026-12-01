export const WARD_INFO_MAX_LENGTH = 100

/**
 * Validates and trims Ward Info form fields before persistence.
 */
export function validateWardInfo({ wardNameOrNumber = '', wardIncharge = '' }) {
  const cleanWard = String(wardNameOrNumber ?? '').trim()
  const cleanIncharge = String(wardIncharge ?? '').trim()
  const errors = {}

  if (!cleanWard) {
    errors.ward_name_or_number = 'Ward Name / Number is required.'
  } else if (cleanWard.length > WARD_INFO_MAX_LENGTH) {
    errors.ward_name_or_number = `Ward Name / Number must be ${WARD_INFO_MAX_LENGTH} characters or fewer.`
  }

  if (!cleanIncharge) {
    errors.ward_incharge = 'Ward In-charge is required.'
  } else if (cleanIncharge.length > WARD_INFO_MAX_LENGTH) {
    errors.ward_incharge = `Ward In-charge must be ${WARD_INFO_MAX_LENGTH} characters or fewer.`
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    values: {
      ward_name_or_number: cleanWard,
      ward_incharge: cleanIncharge,
    },
  }
}

export function hasWardInfo(record) {
  return Boolean(record?.ward_name_or_number?.trim() || record?.ward_incharge?.trim())
}
