import { supabase, unwrap } from '../lib/supabase.js';

export async function syncUser(auth) {
  const row = {
    id: auth.userId,
    clerk_user_id: auth.userId,
    role: auth.role,
    name: auth.metadata.name ?? null,
    ward: auth.metadata.ward ?? null,
    phone: auth.metadata.phone ?? null
  };
  return unwrap(await supabase.from('users').upsert(row, { onConflict: 'clerk_user_id' }).select().single(), 'Could not sync user');
}

export async function syncClerkUser(clerkUser) {
  const metadata = clerkUser.public_metadata ?? {};
  const name = [clerkUser.first_name, clerkUser.last_name].filter(Boolean).join(' ') || metadata.name || null;
  const row = {
    id: clerkUser.id,
    clerk_user_id: clerkUser.id,
    role: metadata.role,
    name,
    ward: metadata.ward ?? null,
    phone: clerkUser.phone_numbers?.find((item) => item.id === clerkUser.primary_phone_number_id)?.phone_number ?? metadata.phone ?? null
  };
  return unwrap(await supabase.from('users').upsert(row, { onConflict: 'clerk_user_id' }).select().single(), 'Could not sync Clerk user');
}

