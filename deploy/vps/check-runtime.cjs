// Read-only deployment checks. No passwords, tokens or CRM records are logged.
const {encode} = require('next-auth/jwt');
const origin = 'https://spectrapackmachines.com';

(async () => {
  const ownerId = process.env.DEVELOPER_OWNER_USER_ID || '';
  const secret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (!/^[a-f0-9-]{36}$/i.test(ownerId) || !secret) throw new Error('Deployment identity configuration missing');
  const target = new URL('/admin_users', process.env.POSTGREST_URL);
  target.searchParams.set('select','user_id,email,role,active');
  target.searchParams.set('user_id',`eq.${ownerId}`);
  const ownerResponse = await fetch(target,{headers:{Authorization:`Bearer ${process.env.POSTGREST_SERVICE_TOKEN}`},signal:AbortSignal.timeout(15000)});
  if (!ownerResponse.ok) throw new Error('Private database API health failed');
  const [owner] = await ownerResponse.json();
  if (!owner?.active || owner.role !== 'owner') throw new Error('Deployment owner identity unavailable');
  const token = await encode({secret,maxAge:60,token:{id:ownerId,email:owner.email,role:owner.role}});
  const checks = [];
  for (const route of ['/api/products','/api/crm?mode=alerts&offset=0','/api/crm/revision','/api/crm?offset=0']) {
    const response = await fetch(`http://127.0.0.1:3000${route}`, {
      headers:{Host:'spectrapackmachines.com','X-Forwarded-Host':'spectrapackmachines.com','X-Forwarded-Proto':'https',Cookie:`__Secure-next-auth.session-token=${token}`},
      redirect:'error',signal:AbortSignal.timeout(30000),
    });
    if (!response.ok) throw new Error(`Application contract health failed (${route}: ${response.status})`);
    const body = await response.json();
    const valid = route === '/api/products' ? Array.isArray(body)
      : route === '/api/crm/revision' ? body.userId === ownerId && /^[a-f0-9]{64}$/.test(body.revision || '')
      : body.viewer?.userId === ownerId && Array.isArray(body.leads);
    if (!valid) throw new Error(`Application contract response invalid (${route})`);
    checks.push({route,status:response.status});
  }
  console.log(JSON.stringify({runtimeChecksPassed:true,origin,checks}));
})().catch(error => {console.error(error.message);process.exitCode=1;});
