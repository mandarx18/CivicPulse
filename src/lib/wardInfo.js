import { z } from 'zod';

export const WARD_INFO_MAX_LENGTH = 100;

export const wardInfoSchema = z.object({
  ward_id: z.string().uuid().nullable().optional(),
  ward_name_or_number: z
    .string()
    .trim()
    .min(1, 'Ward Name / Number is required')
    .max(WARD_INFO_MAX_LENGTH, `Ward Name / Number must be ${WARD_INFO_MAX_LENGTH} characters or fewer`),
  ward_incharge: z
    .string()
    .trim()
    .min(1, 'Ward In-charge is required')
    .max(WARD_INFO_MAX_LENGTH, `Ward In-charge must be ${WARD_INFO_MAX_LENGTH} characters or fewer`)
});
