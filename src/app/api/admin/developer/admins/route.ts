import { NextRequest, NextResponse } from 'next/server';
import { getDeveloperStaffContext } from '@/lib/developer-staff-access';
import { listCrmTeam, CrmValidationError } from '@/lib/crm';
import { CRM_PRIVATE_HEADERS, crmErrorResponse, crmOriginResponse, isTrustedCrmMutation, readCrmInput } from '@/lib/crm-http';
import { isCrmUuid } from '@/lib/crm-policy';
import { enforceMappedRateLimit } from '@/lib/rate-limit';
import { createAccount, deleteAccount } from '@/lib/database-auth';
import { getConfiguredEnvAdmin } from '@/lib/admin-identity';
import { getSupabaseAdmin } from '@/lib/supabase';
import { getPostgresPool, usesPostgres } from '@/lib/postgres';

export const dynamic = 'force-dynamic';

async function handle(req: NextRequest) {
  try {
    const context = await getDeveloperStaffContext(req);
    if (context.response) return context.response;
    const { viewer } = context;
    const reserved = getConfiguredEnvAdmin()?.email;
    const admins = async () => (await listCrmTeam(viewer)).filter(member =>
      member.role === 'admin' && member.userId !== viewer.userId &&
      member.email.toLowerCase() !== reserved && isCrmUuid(member.userId)
    );
    if (req.method === 'GET') return NextResponse.json({ admins: await admins() }, { headers: CRM_PRIVATE_HEADERS });
    if (!isTrustedCrmMutation(req)) return crmOriginResponse();
    const limit = await enforceMappedRateLimit(req, 'adminWrites');
    if (limit.limitedResponse) return limit.limitedResponse;
    const input = await readCrmInput(req, 4096);
    const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || email === reserved) {
      throw new CrmValidationError('Enter an available admin email address.');
    }
    const db = getSupabaseAdmin();
    if (req.method === 'POST') {
      const name = typeof input.name === 'string' ? input.name.trim() : '';
      const password = input.password;
      if (!name || name.length > 100 || typeof password !== 'string' ||
          password.trim().length < 12 || Buffer.byteLength(password) > 72) {
        throw new CrmValidationError('Enter a name and a password of at least 12 characters and at most 72 bytes.');
      }
      const account = await createAccount(email, password, name);
      const id = account.data.user?.id;
      if (!id || account.error) throw new CrmValidationError('Could not create login. Check whether this email is already registered.');
      const { error } = await db.from('admin_users').insert({
        user_id: id, email, display_name: name, role: 'admin', active: true,
      });
      if (error) {
        await deleteAccount(id);
        throw error;
      }
    } else {
      const target = (await admins()).find(member => member.userId === input.userId && member.email === email);
      if (!target) throw new CrmValidationError('Admin not found. Refresh the list.');
      const { data, error } = await db.from('admin_users').delete()
        .eq('user_id', target.userId).eq('role', 'admin').eq('email', email).select('user_id').single();
      if (error || !data) throw new CrmValidationError('Account changed. Refresh the list.');
      // Keep historical CRM references intact while retiring the login and freeing the email.
      if (usesPostgres()) {
        await getPostgresPool().query(
          "update auth.users set deleted_at=now(), encrypted_password='', email=id::text || '@deleted.invalid', updated_at=now() where id=$1",
          [target.userId],
        );
      } else {
        const result = await deleteAccount(target.userId);
        if (result.error) throw result.error;
      }
    }
    return NextResponse.json({ ok: true }, { headers: CRM_PRIVATE_HEADERS });
  } catch (error) { return crmErrorResponse(error); }
}

export { handle as GET, handle as POST, handle as DELETE };
