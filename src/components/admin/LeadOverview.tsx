'use client';
import { useEffect, useState } from 'react';
import { CalendarDays, TrendingUp, Flame, ArrowUpRight } from 'lucide-react';
import { CRM_PERIODS, CRM_SOURCE_LABELS, type CrmDateFilter, type CrmInsights, type CrmPeriod } from '@/lib/crm-presentation';
import styles from './LeadOverview.module.css';

export function LeadDateFilters({value,onChange,source,onSourceChange,interest,onInterestChange}: {
  value:CrmDateFilter;onChange:(filter:CrmDateFilter)=>void; source:string;onSourceChange:(value:string)=>void;interest:string;onInterestChange:(value:string)=>void;
}) {
  return <div className={styles.filters}>
    <label>Received<select value={value.period} onChange={event=>onChange({...value,period:event.target.value as CrmPeriod})}>{Object.entries(CRM_PERIODS).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
    {value.period === 'custom' && <><label>From<input type="date" value={value.from} max={value.to || undefined} onChange={event=>onChange({...value,from:event.target.value})}/></label><label>To<input type="date" value={value.to} min={value.from || undefined} onChange={event=>onChange({...value,to:event.target.value})}/></label></>}
    <label>Lead source<select value={source} onChange={event=>onSourceChange(event.target.value)}><option value="all">All sources</option>{Object.entries(CRM_SOURCE_LABELS).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label>Customer interest<select value={interest} onChange={event=>onInterestChange(event.target.value)}><option value="all">All interest levels</option><option value="Very interested">Very interested</option><option value="Interested">Interested</option><option value="Exploring">Exploring</option><option value="unspecified">Not specified</option></select></label>
    {(value.period !== 'all' || source !== 'all' || interest !== 'all') && <button className={styles.reset} onClick={()=>{onChange({period:'all',from:'',to:''});onSourceChange('all');onInterestChange('all');}}>Reset date & source</button>}
    <small className={styles.timezone}>Dates in IST · Week starts Monday</small>
  </div>;
}

export default function LeadOverview({onSelect,refreshKey=0}: {onSelect?:(period:'today'|'week'|'all',source?:string,interest?:string)=>void;refreshKey?:number}) {
  const [data,setData] = useState<CrmInsights|null>(null), [error,setError] = useState(''), [attempt,setAttempt] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await fetch('/api/crm/insights',{cache:'no-store',signal:controller.signal});
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Could not load lead totals.');
        if (!controller.signal.aborted) { setData(result);setError(''); }
      } catch(error) { if (!controller.signal.aborted) setError(error instanceof Error?error.message:'Could not load lead totals.'); }
    };
    void load();
    const timer = window.setInterval(()=>{if(document.visibilityState==='visible') void load();},60000);
    return ()=>{controller.abort();window.clearInterval(timer);};
  },[refreshKey,attempt]);
  return <section className={styles.overview} aria-label="Lead overview">
    <div className={styles.heading}><div><span className={styles.eyebrow}>LEAD OVERVIEW</span><h2>Every enquiry. A clear next step.</h2><p>All accessible leads · India Standard Time</p></div><a href="/admin/leads">Open lead workspace <ArrowUpRight size={16}/></a></div>
    {error && <p role="alert" className={styles.error}>{error} <button onClick={()=>setAttempt(attempt+1)}>Retry totals</button></p>}
    <div className={styles.metrics}>{[
      {label:'Arrived today',value:data?.today,icon:CalendarDays,period:'today' as const},
      {label:'This week',value:data?.week,icon:TrendingUp,period:'week' as const},
      {label:'Very interested',value:data?.veryInterested,icon:Flame,period:'all' as const,interest:'Very interested'},
      {label:'Total leads',value:data?.total,icon:ArrowUpRight,period:'all' as const},
      {label:'Staff feed leads',value:data?.staffFed,icon:ArrowUpRight,period:'all' as const,source:'staff-fed'},
    ].map(({label,value,icon:Icon,period,interest,source})=><button key={label} className={styles.metric} onClick={()=>onSelect?onSelect(period,source || 'all',interest || 'all'):window.location.assign(`/admin/leads?period=${period}${source?'&view=staff-fed':''}${interest?'&interest=Very%20interested':''}`)}><span><Icon size={18}/>{label}</span><strong>{value ?? '—'}</strong><small>{source?'Manual entries and Excel uploads':interest?'Customer-submitted answer':period==='week'?'Monday through today':period==='today'?'Received since midnight IST':'Across your accessible workspace'}</small></button>)}</div>
    <div className={styles.sourceHeader}><h3>Where leads come from</h3><span>Today / This week</span></div>
    {data ? <div className={styles.sources}>{data.sources.map(entry=><button key={entry.source} onClick={()=>onSelect?onSelect('week',entry.source,'all'):window.location.assign(`/admin/leads?period=week&source=${encodeURIComponent(entry.source)}`)}><span>{entry.label}</span><strong>{entry.today}<small> / {entry.week}</small></strong></button>)}{!data.sources.length && <p>No leads yet.</p>}</div>:<p className={styles.loading} aria-busy={!error}>{error?'Totals unavailable':'Loading source breakdown…'}</p>}
  </section>;
}
