// Read-only export for a hosting migration. Never imports, seeds or deletes data.
// Keep its output private: it contains customer data and account metadata.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { parseEnv } = require('node:util');

const root = process.cwd();
const output = path.resolve(process.argv[2] || `.tmp/vps-backup-${new Date().toISOString().replace(/[:.]/g, '-')}`);
const manifest = {
  startedAt: new Date().toISOString(),
  complete: false,
  scope: 'All exposed public tables, Auth account metadata, and Storage objects',
  limitations: [
    'REST export is not a transaction-consistent PostgreSQL snapshot; writes may continue during export.',
    'Auth API does not export password hashes, sessions, MFA secrets, or all internal Auth tables.',
    'OpenAPI and repository migrations do not replace a live PostgreSQL schema/roles/functions dump.',
    'Unexposed schemas, cron jobs, Vault, and provider settings require a separate PostgreSQL/provider backup.',
    'Retain the existing Supabase project for deployment; this export alone must not be used to replace it.',
  ],
  tables: {},
  storage: [],
};
let env;
const hash = data => createHash('sha256').update(data).digest('hex');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function saveManifest() {
  await fs.writeFile(path.join(output, 'manifest.json'), JSON.stringify(manifest, null, 2));
}

async function saveJSON(relative, data) {
  const bytes = Buffer.from(JSON.stringify(data));
  const destination = path.join(output, relative);
  await fs.mkdir(path.dirname(destination), { recursive: true });
  await fs.writeFile(destination, bytes);
  return { file: relative, bytes: bytes.length, sha256: hash(bytes) };
}

async function request(endpoint, options = {}, binary = false) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
      const response = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}${endpoint}`, {
        ...options,
        headers: { apikey: key, Authorization: `Bearer ${key}`, ...options.headers },
        signal: AbortSignal.timeout(120000),
      });
      if (!response.ok) {
        const error = new Error(`Backup request failed: HTTP ${response.status} at ${endpoint.split('?')[0]}`);
        error.retryable = response.status === 429 || response.status >= 500;
        throw error;
      }
      const total = Number(response.headers.get('content-range')?.split('/')[1]);
      if (options.method === 'HEAD') return { total };
      const data = binary ? Buffer.from(await response.arrayBuffer()) : await response.json();
      return { data, total };
    } catch (error) {
      if (attempt === 3 || error.retryable === false) throw error;
      await wait(1000 * (attempt + 1));
    }
  }
}

async function exportTable(table, definition) {
  const primaryKey = Object.entries(definition.properties || {})
    .filter(([, value]) => (value.description || '').includes('<pk/>'))
    .map(([name]) => name);
  if (!primaryKey.length) throw new Error(`Cannot export ${table} without a stable primary key`);
  const order = primaryKey.map(name => `${name}.asc`).join(',');
  for (let attempt = 0; attempt < 3; attempt++) {
    const rows = [];
    let expected;
    for (let offset = 0; ; ) {
      const query = new URLSearchParams({ select: '*', order, offset: String(offset), limit: '500' });
      const result = await request(`/rest/v1/${table}?${query}`, { headers: { Prefer: 'count=exact' } });
      if (expected === undefined) expected = result.total;
      if (!Array.isArray(result.data)) throw new Error(`Invalid table response: ${table}`);
      rows.push(...result.data);
      offset += result.data.length;
      if (offset >= expected || result.data.length === 0) break;
    }
    const after = await request(`/rest/v1/${table}?select=${primaryKey[0]}&limit=1`, {
      method: 'HEAD', headers: { Prefer: 'count=exact' },
    });
    const unique = new Set(rows.map(row => JSON.stringify(primaryKey.map(key => row[key])))).size;
    if (rows.length !== expected || rows.length !== after.total || unique !== rows.length) {
      if (attempt < 2) continue;
      throw new Error(`Row count changed or duplicate keys during ${table} export; repeat backup`);
    }
    manifest.tables[table] = {
      rows: rows.length, primaryKey, checkedAt: new Date().toISOString(),
      ...await saveJSON(`tables/${table}.json`, rows),
    };
    await saveManifest();
    console.log(`TABLE ${table}: ${rows.length} rows verified`);
    return;
  }
}

async function exportAuth() {
  const users = [];
  for (let page = 1; ; page++) {
    const { data } = await request(`/auth/v1/admin/users?page=${page}&per_page=500`);
    if (!Array.isArray(data.users)) throw new Error('Invalid Auth users response');
    users.push(...data.users);
    if (data.users.length < 500) break;
  }
  if (new Set(users.map(user => user.id)).size !== users.length) throw new Error('Duplicate Auth accounts');
  manifest.auth = { users: users.length, ...await saveJSON('auth/users.json', users), passwordHashesIncluded: false };
  await saveManifest();
  console.log(`AUTH: ${users.length} account records exported (password hashes excluded by API)`);
}

async function exportStorage() {
  const { data: buckets } = await request('/storage/v1/bucket');
  if (!Array.isArray(buckets)) throw new Error('Invalid Storage bucket response');
  await saveJSON('storage/buckets.json', buckets);
  for (const bucket of buckets) {
    const summary = { bucket: bucket.id, files: 0, bytes: 0, objects: [] };
    manifest.storage.push(summary);
    const pending = [''];
    const objects = [];
    while (pending.length) {
      const prefix = pending.shift();
      for (let offset = 0; ; offset += 500) {
        const { data: entries } = await request(`/storage/v1/object/list/${encodeURIComponent(bucket.id)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prefix, limit: 500, offset, sortBy: { column: 'name', order: 'asc' } }),
        });
        if (!Array.isArray(entries)) throw new Error('Invalid Storage listing');
        for (const entry of entries) {
          const name = prefix ? `${prefix}/${entry.name}` : entry.name;
          if (entry.id == null && entry.metadata == null) pending.push(name);
          else objects.push({ ...entry, name });
        }
        if (entries.length < 500) break;
      }
    }
    let cursor = 0;
    await Promise.all(Array.from({ length: 3 }, async () => {
      while (cursor < objects.length) {
        const object = objects[cursor++];
        const encodedPath = object.name.split('/').map(encodeURIComponent).join('/');
        const { data: bytes } = await request(`/storage/v1/object/authenticated/${encodeURIComponent(bucket.id)}/${encodedPath}`, {}, true);
        const expected = Number(object.metadata?.size);
        if (Number.isFinite(expected) && expected !== bytes.length) throw new Error(`Storage size mismatch in bucket ${bucket.id}`);
        const base = path.resolve(output, 'storage', 'objects');
        const destination = path.resolve(base, bucket.id, ...object.name.split('/'));
        if (!destination.startsWith(base + path.sep)) throw new Error('Unsafe Storage path');
        await fs.mkdir(path.dirname(destination), { recursive: true });
        await fs.writeFile(destination, bytes);
        summary.files++;
        summary.bytes += bytes.length;
        summary.objects.push({ ...object, bytes: bytes.length, sha256: hash(bytes), file: path.relative(output, destination).replaceAll('\\', '/') });
      }
    }));
    summary.objects.sort((a, b) => a.name.localeCompare(b.name));
    await saveManifest();
    console.log(`STORAGE ${bucket.id}: ${summary.files} files, ${summary.bytes} bytes verified`);
  }
}

async function main() {
  if (!output.startsWith(path.resolve(root, '.tmp') + path.sep)) throw new Error('Backup destination must be within ignored .tmp/');
  await fs.mkdir(output, { recursive: true });
  try { await fs.access(path.join(output, 'manifest.json')); throw new Error('Backup destination already contains a manifest; choose a new directory'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  env = {};
  for (const file of ['.env', '.env.local']) Object.assign(env, parseEnv(await fs.readFile(file, 'utf8')));
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY)) throw new Error('Supabase access is missing');
  manifest.projectHost = new URL(env.NEXT_PUBLIC_SUPABASE_URL).host;
  await saveManifest();
  const { data: schema } = await request('/rest/v1/', { headers: { Accept: 'application/openapi+json' } });
  await saveJSON('openapi.json', schema);
  const tables = Object.keys(schema.paths).filter(name => name !== '/' && !name.startsWith('/rpc/')).map(name => name.slice(1)).sort();
  if (!tables.length) throw new Error('No tables discovered');
  for (const table of tables) await exportTable(table, schema.definitions[table]);
  await exportAuth();
  await exportStorage();
  manifest.complete = true;
  manifest.completedAt = new Date().toISOString();
  manifest.totalTables = tables.length;
  manifest.totalRows = Object.values(manifest.tables).reduce((sum, table) => sum + table.rows, 0);
  await saveManifest();
  console.log(JSON.stringify({ complete: true, output, tables: manifest.totalTables, rows: manifest.totalRows, authUsers: manifest.auth.users, storageFiles: manifest.storage.reduce((sum, bucket) => sum + bucket.files, 0) }));
}

main().catch(async error => {
  manifest.error = error.message;
  if (env) await saveManifest().catch(() => {});
  console.error(error.message);
  process.exitCode = 1;
});
