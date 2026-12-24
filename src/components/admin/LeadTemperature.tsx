'use client';

import { useState } from 'react';
import toast from 'react-hot-toast';
import type { CrmLead } from '@/lib/crm-types';
import { LEAD_TEMPERATURES, LEAD_TEMPERATURE_LABELS, leadTemperatureLabel, matchesLeadTemperature, type LeadTemperatureFilter } from '@/lib/lead-temperature';
import styles from './LeadTemperature.module.css';

export function LeadTemperatureBadge({ lead }: { lead: CrmLead }) {
  return <span className={styles.badge} data-temperature={lead.temperature || 'unclassified'}>{leadTemperatureLabel(lead.temperature)}</span>;
}

export default function LeadTemperature({ lead, onUpdate, showHelp = false }: {
  lead: CrmLead; onUpdate: (lead: CrmLead) => void; showHelp?: boolean;
}) {
  const [saving, setSaving] = useState(false);
  const change = async (value: string) => {
    if (saving) return;
    setSaving(true);
    try {
      const response = await fetch(`/api/crm/leads/${lead.id}`, {
        method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ temperature: value || null }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not update the lead category.');
      onUpdate(result.lead);
      toast.success(`Lead marked ${leadTemperatureLabel(result.lead.temperature)}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update the lead category.');
    } finally { setSaving(false); }
  };
  return <div className={styles.control} onClick={event => event.stopPropagation()}>
    <label><span className={styles.label}>{showHelp ? 'Lead category · saves immediately' : 'Category'}</span>
      <select aria-label={`Category for ${lead.name}`} value={lead.temperature || ''} disabled={saving} data-temperature={lead.temperature || 'unclassified'} onChange={event => void change(event.target.value)}>
        <option value="">Unclassified</option>
        {LEAD_TEMPERATURES.map(value => <option key={value} value={value}>{LEAD_TEMPERATURE_LABELS[value]}</option>)}
      </select>
    </label>
    {showHelp && <p className={styles.help}>{lead.temperature === 'bogus'
      ? 'Only admins and developers can access this lead. Choose Hot, Warm or Cold to restore access for the assigned employee.'
      : 'Use Hot, Warm or Cold to arrange calls. Bogus leads are accessible only to admins and developers, who can restore them if marked by mistake.'}</p>}
  </div>;
}

export function LeadTemperatureFilters({ leads, value, onChange, canViewBogus }: {
  leads: CrmLead[]; value: LeadTemperatureFilter; onChange: (value: LeadTemperatureFilter) => void; canViewBogus: boolean;
}) {
  const filters: LeadTemperatureFilter[] = ['all', 'hot', 'warm', 'cold', 'unclassified', ...(canViewBogus ? ['bogus' as const] : [])];
  return <div className={styles.filters} role="group" aria-label="Filter by lead category">
    {filters.map(filter => <button type="button" key={filter} aria-pressed={value === filter} data-temperature={filter} onClick={() => onChange(filter)}>
      {filter === 'all' ? 'All categories' : filter === 'unclassified' ? 'Unclassified' : LEAD_TEMPERATURE_LABELS[filter]}
      <span>{leads.filter(lead => matchesLeadTemperature(lead, filter)).length}</span>
    </button>)}
  </div>;
}

export function LeadTemperatureBoard({ leads, canViewBogus, onOpen, onUpdate }: {
  leads: CrmLead[]; canViewBogus: boolean; onOpen: (lead: CrmLead) => void; onUpdate: (lead: CrmLead) => void;
}) {
  const categories = [...LEAD_TEMPERATURES.filter(value => value !== 'bogus' || canViewBogus), null];
  return <div className={styles.board} aria-label="Lead categories for calling">
    {categories.map(category => {
      const entries = leads.filter(lead => (lead.temperature || null) === category);
      return <section key={category || 'unclassified'} className={styles.column} data-temperature={category || 'unclassified'} aria-label={`${leadTemperatureLabel(category)} leads`}>
        <h2>{leadTemperatureLabel(category)} <span>{entries.length}</span></h2>
        {entries.map(lead => <article className={styles.card} key={lead.id}>
          <button type="button" className={styles.open} onClick={() => onOpen(lead)}><strong>{lead.name}</strong><span>{lead.company || lead.phone || lead.email}</span><span>{lead.machineInterest || 'General enquiry'}</span><small>{lead.assigneeName}</small></button>
          <LeadTemperature lead={lead} onUpdate={onUpdate}/>
        </article>)}
        {!entries.length && <p className={styles.help}>No leads in this category.</p>}
      </section>;
    })}
  </div>;
}
