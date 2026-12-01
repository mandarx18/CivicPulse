import { config } from '../config.js';
import { enrichIssueAccountability } from '../lib/accountability.js';
import { supabase } from '../lib/supabase.js';

/**
 * Resolves optional ward joins via ward_id and enriches issues with server-computed
 * isOverdue, daysPending, overdueSince, accountabilityShareCount, and templates.
 */
export async function hydrateIssuesAccountability(issues) {
  const list = Array.isArray(issues) ? issues : [];
  const wardIds = [...new Set(list.map((item) => item?.ward_id).filter(Boolean))];
  const wardsById = new Map();

  if (wardIds.length > 0) {
    const { data, error } = await supabase
      .from('wards')
      .select('id, ward_name_or_number, incharge_name, incharge_designation')
      .in('id', wardIds);

    if (!error && Array.isArray(data)) {
      for (const ward of data) {
        wardsById.set(ward.id, ward);
      }
    }
  }

  return list.map((issue) => {
    if (!issue) return issue;
    const ward = issue.ward_id ? wardsById.get(issue.ward_id) || null : null;
    const enriched = enrichIssueAccountability(
      { ...issue, ward },
      { thresholdDays: config.ACCOUNTABILITY_THRESHOLD_DAYS }
    );
    return {
      ...issue,
      ...enriched,
    };
  });
}

export async function hydrateIssueAccountability(issue) {
  if (!issue) return issue;
  const [hydrated] = await hydrateIssuesAccountability([issue]);
  return hydrated;
}
