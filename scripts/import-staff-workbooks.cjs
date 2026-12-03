/* Default is a read-only CRM audit. --apply imports the reviewed workbook contacts. */
const fs = require('node:fs');
const path = require('node:path');
const ExcelJS = require('exceljs');
const { createClient } = require('@supabase/supabase-js');
require('@next/env').loadEnvConfig(process.cwd());

const output = path.resolve('artifacts/crm-import-2026-12-03');
const files = [
  { file: 'E:/Anjali.xlsx', owner: 'anjali@spectrapackmachines.com' },
  { file: 'E:/sonali (1).xlsx', owner: 'sonali@spectrapackmachines.com' },
];
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } });

function cellText(value) {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value !== 'object') return String(value).trim();
  if (value.richText) return value.richText.map(part => cellText(part.text)).join('');
  if (value.text != null) return cellText(value.text);
  if (value.result != null) return cellText(value.result);
  if (value.hyperlink) return String(value.hyperlink).replace(/^mailto:/i, '');
  return '';
}
function phoneKey(raw) {
  raw = raw.trim().replace(/^00/, '+');
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 11 && digits[0] === '0') digits = `91${digits.slice(1)}`;
  else if (digits.length === 10 && raw[0] !== '+') digits = `91${digits}`;
  return digits;
}
function contacts(phone, email) {
  const rejected = [];
  const phones = [];
  const cleanedPhone = phone.replace(/\bplus\s*/gi, '+').replace(/\b(?:off|office|mobile|mob|tel)\b\s*:?/gi, ' / ')
    .replace(/(\+\d{1,3})\s*\(0\)/g, '$1');
  for (const part of cleanedPhone.split(/[/,;|\\&\n]+/).map(part => part.trim()).filter(Boolean)) {
    let parts = [part];
    if (part.replace(/\D/g, '').length > 15) parts = part.split(/\s{2,}|\s+(?=\d{10}(?:\s|$))/).filter(Boolean);
    for (const candidate of parts) {
      const digits = phoneKey(candidate);
      if (/^[+\d\s().-]+$/.test(candidate) && digits.length >= 10 && digits.length <= 15) phones.push(`+${digits}`);
      else rejected.push(`Phone needs review: ${candidate}`);
    }
  }
  const emails = [...new Set((email.match(/[^\s<>;,/|:?&#"'()]+@[^\s<>;,/|:?&#"'()]+\.[^\s<>;,/|:?&#"'()]+/g) || [])
    .map(value => value.toLowerCase().replace(/\.$/, '')))];
  if (email && !emails.length) rejected.push(`Email needs review: ${email}`);
  return { phones: [...new Set(phones)], emails, rejected };
}
const master = { name: 4, company: 2, phone: 3, email: 5, location: 6, notes: 7 };
const layouts = {
  'Require client': { start: 2, name: 2, company: 3, phone: 4, machine: 5, location: 6, product: 7, notes: 8 },
  'Master 5': { start: 3, ...master },
  'Email': { start: 2, name: 2, company: 3, phone: 4, machine: 5, location: 6, notes: 7 },
  'India Mart': { start: 5, name: 2, company: 3, location: 4, phone: 5, machine: 6, product: 7, notes: 8 },
  'Quotation': { start: 2, ...master, blocks: true },
  'Purchase order': { start: 3, name: 2, company: 3, location: 4, machine: 5, phone: 6 },
  'Master Data 1': { start: 2, ...master },
  'Master Data 2': { start: 2, ...master },
  'Master 3': { start: 1, ...master },
  'Master 4': { start: 2, name: 4, company: 2, phone: 3, email: 5, machine: 6, location: 8, notes: 9 },
  'sir given number': { start: 4, name: 2, company: 3, location: 4, phone: 5, notes: 6 },
  'Web Site inquiry': { start: 3, name: 2, company: 3, location: 4, phone: 5, notes: 6 },
  'Meeting fix': { start: 3, ...master },
  'india mart': { start: 4, name: 2, company: 3, phone: 4, machine: 5, location: 6, notes: 7, email: 8 },
  'required clint': { start: 5, name: 1, company: 2, phone: 3, machine: 4, location: 5, product: 6, notes: 7, email: 8 },
  'qoutation': { start: 5, name: 2, company: 3, phone: 4, machine: 5, location: 6, notes: 7, email: 8 },
  'PO': { start: 4, name: 2, company: 3, phone: 4, machine: 5, location: 6, notes: 7 },
};

async function workbookRecords(source) {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(source.file);
  const records = [], review = [], sheets = [];
  for (const sheet of workbook.worksheets) {
    const layout = layouts[sheet.name.trim()];
    if (!layout) throw new Error(`Unreviewed worksheet: ${sheet.name}`);
    let count = 0, lastRecord;
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber < layout.start) return;
      const values = [];
      row.eachCell((cell, column) => { values[column] = cellText(cell.value); });
      const nonempty = values.filter(Boolean);
      if (!nonempty.length || (nonempty.length === 1 && (/^\d+$/.test(nonempty[0]) || /^(website|india mart)$/i.test(nonempty[0])))) return;
      const reference = { file: path.basename(source.file), sheet: sheet.name, row: rowNumber };
      const rawNotes = `${reference.file} / ${sheet.name} / row ${rowNumber}\n` + values.map((value, index) => value ? `Column ${index}: ${value}` : '').filter(Boolean).join('\n');
      if (layout.blocks && /^(remarks?|machine|product)$/i.test(values[1] || '')) {
        if (lastRecord) {
          lastRecord.notes.push(rawNotes);
          if (/^machine$/i.test(values[1])) lastRecord.machine ||= values[2] || '';
        } else review.push({ ...reference, reason: 'Orphan quotation note', values });
        return;
      }
      const phone = values[layout.phone] || '', email = values[layout.email] || '';
      const found = contacts(phone, email);
      const name = (values[layout.name] || values[layout.company] || found.phones[0] || found.emails[0] || '').replace(/\s+/g, ' ').trim();
      if (!found.phones.length && !found.emails.length) {
        review.push({ ...reference, name, reason: 'No usable phone or email', values });
        lastRecord = null;
        return;
      }
      if (found.rejected.length) review.push({ ...reference, name, reason: found.rejected.join('; '), importedUsingValidContact: true, values });
      lastRecord = { ...reference, owner: source.owner, name, company: values[layout.company] || '',
        machine: values[layout.machine] || '', phones: found.phones, emails: found.emails,
        notes: [rawNotes], references: [reference] };
      records.push(lastRecord); count++;
    });
    sheets.push({ sheet: sheet.name, contactRows: count });
  }
  return { records, review, sheets };
}
function keys(record) { return [...record.phones.map(phone => `phone:${phoneKey(phone)}`), ...record.emails.map(email => `email:${email}`)]; }
function merge(records) {
  const parent = records.map((_, i) => i), index = new Map();
  const root = i => parent[i] === i ? i : (parent[i] = root(parent[i]));
  records.forEach((record, i) => keys(record).forEach(key => { if (index.has(key)) parent[root(i)] = root(index.get(key)); else index.set(key, i); }));
  const groups = new Map();
  records.forEach((record, i) => { const id = root(i); if (!groups.has(id)) groups.set(id, []); groups.get(id).push(record); });
  return [...groups.values()].map(group => ({
    owner: group[0].owner, name: group.find(r => r.name && !/^[+\d\s]+$/.test(r.name))?.name || group[0].name,
    company: group.find(r => r.company)?.company || '', machine: [...new Set(group.map(r => r.machine).filter(Boolean))].join('; '),
    phones: [...new Set(group.flatMap(r => r.phones))], emails: [...new Set(group.flatMap(r => r.emails))],
    notes: group.flatMap(r => r.notes), references: group.flatMap(r => r.references),
  }));
}
async function allLeads() {
  const rows = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.from('leads').select('*').order('id').range(offset, offset + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}
function existingKeys(lead) {
  return [lead.phone ? `phone:${phoneKey(lead.phone)}` : '', lead.email ? `email:${lead.email.trim().toLowerCase()}` : '', ...(lead.crm_import_keys || [])].filter(Boolean);
}
async function main() {
  fs.mkdirSync(output, { recursive: true });
  const { data: team, error } = await db.from('admin_users').select('user_id,email,display_name,role,active');
  if (error) throw error;
  const actor = team.find(member => member.email === 'dkpandeya12@gmail.com' && member.active && member.role === 'owner');
  if (!actor) throw new Error('Active CRM owner not found');
  const leads = await allLeads(), leadIndex = new Map();
  leads.forEach(lead => existingKeys(lead).forEach(key => { if (!leadIndex.has(key)) leadIndex.set(key, new Set()); leadIndex.get(key).add(lead); }));
  const plans = [];
  for (const source of files) {
    const assignee = team.find(member => member.email === source.owner && member.active);
    if (!assignee) throw new Error(`Active assignee not found: ${source.owner}`);
    const extracted = await workbookRecords(source);
    const records = merge(extracted.records);
    plans.push({ source, assignee, ...extracted, records, rawRows: extracted.records.length });
  }
  const crossKeys = new Map();
  for (const plan of plans) for (const record of plan.records) for (const key of keys(record)) {
    if (!crossKeys.has(key)) crossKeys.set(key, new Set()); crossKeys.get(key).add(record.owner);
  }
  const classify = record => {
    const matches = [...new Set(keys(record).flatMap(key => [...(leadIndex.get(key) || [])]))];
    const crossOwner = keys(record).some(key => crossKeys.get(key).size > 1);
    const owners = [...new Set(matches.map(lead => team.find(m => m.user_id === lead.assigned_to)?.display_name || (lead.assigned_to ? 'Team member' : 'Unassigned')))];
    const status = matches.length > 1 ? 'multiple_crm_matches' : matches.length === 1 && matches[0].assigned_to
      ? 'already_assigned' : crossOwner ? 'cross_file_owner_review' : matches.length ? 'assign_existing' : 'new';
    return { status, owners, matches: matches.map(lead => lead.id), crossOwner };
  };
  for (const plan of plans) {
    plan.records = plan.records.map(record => ({ ...record, audit: classify(record) }));
    plan.summary = { owner: plan.source.owner, rawContactRows: plan.rawRows, uniqueContacts: plan.records.length,
      repeatedRowsMerged: plan.rawRows - plan.records.length, reviewRows: plan.review.length,
      statuses: plan.records.reduce((sum, record) => { sum[record.audit.status] = (sum[record.audit.status] || 0) + 1; return sum; }, {}), sheets: plan.sheets };
  }
  // User confirmed that shared contacts must stay unassigned for review.
  const sharedRecords = merge(plans.flatMap(plan => plan.records.filter(record => record.audit.status === 'cross_file_owner_review')))
    .map(record => ({ ...record, owner: 'Unassigned shared contacts', audit: { ...classify(record), status: 'shared_unassigned' } }));
  plans.push({ source: { owner: 'Unassigned shared contacts' }, assignee: { user_id: null }, records: sharedRecords,
    review: [], summary: { owner: 'Unassigned shared contacts', uniqueContacts: sharedRecords.length } });
  fs.writeFileSync(path.join(output, 'audit.json'), JSON.stringify(plans, null, 2));
  console.log(JSON.stringify(plans.map(plan => plan.summary), null, 2));
  if (!process.argv.includes('--apply')) return;
  if (!fs.existsSync(path.join(output, 'audit-initial.json'))) fs.writeFileSync(path.join(output, 'audit-initial.json'), JSON.stringify(plans, null, 2));
  const backupFile = path.join(output, 'leads-before.json');
  if (!fs.existsSync(backupFile)) fs.writeFileSync(backupFile, JSON.stringify(leads, null, 2));
  const results = [];
  for (const plan of plans) {
    const eligible = plan.records.filter(record => !['multiple_crm_matches', 'cross_file_owner_review'].includes(record.audit.status));
    for (let offset = 0; offset < eligible.length; offset += 100) {
      const batch = eligible.slice(offset, offset + 100);
      const rows = batch.map(record => ({ name: record.name.slice(0, 200), phone: record.phones[0] || '', email: record.emails[0] || '',
        company: record.company.slice(0, 200), machine_interest: record.machine.slice(0, 200),
        message: record.notes.join('\n\n'), contact_keys: keys(record) }));
      const { data, error } = await db.rpc('crm_import_leads', { p_rows: rows, p_actor_id: actor.user_id,
        p_actor_name: actor.display_name, p_actor_email: actor.email, p_owner_access: true, p_assignee_id: plan.assignee.user_id });
      if (error) throw error;
      results.push({ owner: plan.source.owner, offset, ...data, references: batch.map(record => record.references) });
      fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify(results, null, 2));
      console.log(JSON.stringify({ owner: plan.source.owner, offset, imported: data.imported, assigned: data.assigned, skipped: data.skipped }));
    }
  }
  const after = await allLeads();
  fs.writeFileSync(path.join(output, 'leads-after.json'), JSON.stringify(after, null, 2));
  const afterIndex = new Map();
  after.forEach(lead => existingKeys(lead).forEach(key => { if (!afterIndex.has(key)) afterIndex.set(key, new Set()); afterIndex.get(key).add(lead); }));
  const failures = [];
  for (const plan of plans) for (const record of plan.records.filter(record => !['multiple_crm_matches', 'cross_file_owner_review'].includes(record.audit.status))) {
    const matches = [...new Set(keys(record).flatMap(key => [...(afterIndex.get(key) || [])]))];
    if (matches.length !== 1) failures.push({ owner: plan.source.owner, name: record.name, reason: `Expected one CRM lead, found ${matches.length}` });
    else if (record.audit.status !== 'already_assigned' && matches[0].assigned_to !== plan.assignee.user_id) failures.push({ owner: plan.source.owner, name: record.name, reason: 'Unexpected assignee' });
  }
  for (const before of leads) {
    const saved = after.find(lead => lead.id === before.id);
    if (before.assigned_to && saved?.assigned_to !== before.assigned_to) failures.push({ id: before.id, reason: 'Existing owner changed' });
    if (['name', 'phone', 'email', 'company', 'machine_interest', 'message', 'status', 'priority'].some(field => saved?.[field] !== before[field])) failures.push({ id: before.id, reason: 'Existing lead content changed' });
  }
  const summary = { before: leads.length, after: after.length, owners: plans.map(plan => ({ ...plan.summary,
    imported: results.filter(r => r.owner === plan.source.owner).reduce((n, r) => n + r.imported, 0),
    assigned: results.filter(r => r.owner === plan.source.owner).reduce((n, r) => n + r.assigned, 0),
    skipped: results.filter(r => r.owner === plan.source.owner).reduce((n, r) => n + r.skipped, 0),
  })), failures };
  fs.writeFileSync(path.join(output, 'verification.json'), JSON.stringify(summary, null, 2));
  console.log(JSON.stringify({ verification: summary }, null, 2));
  if (failures.length) throw new Error('Import verification needs review; see verification.json');
}
main().catch(error => { console.error(error.message || 'Workbook import failed'); process.exitCode = 1; });
