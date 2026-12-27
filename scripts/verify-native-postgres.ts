// Run against a private staged VPS before cutover. Fixtures are removed afterwards.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { authenticateAccount, changeAccountPassword, createAccount, deleteAccount } from '../src/lib/database-auth';
import { getAdminUserByUserId } from '../src/lib/admin-users';
import { getPostgresPool, usesPostgres } from '../src/lib/postgres';
import { getSupabaseAdmin, getSupabasePublic } from '../src/lib/supabase';
import { fileStorageBucket, removeStorageObjects, saveStorageObject, usesFileStorage } from '../src/lib/file-storage';

async function main() {
  assert(usesPostgres(), 'This verification requires the native PostgreSQL configuration.');
  assert(usesFileStorage(), 'This verification requires local storage.');
  const db = getSupabaseAdmin();
  const before = await getPostgresPool().query<{ count: string }>('select count(*) from auth.users');
  let userId = '';
  const suffix = randomUUID();
  const objectPath = `general/migration-check-${suffix}.txt`;
  try {
    const anonymous = await getSupabasePublic().from('leads').select('id').limit(1);
    assert(anonymous.error, 'Anonymous queries must not read private leads.');
    const leads = await db.from('leads').select('id', { count: 'exact', head: true });
    assert.ifError(leads.error);
    assert((leads.count || 0) > 0, 'Migrated leads must be present.');

    const email = `migration-check-${suffix}@invalid.example`;
    const password = randomBytes(24).toString('hex');
    const created = await createAccount(email, password, 'Migration verification');
    assert.ifError(created.error);
    assert(created.data.user);
    userId = created.data.user.id;
    const added = await db.from('admin_users').insert({ user_id: userId, email, display_name: 'Migration verification', role: 'staff', active: false });
    assert.ifError(added.error);
    assert.equal(await getAdminUserByUserId(userId), null, 'Inactive accounts must not get CRM access.');
    assert.equal((await authenticateAccount(email, 'incorrect-password')).data.user, null);
    assert.equal((await authenticateAccount(email.toUpperCase(), password)).data.user?.id, userId);
    const duplicate = await createAccount(email, password, 'Duplicate');
    assert(duplicate.error, 'Duplicate accounts must be rejected.');

    const activated = await db.from('admin_users').update({ active: true }).eq('user_id', userId);
    assert.ifError(activated.error);
    assert.equal((await getAdminUserByUserId(userId))?.role, 'staff');
    const nextPassword = randomBytes(24).toString('hex');
    assert.ifError((await changeAccountPassword(userId, nextPassword)).error);
    assert.equal((await authenticateAccount(email, password)).data.user, null);
    assert.equal((await authenticateAccount(email, nextPassword)).data.user?.id, userId);
    const deactivated = await db.from('admin_users').update({ active: false }).eq('user_id', userId);
    assert.ifError(deactivated.error);
    assert.equal(await getAdminUserByUserId(userId), null);

    const bytes = Buffer.from(`Storage integrity verification ${suffix}`);
    const url = await saveStorageObject(objectPath, bytes);
    assert(url.startsWith('https://spectrapackmachines.com/media/site-assets/'));
    assert.deepEqual(await readFile(path.join(process.env.STORAGE_PATH!, fileStorageBucket(), objectPath)), bytes);
    await assert.rejects(saveStorageObject('../outside.txt', bytes), /Invalid storage object path/);
    console.log(JSON.stringify({ passed: true, checks: ['private-lead-permissions','migrated-leads-present','inactive-account-denied','wrong-password-denied','native-password-login','duplicate-email-denied','staff-role-preserved','password-change','account-revocation','persistent-storage-integrity','storage-path-traversal-denied'] }));
  } finally {
    await removeStorageObjects([objectPath]);
    if (userId) {
      await deleteAccount(userId);
      const remaining = await db.from('admin_users').select('user_id').eq('user_id', userId);
      assert.ifError(remaining.error);
      assert.equal(remaining.data?.length, 0);
    }
    const after = await getPostgresPool().query<{ count: string }>('select count(*) from auth.users');
    assert.equal(after.rows[0].count, before.rows[0].count, 'Temporary account must be removed.');
    await getPostgresPool().end();
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'PostgreSQL verification failed'); process.exitCode = 1; });
