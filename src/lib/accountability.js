import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MS_PER_DAY = 86_400_000;
const TEMPLATES_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../config/accountability-templates.json'
);

const FALLBACK_TEMPLATES = {
  defaultLanguage: 'en',
  languages: {
    en: {
      label: 'English',
      accountabilityMessage:
        'This issue has been pending for {daysPending} days in {wardName}. {inchargeName}, {inchargeDesignation}, is accountable for resolving it. Citizens deserve timely action.',
      accountabilityMessageNoIncharge:
        'This issue has been pending for {daysPending} days in {wardName}. The designated {inchargeDesignation} is accountable for resolving it. Citizens deserve timely action.',
      socialCaption:
        '{inchargeName} ({wardName}) is responsible for this unresolved issue, pending for {daysPending} days. Please act now. #FixOurWard',
      socialCaptionNoIncharge:
        'This civic issue in {wardName} has been pending for {daysPending} days and needs urgent attention from the {inchargeDesignation}. Please act now. #FixOurWard',
    },
  },
};

let cachedTemplates = null;
let cachedMtimeMs = -1;

function cleanText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t\0]+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function isIssueResolved(status) {
  const normalized = String(status || '').trim().toLowerCase();
  return normalized === 'closed' || normalized === 'resolved';
}

export function computeOverdueStatus(issue, thresholdDays = 2, now = new Date()) {
  const safeThreshold = Number.isFinite(Number(thresholdDays)) && Number(thresholdDays) >= 1
    ? Math.floor(Number(thresholdDays))
    : 2;
  const createdMs = new Date(issue?.created_at).getTime();
  const nowMs = now instanceof Date ? now.getTime() : new Date(now).getTime();

  const daysPending = Number.isFinite(createdMs) && Number.isFinite(nowMs)
    ? Math.max(0, Math.floor((nowMs - createdMs) / MS_PER_DAY))
    : 0;
  const isOverdue = !isIssueResolved(issue?.status) && daysPending >= safeThreshold;

  let overdueSince = issue?.overdue_since ?? null;
  if (!overdueSince && isOverdue && Number.isFinite(createdMs)) {
    overdueSince = new Date(createdMs + safeThreshold * MS_PER_DAY).toISOString();
  }

  return {
    isOverdue,
    daysPending,
    overdueSince,
  };
}

export function resolveWardContext(issue) {
  const wardRecord = issue?.ward && typeof issue.ward === 'object' ? issue.ward : null;
  const wardName =
    cleanText(wardRecord?.ward_name_or_number || issue?.ward_name_or_number) ||
    'the assigned ward';
  const rawIncharge = cleanText(wardRecord?.incharge_name || issue?.ward_incharge);
  const rawDesignation = cleanText(
    wardRecord?.incharge_designation || issue?.incharge_designation
  );

  return {
    wardName,
    hasAssignedIncharge: Boolean(rawIncharge),
    inchargeName: rawIncharge || 'the designated Ward In-charge',
    inchargeDesignation: rawDesignation || 'Ward Officer',
  };
}

export function loadAccountabilityTemplates(templatesPath = TEMPLATES_PATH) {
  try {
    const stat = fs.statSync(templatesPath);
    if (cachedTemplates && cachedMtimeMs === stat.mtimeMs && templatesPath === TEMPLATES_PATH) {
      return cachedTemplates;
    }
    const raw = fs.readFileSync(templatesPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.languages) {
      return FALLBACK_TEMPLATES;
    }
    if (templatesPath === TEMPLATES_PATH) {
      cachedTemplates = parsed;
      cachedMtimeMs = stat.mtimeMs;
    }
    return parsed;
  } catch {
    return FALLBACK_TEMPLATES;
  }
}

export function renderAccountabilityTemplate(template, variables) {
  if (typeof template !== 'string') return '';
  return template.replace(
    /\{(daysPending|wardName|inchargeName|inchargeDesignation)\}/g,
    (_, key) => cleanText(String(variables?.[key] ?? ''))
  );
}

export function enrichIssueAccountability(issue, { thresholdDays = 2, now = new Date(), templatesPath } = {}) {
  const { isOverdue, daysPending, overdueSince } = computeOverdueStatus(issue, thresholdDays, now);
  const accountabilityShareCount = Math.max(0, Number(issue?.accountability_share_count || 0) || 0);

  if (!isOverdue) {
    return {
      isOverdue: false,
      daysPending,
      overdueSince: issue?.overdue_since ?? null,
      accountabilityShareCount,
      accountability: null,
    };
  }

  const wardContext = resolveWardContext(issue);
  const configTemplates = loadAccountabilityTemplates(templatesPath);
  const vars = {
    daysPending: String(daysPending),
    wardName: wardContext.wardName,
    inchargeName: wardContext.inchargeName,
    inchargeDesignation: wardContext.inchargeDesignation,
  };

  const renderedLanguages = {};
  for (const [langCode, entry] of Object.entries(configTemplates.languages || {})) {
    const messageTemplate = wardContext.hasAssignedIncharge
      ? entry.accountabilityMessage
      : (entry.accountabilityMessageNoIncharge || entry.accountabilityMessage);
    const captionTemplate = wardContext.hasAssignedIncharge
      ? entry.socialCaption
      : (entry.socialCaptionNoIncharge || entry.socialCaption);

    renderedLanguages[langCode] = {
      label: cleanText(entry.label || langCode),
      message: renderAccountabilityTemplate(messageTemplate, vars),
      socialCaption: renderAccountabilityTemplate(captionTemplate, vars),
    };
  }

  const defaultLang = configTemplates.defaultLanguage && renderedLanguages[configTemplates.defaultLanguage]
    ? configTemplates.defaultLanguage
    : Object.keys(renderedLanguages)[0] || 'en';

  return {
    isOverdue: true,
    daysPending,
    overdueSince,
    accountabilityShareCount,
    accountability: {
      defaultLanguage: defaultLang,
      wardName: wardContext.wardName,
      inchargeName: wardContext.hasAssignedIncharge ? wardContext.inchargeName : null,
      inchargeDesignation: wardContext.inchargeDesignation,
      languages: renderedLanguages,
    },
  };
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\//g, '&#x2F;');
}

export function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeUrl(value) {
  const cleaned = String(value ?? '').replace(/[\r\n\0]/g, '').trim();
  if (!cleaned) return '';
  if (cleaned.startsWith('/') && !cleaned.startsWith('//')) return cleaned;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // Reject non-HTTP(S) schemes such as javascript: or data:
  }
  return '';
}

export function isSocialCrawler(userAgent) {
  const ua = String(userAgent || '');
  return /facebookexternalhit|Facebot|Twitterbot|WhatsApp|LinkedInBot|Slackbot|Discordbot|TelegramBot|Pinterest|Googlebot|bingbot|Applebot|Embedly|vkShare|Quora Link Preview|ia_archiver|curl|wget/i.test(ua);
}

export function renderShareIssueHtml({
  title,
  description,
  shareUrl,
  imageUrl,
  redirectUrl,
  isBot = false,
}) {
  const safeTitle = escapeHtml(cleanText(title) || 'CivicPulse Issue Accountability');
  const safeDescription = escapeHtml(cleanText(description) || 'Unresolved civic issue report on CivicPulse AI.');
  const safeShareUrl = escapeAttr(sanitizeUrl(shareUrl));
  const safeImageUrl = escapeAttr(sanitizeUrl(imageUrl));
  const safeRedirectUrl = escapeAttr(sanitizeUrl(redirectUrl) || '/');

  const imageMetaTags = safeImageUrl
    ? `
    <meta property="og:image" content="${safeImageUrl}" />
    <meta name="twitter:image" content="${safeImageUrl}" />`
    : '';

  const redirectMetaTag = !isBot && safeRedirectUrl
    ? `\n    <meta http-equiv="refresh" content="0;url=${safeRedirectUrl}" />`
    : '';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDescription}" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="CivicPulse AI" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDescription}" />
    <meta property="og:url" content="${safeShareUrl}" />${imageMetaTags}
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDescription}" />${redirectMetaTag}
  </head>
  <body style="font-family:system-ui,-apple-system,sans-serif;padding:2rem;background:#f8fafc;color:#0f172a;">
    <main style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:1.5rem;">
      <h1 style="font-size:1.25rem;margin:0 0 0.75rem;">${safeTitle}</h1>
      <p style="font-size:0.95rem;line-height:1.5;color:#334155;margin:0 0 1rem;">${safeDescription}</p>
      <a href="${safeRedirectUrl}" style="display:inline-block;padding:0.625rem 1rem;background:#0f172a;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;font-size:0.875rem;">View Issue on CivicPulse</a>
    </main>
  </body>
</html>`;
}
