import 'server-only';
import { compare, hash, hashSync } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { createSupabasePublicClient, getSupabaseAdmin } from './supabase';
import { getPostgresPool, usesPostgres } from './postgres';

type AccountRow = {
  id: string;
  email: string;
  encrypted_password: string;
  raw_user_meta_data: Record<string, unknown> | null;
  email_confirmed_at: Date | null;
  banned_until: Date | null;
  deleted_at: Date | null;
};

const accountUser = (row: AccountRow) => ({
  id: row.id,
  email: row.email,
  user_metadata: row.raw_user_meta_data || {},
});
let dummyHash: string | undefined;

export async function authenticateAccount(email: string, password: string) {
  if (!usesPostgres()) {
    return createSupabasePublicClient().auth.signInWithPassword({ email, password });
  }
  const { rows } = await getPostgresPool().query<AccountRow>(
    'select id,email,encrypted_password,raw_user_meta_data,email_confirmed_at,banned_until,deleted_at from auth.users where lower(email) = lower($1) limit 1',
    [email],
  );
  const row = rows[0];
  dummyHash ||= hashSync(randomUUID(), 12);
  const validHash = row?.encrypted_password && /^\$2[aby]\$/.test(row.encrypted_password);
  const passwordMatches = await compare(password, validHash ? row.encrypted_password : dummyHash);
  if (!row || !validHash || !passwordMatches || !row.email_confirmed_at || row.deleted_at ||
      (row.banned_until && new Date(row.banned_until).getTime() > Date.now())) {
    return { data: { user: null }, error: { message: 'Invalid login credentials.' } };
  }
  await getPostgresPool().query('update auth.users set last_sign_in_at = now() where id = $1', [row.id]);
  return { data: { user: accountUser(row) }, error: null };
}

export async function createAccount(email: string, password: string, displayName: string) {
  if (!usesPostgres()) {
    return getSupabaseAdmin().auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: { full_name: displayName },
    });
  }
  try {
    const passwordHash = await hash(password, 12);
    const { rows } = await getPostgresPool().query<AccountRow>(
      `insert into auth.users (id,email,encrypted_password,raw_user_meta_data,email_confirmed_at)
       values ($1,lower($2),$3,$4::jsonb,now())
       returning id,email,raw_user_meta_data`,
      [randomUUID(), email, passwordHash, JSON.stringify({ full_name: displayName })],
    );
    return { data: { user: accountUser(rows[0]) }, error: null };
  } catch (error) {
    const code = (error as { code?: string }).code;
    return { data: { user: null }, error: { message: code === '23505' ? 'An account with this email already exists.' : 'Could not create the employee login.' } };
  }
}

export async function deleteAccount(userId: string) {
  if (!usesPostgres()) return getSupabaseAdmin().auth.admin.deleteUser(userId);
  await getPostgresPool().query('delete from auth.users where id = $1', [userId]);
  return { error: null };
}

export async function changeAccountPassword(userId: string, password: string) {
  if (!usesPostgres()) return getSupabaseAdmin().auth.admin.updateUserById(userId, { password });
  const passwordHash = await hash(password, 12);
  const result = await getPostgresPool().query(
    'update auth.users set encrypted_password = $1, updated_at = now() where id = $2 and deleted_at is null',
    [passwordHash, userId],
  );
  return { error: result.rowCount === 1 ? null : { message: 'Employee login not found.' } };
}
