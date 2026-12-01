import cron from 'node-cron';
import { config } from '../config.js';
import { supabase } from '../lib/supabase.js';

/**
 * Idempotently flags open issues older than ACCOUNTABILITY_THRESHOLD_DAYS with overdue_since.
 */
export async function flagOverdueIssues({
  now = new Date(),
  thresholdDays = config.ACCOUNTABILITY_THRESHOLD_DAYS,
} = {}) {
  const cutoffIso = new Date(now.getTime() - thresholdDays * 86_400_000).toISOString();
  const flaggedAtIso = now.toISOString();

  const { data, error } = await supabase
    .from('issues')
    .update({ overdue_since: flaggedAtIso })
    .neq('status', 'closed')
    .is('overdue_since', null)
    .lte('created_at', cutoffIso)
    .select('id');

  if (error) {
    throw error;
  }

  return data?.length ?? 0;
}

export function startOverdueCronJob() {
  const runSafely = async () => {
    try {
      const updatedCount = await flagOverdueIssues();
      if (updatedCount > 0) {
        console.log(`[accountability-cron] Flagged ${updatedCount} overdue issue(s).`);
      }
    } catch (error) {
      console.warn('[accountability-cron] Skipped overdue flag run:', error.message);
    }
  };

  // Run once shortly after startup and then daily at midnight UTC/local server time.
  void runSafely();
  return cron.schedule('0 0 * * *', runSafely);
}
