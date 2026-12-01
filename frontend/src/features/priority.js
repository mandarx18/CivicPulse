/**
 * Deterministic 40:30:30 priority formula from 05_AI_Engine_PRD.md.
 * Rule-based decision system — not ML probability.
 */
export function computePriorityBreakdown(severity, reporters, days) {
  const clampedSeverity = Math.min(Math.max(Number(severity) || 1, 1), 5)
  const clampedReporters = Math.max(Number(reporters) || 0, 0)
  const clampedDays = Math.max(Number(days) || 0, 0)

  const severityPoints = (40 * clampedSeverity) / 5
  const reporterPoints = 30 * Math.min(clampedReporters / 10, 1)
  const agingPoints = 30 * Math.min(clampedDays / 14, 1)
  const total = Math.round((severityPoints + reporterPoints + agingPoints) * 10) / 10

  let tier = 'Normal'
  if (total >= 75) {
    tier = 'Critical'
  } else if (total >= 50) {
    tier = 'High'
  }

  return {
    total,
    tier,
    severityPoints: Math.round(severityPoints * 10) / 10,
    reporterPoints: Math.round(reporterPoints * 10) / 10,
    agingPoints: Math.round(agingPoints * 10) / 10,
  }
}

export const SEVERITY_RUBRIC = {
  1: 'Minor issue',
  2: 'Localized nuisance',
  3: 'Meaningful obstruction',
  4: 'Major health / safety concern',
  5: 'Immediate hazard (override eligible)',
}

export const ISSUE_CATEGORIES = [
  {
    id: 'pothole',
    label: 'Pothole & Road Damage',
    defaultSeverity: 3,
    department: 'Roads & Traffic Engineering',
    description: 'Surface craters, broken asphalt, and hazardous commuter depressions.',
  },
  {
    id: 'overflowing_bin',
    label: 'Overflowing Garbage Bin',
    defaultSeverity: 3,
    department: 'Solid Waste Management',
    description: 'Public receptacles spilling onto footpaths, attracting pests and odor.',
  },
  {
    id: 'illegal_dumping',
    label: 'Illegal Dumping',
    defaultSeverity: 3,
    department: 'Sanitation Enforcement',
    description: 'Unpermitted construction debris, bulk waste, or roadside dumping.',
  },
  {
    id: 'waterlogging',
    label: 'Waterlogging & Drainage',
    defaultSeverity: 3,
    department: 'Stormwater & Drainage',
    description: 'Blocked drains and standing water creating traffic and health risks.',
  },
  {
    id: 'streetlight',
    label: 'Streetlight Failure',
    defaultSeverity: 2,
    department: 'Electrical Maintenance',
    description: 'Broken or unsafe public lighting affecting roads and footpaths.',
  },
  {
    id: 'road_damage',
    label: 'Other Road Damage',
    defaultSeverity: 3,
    department: 'Roads & Traffic Engineering',
    description: 'Damaged road surfaces, curbs, dividers, or roadside infrastructure.',
  },
  {
    id: 'sewage',
    label: 'Sewage Overflow',
    defaultSeverity: 4,
    department: 'Sewerage Operations',
    description: 'Open sewage, blocked sewer lines, or wastewater overflowing publicly.',
  },
]

export const STATE_MACHINE_STEPS = [
  'Reported',
  'Assigned',
  'In Progress',
  'Verification Pending',
  'Resolved',
]
