'use client';

import { useMemo, useRef, useState } from 'react';
import { Upload, X, Download } from 'lucide-react';
import { IMPORT_FIELDS, IMPORT_LIMIT, IMPORT_STATUS_LABELS, importCellText, parseImportCsv, suggestImportField, validateImportLead, type ImportField, type ImportLead, type ImportResult } from '@/lib/crm-import';
import type { CrmTeamMember, CrmViewer } from '@/lib/crm-types';
import styles from './page.module.css';

const labels: Record<ImportField, string> = { name: 'Customer name', phone: 'Phone', email: 'Email', company: 'Company', machineInterest: 'Machine interest', message: 'Notes' };
const EMPTY_TABLE: string[][] = [];

export default function CrmImport({ onImported, viewer, team }: { onImported: () => void; viewer: CrmViewer; team: CrmTeamMember[] }) {
  const [open, setOpen] = useState(false);
  const [sheets, setSheets] = useState<{ name: string; rows: string[][] }[]>([]);
  const [sheetIndex, setSheetIndex] = useState(0);
  const [mapping, setMapping] = useState<Record<ImportField, string>>({ name: '', phone: '', email: '', company: '', machineInterest: '', message: '' });
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ImportResult | null>(null);
  const [assignedTo, setAssignedTo] = useState(viewer.userId);
  const table = sheets[sheetIndex]?.rows || EMPTY_TABLE;
  const headers = table[0] || [];
  const rows = useMemo(() => table.slice(1).filter(row => row.some(cell => cell.trim())).map(row => Object.fromEntries(IMPORT_FIELDS.map(field => [field, mapping[field] === '' ? '' : (row[Number(mapping[field])] || '').trim()])) as ImportLead), [table, mapping]);
  const issues = rows.map((row, index) => ({ row: index + 2, error: validateImportLead(row) })).filter(item => item.error);
  const chooseSheet = (index: number, nextSheets = sheets) => {
    setSheetIndex(index);
    const header = nextSheets[index]?.rows[0] || [];
    setMapping(Object.fromEntries(IMPORT_FIELDS.map(field => [field, (() => { const index = header.findIndex(value => suggestImportField(value) === field); return index < 0 ? '' : String(index); })()])) as Record<ImportField, string>);
    setResult(null); setError('');
  };
  const readFile = async (file?: File) => {
    if (!file || lock.current) return;
    lock.current = true; setBusy(true); setError(''); setResult(null); setSheets([]);
    try {
      if (file.size > 5_000_000) throw new Error('Choose a file smaller than 5 MB.');
      let nextSheets: typeof sheets;
      if (/\.csv$/i.test(file.name)) {
        const bytes = await file.arrayBuffer();
        const signature = new Uint8Array(bytes, 0, Math.min(2, bytes.byteLength));
        const encoding = signature[0] === 0xff && signature[1] === 0xfe
          ? 'utf-16le'
          : signature[0] === 0xfe && signature[1] === 0xff
            ? 'utf-16be'
            : 'utf-8';
        nextSheets = [{ name: 'CSV', rows: parseImportCsv(new TextDecoder(encoding).decode(bytes)) }];
      }
      else if (/\.xlsx$/i.test(file.name)) {
        const ExcelJS = await import('exceljs');
        const workbook = new ExcelJS.Workbook();
        await workbook.xlsx.load(await file.arrayBuffer());
        nextSheets = workbook.worksheets.map(sheet => {
          if (sheet.columnCount > 100) throw new Error(`Sheet "${sheet.name}" exceeds 100 columns.`);
          const rows: string[][] = [];
          sheet.eachRow({ includeEmpty: true }, row => {
            const cells: string[] = [];
            for (let column = 1; column <= sheet.columnCount; column++) {
              const cell = row.getCell(column);
              if (cell.type === ExcelJS.ValueType.Formula) throw new Error('Replace formulas with values before importing.');
              cells.push(importCellText(cell.value));
            }
            if (cells.some(cell => cell.trim())) rows.push(cells);
          });
          return { name: sheet.name, rows };
        });
      } else throw new Error('Choose an .xlsx or .csv file. Save older .xls files as .xlsx first.');
      if (!nextSheets.length || nextSheets.every(sheet => !sheet.rows.length)) throw new Error('The file is empty.');
      setSheets(nextSheets); chooseSheet(0, nextSheets);
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not read this file.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const submit = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError('');
    try {
      const response = await fetch('/api/crm/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows, assignedTo }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Import failed.');
      setResult(data as ImportResult);
      setSheets([]); onImported();
    } catch (error) { setError(error instanceof Error ? error.message : 'Import result could not be received. Retry the same file safely.'); }
    finally { lock.current = false; setBusy(false); }
  };
  const downloadTemplate = async () => {
    const ExcelJS = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Leads');
    sheet.addRow(['Name', 'Phone', 'Email', 'Company', 'Machine Interest', 'Notes']);
    sheet.columns.forEach(column => { column.width = 25; column.numFmt = '@'; });
    sheet.getRow(1).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = 'A1:F1';
    const help = workbook.addWorksheet('Instructions');
    help.getColumn(1).width = 110;
    help.addRows([
      ['Lead upload instructions'],
      ['Enter one customer per row in the Leads sheet. Keep the first row as column headings.'],
      ['Name and at least one of Phone or Email are required. Use one phone and email per cell.'],
      ['Keep phone cells as Text. Include the country code for international numbers.'],
      [`Upload a maximum of ${IMPORT_LIMIT} leads per batch. Select Leads as the worksheet.`],
      ['Staff uploads are assigned to the signed-in staff member. Owners can choose an active assignee.'],
      ['Matching phone or email is checked across the entire CRM. Existing unassigned leads are assigned to the selected person.'],
      ['An already assigned lead keeps its owner. The result shows who already owns that lead.'],
      ['Multiple CRM matches are flagged for review. No duplicate is created and ownership is unchanged.'],
    ]);
    const url = URL.createObjectURL(new Blob([await workbook.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    const link = document.createElement('a'); link.href = url; link.download = 'crm-leads-template.xlsx'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <>
    <button className="btn btn-outline btn-sm" onClick={() => setOpen(true)}><Upload size={16} /> Import Excel</button>
    {open && <div className={styles.modalBackdrop}><section className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="import-title">
      <header className={styles.modalHeader}><div><h2 id="import-title">Import leads from Excel</h2><p>Upload .xlsx or .csv, match the columns, then import.</p></div><button className={styles.iconButton} disabled={busy} onClick={() => setOpen(false)} aria-label="Close import"><X size={20} /></button></header>
      <div className={styles.importBody}>
        <p>First row must contain headings. Maximum {IMPORT_LIMIT} leads and 5 MB per file. Phone and email are checked across the CRM. New leads and existing unassigned leads go to the selected person. Already assigned leads keep their owner, shown in the result.</p>
        {viewer.canManageTeam ? <label>Assign new and unassigned leads to<select value={assignedTo} disabled={busy} onChange={event => setAssignedTo(event.target.value)}>{team.filter(member => member.active).map(member => <option key={member.userId} value={member.userId}>{member.displayName} ({member.email})</option>)}</select></label> : <p>Assign new and unassigned leads to: <strong>{viewer.displayName}</strong></p>}
        <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => void downloadTemplate().catch(() => setError('Template download failed. Please try again.'))}><Download size={15} /> Download Excel template</button>
        <label>Choose file<input type="file" accept=".xlsx,.csv" disabled={busy} onChange={event => { void readFile(event.target.files?.[0]); event.target.value = ''; }} /></label>
        {sheets.length > 1 && <label>Worksheet<select value={sheetIndex} disabled={busy} onChange={event => chooseSheet(Number(event.target.value))}>{sheets.map((sheet, index) => <option key={index} value={index}>{sheet.name}</option>)}</select></label>}
        {headers.length > 0 && <>
          <div className={styles.importMapping}>{IMPORT_FIELDS.map(field => <label key={field}>{labels[field]}{field === 'name' ? ' *' : ''}<select value={mapping[field]} disabled={busy} onChange={event => setMapping(current => ({ ...current, [field]: event.target.value }))}><option value="">Not included</option>{headers.map((header, index) => <option key={index} value={index}>{header || `Column ${index + 1}`}</option>)}</select></label>)}</div>
          <p>{rows.length} rows found. Preview of first 5:</p>
          <div className={styles.importPreview}><table><thead><tr><th>Name</th><th>Phone</th><th>Email</th></tr></thead><tbody>{rows.slice(0, 5).map((row, index) => <tr key={index}><td>{row.name}</td><td>{row.phone}</td><td>{row.email}</td></tr>)}</tbody></table></div>
          {issues.slice(0, 5).map(issue => <p className={styles.inlineWarning} key={issue.row}>Row {issue.row}: {issue.error}</p>)}
          {issues.length > 5 && <p>{issues.length - 5} more rows need correction.</p>}
          {rows.length > IMPORT_LIMIT && <p className={styles.inlineWarning}>Split this file into batches of {IMPORT_LIMIT} rows.</p>}
          <button className="btn btn-primary" disabled={busy || !rows.length || issues.length > 0 || rows.length > IMPORT_LIMIT} onClick={() => void submit()}>{busy ? 'Importing…' : `Import ${rows.length} leads`}</button>
        </>}
        {busy && !headers.length && <p role="status">Processing…</p>}
        {error && <p className={styles.inlineWarning} role="alert">{error}</p>}
        {result && <>
          <p className={styles.communicationNotice} role="status">{result.imported} new leads imported. {result.assigned} existing unassigned leads assigned. {result.skipped} already assigned or conflicting rows skipped.</p>
          {result.details?.length > 0 && <div className={styles.importPreview}><table aria-label="Lead import results"><thead><tr><th>Row</th><th>Uploaded customer</th><th>Result</th><th>Assigned to</th></tr></thead><tbody>{result.details.map(detail => <tr key={detail.row}><td>{detail.row}</td><td>{detail.name}<br />{detail.phone || detail.email}</td><td>{IMPORT_STATUS_LABELS[detail.status]}</td><td>{detail.assigneeName}</td></tr>)}</tbody></table></div>}
        </>}
      </div>
    </section></div>}
  </>;
}
