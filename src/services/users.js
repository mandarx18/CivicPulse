import { supabase, unwrap } from '../lib/supabase.js';

function resolveDisplayName(clerkUser, metadata = {}) {
  const fullName = [clerkUser?.first_name, clerkUser?.last_name].filter(Boolean).join(' ').trim();
  const primaryEmail =
    clerkUser?.email_addresses?.find((item) => item.id === clerkUser.primary_email_address_id)?.email_address ??
    clerkUser?.email_addresses?.[0]?.email_address ??
    null;

  return (
    fullName ||
    metadata.name ||
    clerkUser?.username ||
    (primaryEmail ? primaryEmail.split('@')[0] : null) ||
    'Civic User'
  );
}

export async function syncUser(auth) {
  const row = {
    id: auth.userId,
    clerk_user_id: auth.userId,
    role: auth.role,
    name: auth.name || auth.metadata?.name || 'Civic User',
    ward: auth.metadata?.ward ?? null,
    phone: auth.phone ?? auth.metadata?.phone ?? null
  };
  return unwrap(await supabase.from('users').upsert(row, { onConflict: 'clerk_user_id' }).select().single(), 'Could not sync user');
}

export async function syncClerkUser(clerkUser) {
  const metadata = clerkUser.public_metadata ?? {};
  const row = {
    id: clerkUser.id,
    clerk_user_id: clerkUser.id,
    role: metadata.role,
    name: resolveDisplayName(clerkUser, metadata),
    ward: metadata.ward ?? null,
    phone: clerkUser.phone_numbers?.find((item) => item.id === clerkUser.primary_phone_number_id)?.phone_number ?? metadata.phone ?? null
  };
  return unwrap(await supabase.from('users').upsert(row, { onConflict: 'clerk_user_id' }).select().single(), 'Could not sync Clerk user');
}
