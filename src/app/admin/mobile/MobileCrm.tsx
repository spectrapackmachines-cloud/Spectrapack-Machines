'use client';
import { useCallback, useDeferredValue, useEffect, useRef, useState } from 'react';
import { signOut } from 'next-auth/react';
import { Activity, CalendarDays, ChevronRight, Inbox, Mail, MessageCircle, Phone, Plus, RefreshCw, Search, UserRound, LayoutGrid, Package, FileText, Download, ShieldCheck, Users } from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import type { CrmLead, CrmWorkspace } from '@/lib/crm-types';
import { LEAD_STATUS_LABELS } from '@/lib/lead-status';
import { useWorkTracking, WorkTrackingStatus } from '@/components/admin/WorkTracking';
import MobileLead from './MobileLead';
import NewLead from './NewLead';
import styles from './mobile.module.css';
import QuickAssign from '@/components/admin/QuickAssign';
import MobileAppSettings, { disablePhoneAlerts } from '@/components/admin/MobileAppSettings';
import LeadOverview, { LeadDateFilters } from '@/components/admin/LeadOverview';
import overviewStyles from '@/components/admin/LeadOverview.module.css';
import { crmSource, crmSourceLabel, crmArrival, crmArrivalLabel, crmInterest, crmRequirement, crmMatchesDate, type CrmDateFilter } from '@/lib/crm-presentation';
import { isNewIncomingLead, isStaffFedLead } from '@/lib/crm-lead-origin';
import { loadCompleteCrmWorkspace, readCrmRevision, needsWorkspaceRefresh } from '@/lib/crm-workspace-loader';
import EmployeeProgress from '@/components/admin/EmployeeProgress';
import { hasQuotation } from '@/lib/crm-followups';
import { LeadTemperatureBadge, LeadTemperatureFilters } from '@/components/admin/LeadTemperature';
import { leadTemperatureRank, matchesLeadTemperature, type LeadTemperatureFilter } from '@/lib/lead-temperature';

const finalStages = ['won','lost','spam'];
export default function MobileCrm({canAccessDeveloper = false}: {canAccessDeveloper?: boolean}) {
  const [data, setData] = useState<CrmWorkspace | null>(null);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<'leads'|'today'|'activity'|'profile'|'workspace'>('leads');
  const [filter, setFilter] = useState('all'); const [search, setSearch] = useState('');
  const [temperatureFilter, setTemperatureFilter] = useState<LeadTemperatureFilter>('all');
  const [dateFilter,setDateFilter] = useState<CrmDateFilter>({period:'all',from:'',to:''});
  const [sourceFilter,setSourceFilter] = useState('all'), [interestFilter,setInterestFilter] = useState('all');
  const query = useDeferredValue(search.trim().toLowerCase()); const [limit, setLimit] = useState(20);
  const [selection, setSelection] = useState<{ id: string; channel?: 'call'|'whatsapp'|'email' } | null>(null);
  const [adding, setAdding] = useState(false);
  const work = useWorkTracking(); const workRef = useRef(work); workRef.current = work;
  const requestIds = useRef(new Map<string,string>());
  const request = useRef<AbortController | null>(null);
  const mutationVersion = useRef(0);
  const revisionRef=useRef(''),lastFullRef=useRef(0);
  const refresh = useCallback(async (force=true) => {
    if (request.current) return;
    const controller = new AbortController(); request.current = controller;
    let timedOut = false;
    const timer = window.setTimeout(() => { timedOut = true; controller.abort(); }, 20000);
    const version = mutationVersion.current;
    setBusy(true);
    try {
      const revision=await readCrmRevision(controller.signal);
      if(!force&&!needsWorkspaceRefresh(revision,revisionRef.current,lastFullRef.current))return;
      const result = await loadCompleteCrmWorkspace(async offset => {
        const response = await fetch(offset ? `/api/crm?offset=${offset}` : '/api/crm', { cache: 'no-store', credentials: 'same-origin', signal: controller.signal });
        if (response.status === 401) { location.assign('/admin/login?callbackUrl=/admin/mobile'); throw new Error('Please sign in again.'); }
        const page = await response.json();
        if (!response.ok) throw new Error(page.error || 'Could not load your leads.');
        return page as CrmWorkspace;
      });
      if (version === mutationVersion.current && !controller.signal.aborted) { setData(result);revisionRef.current=revision;lastFullRef.current=Date.now();setError(''); }
    } catch (error) { if (timedOut) setError('CRM refresh timed out. Check your connection and retry.'); else if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Check your connection.'); }
    finally { window.clearTimeout(timer); if (request.current === controller) { request.current = null; setBusy(false); } }
  }, []);
  useEffect(() => { void refresh(); return () => { request.current?.abort(); request.current = null; }; }, [refresh]);
  useEffect(() => { if (new URLSearchParams(location.search).get('tab') === 'workspace') setTab('workspace'); }, []);
  useEffect(() => {
    const tick = () => { if (document.visibilityState === 'visible' && navigator.onLine && window.SpectraCRM?.state.foreground !== false) void refresh(false); };
    const timer = window.setInterval(tick, 60000);
    window.addEventListener('online', tick); window.addEventListener('spectra-native-state', tick);
    return () => { window.clearInterval(timer); window.removeEventListener('online', tick); window.removeEventListener('spectra-native-state', tick); };
  }, [refresh]);
  useEffect(() => { const close = (event: KeyboardEvent) => { if (event.key === 'Escape') { setSelection(null); setAdding(false); } }; window.addEventListener('keydown', close); return () => window.removeEventListener('keydown', close); }, []);
  useEffect(() => { setLimit(20); }, [query, tab, filter,dateFilter,sourceFilter,interestFilter,temperatureFilter]);
  useEffect(() => { const back = (event: Event) => { if (selection || adding) { event.preventDefault(); setSelection(null); setAdding(false); } else if (tab !== 'leads') { event.preventDefault(); setTab('leads'); } }; window.addEventListener('spectra-native-back', back); return () => window.removeEventListener('spectra-native-back', back); }, [selection, adding, tab]);
  useEffect(() => { if (data && !selection) { const id = new URLSearchParams(location.search).get('lead'); if (id && data.leads.some(lead => lead.id === id)) { setSelection({ id }); history.replaceState({}, '', '/admin/mobile'); } } }, [data, selection]);
  const open = (lead: CrmLead, channel?: 'call'|'whatsapp'|'email') => { setSelection({ id: lead.id, channel }); void workRef.current.event({ eventType: 'lead_open', leadId: lead.id }); };
  const update = (lead: CrmLead) => {
    mutationVersion.current++;
    if (lead.temperature === 'bogus' && !data?.viewer.canViewAllLeads) {
      setData(current => current ? { ...current, leads: current.leads.filter(item => item.id !== lead.id), recentActivities: current.recentActivities.filter(item => item.leadId !== lead.id), totalLeadCount: Math.max(0, current.totalLeadCount - 1) } : current);
      setSelection(null);
      return;
    }
    setData(current => current ? { ...current, leads: current.leads.map(item => item.id === lead.id ? lead : item) } : current);
  };
  const leads = data?.leads || [];
  const due = (lead: CrmLead) => lead.temperature !== 'bogus' && !!lead.nextFollowUpAt && new Date(lead.nextFollowUpAt).getTime() < new Date().setHours(23,59,59,999) && !finalStages.includes(lead.status);
  const matches = leads.filter(lead => (tab === 'today' || filter !== 'quotations' || hasQuotation(lead)) && (tab !== 'today' || due(lead)) && (tab === 'today' || filter !== 'new' || isNewIncomingLead(lead)) && (tab === 'today' || filter !== 'staff-fed' || isStaffFedLead(lead)) && (tab === 'today' || filter !== 'mine' || lead.assignedTo === data?.viewer.userId)
    && crmMatchesDate(lead,dateFilter) && (sourceFilter === 'all' || crmSource(lead) === sourceFilter)
    && (interestFilter === 'all' || (crmInterest(lead) || 'unspecified') === interestFilter)
    && matchesLeadTemperature(lead,temperatureFilter)
    && (!query || [lead.name,lead.company,lead.phone,lead.email,crmRequirement(lead),lead.message,crmSourceLabel(lead),lead.assigneeName].join(' ').toLowerCase().includes(query)));
  if (tab === 'today') matches.sort((a,b) => String(a.nextFollowUpAt).localeCompare(String(b.nextFollowUpAt)));
  else matches.sort((a,b)=>leadTemperatureRank(a.temperature)-leadTemperatureRank(b.temperature)||Date.parse(crmArrival(b))-Date.parse(crmArrival(a)));
  const selected = selection ? leads.find(lead => lead.id === selection.id) : null;
  return <main className={styles.app}>
    <header className={styles.header}><div><span>SPECTRA CRM</span><h1>{tab === 'today' ? 'Your follow-ups' : tab === 'activity' ? 'Work history' : tab === 'profile' ? 'Your profile' : tab === 'workspace' ? 'Your workspace' : "Let's move work forward"}</h1><p>{data?.viewer.displayName || 'Loading your workspace'}{data ? ` · ${canAccessDeveloper ? 'Developer' : data.viewer.canManageTeam ? 'Admin' : 'Employee'}` : ''}</p></div><button aria-label="Refresh CRM" disabled={busy} onClick={() => void refresh()}><RefreshCw size={21} className={busy ? styles.spinning : ''} /></button></header>
    <div className={styles.trackingBar}><span>CRM activity recorded</span><button onClick={() => setTab('profile')}>{work.native && work.consent && work.native.location === 'on' ? 'Location on' : 'Location off'}</button></div>
    <div className={styles.content}>
      {data && (tab === 'profile' || tab === 'leads') && <MobileAppSettings/>}
      {data && (tab === 'leads' || tab === 'activity') && <EmployeeProgress compact={tab==='leads'} refreshKey={data} onOpen={id=>setSelection({id})}/>}
      {data && tab === 'workspace' && <>
        <p className={styles.help}>Your tools, together in one workspace.</p>
        <div className={styles.workspaceGrid}>{[
          {href:'/admin/mobile',label:'Sales CRM',description:'Leads, calls & follow-ups',icon:Users},
          ...(canAccessDeveloper ? [{href:'/admin/developer',label:'Developer',description:'Live ads, SEO, GEO & team activity',icon:ShieldCheck}] : []),
          ...(data.viewer.canManageTeam ? [
            {href:'/admin/integrations',label:'Ads & conversations',description:'Campaign reports & messages',icon:Activity},
            {href:'/admin/meetings',label:'Meetings',description:'Customer appointments',icon:CalendarDays},
            {href:'/admin/products',label:'Products',description:'Manage your machines',icon:Package},
            {href:'/admin/categories',label:'Categories',description:'Machine families',icon:LayoutGrid},
            {href:'/admin/blogs',label:'Articles',description:'Website content',icon:FileText},
            {href:'/admin/settings',label:'Catalog',description:'Downloads & site settings',icon:Download},
          ] : []),
        ].map(({href,label,description,icon:Icon}) => <Link key={href} href={href}><Icon size={24}/><strong>{label}</strong><small>{description}</small><ChevronRight size={16}/></Link>)}</div>
      </>}
      {error && <div className={styles.error} role="alert">{error}<button onClick={() => void refresh()}>Retry</button></div>}
      {!data && !error && <div className={styles.skeleton} aria-label="Loading your leads" aria-busy="true"><div /><div /><div /></div>}
      {data && (tab === 'leads' || tab === 'today') && <>
        <LeadOverview refreshKey={data.totalLeadCount} onSelect={(period,source='all',interest='all')=>{setTemperatureFilter('all');setDateFilter({period,from:'',to:''});setSourceFilter(source === 'staff-fed' ? 'all' : source);setInterestFilter(interest);setSearch('');setFilter(source === 'staff-fed' ? 'staff-fed' : 'all');setTab('leads');}}/>
        <div className={styles.summary}><button onClick={() => { setFilter('new'); setTab('leads'); }}><strong>{leads.filter(isNewIncomingLead).length}</strong><span>New leads</span></button><button onClick={() => { setFilter('staff-fed'); setTab('leads'); }}><strong>{leads.filter(isStaffFedLead).length}</strong><span>Staff feed leads</span></button><button onClick={() => setTab('today')}><strong>{leads.filter(due).length}</strong><span>Follow-ups due</span></button><button onClick={() => { setFilter('all'); setTab('leads'); }}><strong>{data.totalLeadCount}</strong><span>{data.viewer.canViewAllLeads ? 'Total leads' : 'My leads'}</span></button></div>
        <div className={styles.search}><Search size={20} /><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Name, company or phone" aria-label="Search leads" /><button aria-label="Add lead" onClick={() => setAdding(true)}><Plus size={22} /></button></div>
        {tab === 'leads' && <div className={styles.filters}>{[['all','All leads'],['quotations','Quotations sent'],['new','New'],['staff-fed','Staff feed leads'],['mine','Assigned to me']].map(([value,label]) => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div>}
        <LeadDateFilters value={dateFilter} onChange={setDateFilter} source={sourceFilter} onSourceChange={setSourceFilter} interest={interestFilter} onInterestChange={setInterestFilter}/>
        <LeadTemperatureFilters leads={leads} value={temperatureFilter} onChange={setTemperatureFilter} canViewBogus={data.viewer.canViewAllLeads}/>
        <p className={styles.help} aria-live="polite">{matches.length} matching leads</p>
        <div className={styles.list}>{matches.slice(0,limit).map(lead => <article className={styles.card} key={lead.id}>
          <button className={styles.openCard} onClick={() => open(lead)}><div><span className={styles.stage} data-stage={lead.status}>{LEAD_STATUS_LABELS[lead.status]}</span><LeadTemperatureBadge lead={lead}/><h2>{lead.name}</h2><p>{lead.company || 'Customer enquiry'}</p><small className={overviewStyles.meta}>{crmSourceLabel(lead)} · {crmArrivalLabel(lead)}</small><strong>{crmRequirement(lead)}</strong>{crmInterest(lead) && <span className={overviewStyles.interest}>{crmInterest(lead)}</span>}<small className={overviewStyles.meta}>Assigned to: {lead.assigneeName || 'Unassigned'}</small>{lead.nextFollowUpAt && <small className={due(lead) ? styles.due : ''}><CalendarDays size={13} />{new Date(lead.nextFollowUpAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</small>}</div><ChevronRight size={19} /></button>
          {data.viewer.canManageTeam && <div className={styles.assignment}><QuickAssign lead={lead} team={data.team} onAssigned={update}/></div>}
          <div className={styles.cardActions}><button disabled={!lead.phone} onClick={() => open(lead,'call')}><Phone size={17} />Call</button><button disabled={!lead.phone} onClick={() => open(lead,'whatsapp')}><MessageCircle size={17} />WhatsApp</button><button disabled={!lead.email} onClick={() => open(lead,'email')}><Mail size={17} />Email</button></div>
        </article>)}</div>
        {!matches.length && <div className={styles.empty}><Inbox size={34} /><h2>{tab === 'today' ? 'You’re up to date' : 'No leads here yet'}</h2><p>{tab === 'today' ? 'Your scheduled follow-ups will appear here.' : data.viewer.canViewAllLeads ? 'Try another search or add a customer enquiry.' : 'Your assigned leads will appear here. You can also add a phone or WhatsApp enquiry.'}</p><button onClick={() => setAdding(true)}>Add a lead</button></div>}
        {matches.length > limit && <button className={styles.loadMore} onClick={() => setLimit(limit + 20)}>Show more leads</button>}
      </>}
      {data && tab === 'activity' && <><p className={styles.help}>Lead changes, messages and employee-reported outcomes. An app launch alone does not confirm contact.</p><div className={styles.timeline}>{data.recentActivities.map(activity => <button key={activity.id} onClick={() => { const lead = leads.find(item => item.id === activity.leadId); if (lead) open(lead); }}><span className={styles.timelineDot} /><div><strong>{activity.actorName}</strong><p>{activity.body}</p><small>{activity.leadName} · {new Date(activity.createdAt).toLocaleString('en-IN')}</small></div></button>)}{!data.recentActivities.length && <p>No work updates yet. Calls, notes and outcomes will appear here.</p>}</div></>}
      {data && tab === 'profile' && <><section className={styles.profile}><div className={styles.avatar}>{data.viewer.displayName.slice(0,2).toUpperCase()}</div><h2>{data.viewer.displayName}</h2><p>{data.viewer.email}</p><span>{data.viewer.canManageTeam ? 'Admin workspace' : 'Employee workspace'}</span></section><section className={styles.panel}><h2>Work visibility</h2><WorkTrackingStatus detailed /></section>{data.viewer.canManageTeam && <section className={styles.panel}><h2>Your team</h2>{data.team.map(member => <div className={styles.member} key={member.userId}><div><strong>{member.displayName}</strong><small>{member.email}</small></div><span>{member.active ? 'Active' : 'Disabled'}</span></div>)}</section>}<a className={styles.loadMore} href="/admin/leads">Open full CRM workspace</a><button className={styles.signOut} onClick={() => { window.SpectraCRM?.request({ type: 'location_stop' }).catch(() => undefined); void disablePhoneAlerts().catch(()=>undefined).then(()=>signOut({ callbackUrl: '/admin/login' })); }}>Sign out</button></>}
    </div>
    <nav className={styles.tabs} aria-label="CRM navigation" style={{gridTemplateColumns:`repeat(${data?.viewer.canManageTeam ? 5 : 4},1fr)`}}>{([{ value:'leads',label:'Leads',icon:Inbox },{value:'today',label:'Follow-ups',icon:CalendarDays},{value:'activity',label:'Activity',icon:Activity},...(data?.viewer.canManageTeam ? [{value:'workspace' as const,label:'Workspace',icon:LayoutGrid}] : []),{value:'profile',label:'Profile',icon:UserRound}] as const).map(({value,label,icon:Icon}) => <button key={value} aria-current={tab === value ? 'page' : undefined} onClick={() => setTab(value)}><Icon size={22} /><span>{label}</span></button>)}</nav>
    {selected && data && <MobileLead key={`${selected.id}:${selection?.channel || ''}`} lead={selected} workspace={data} initialChannel={selection?.channel} requestIds={requestIds.current} onUpdate={update} onDeleted={()=>{mutationVersion.current++;request.current?.abort();request.current=null;setData(current=>current?{...current,leads:current.leads.filter(lead=>lead.id!==selected.id),recentActivities:current.recentActivities.filter(activity=>activity.leadId!==selected.id),totalLeadCount:Math.max(0,current.totalLeadCount-1)}:current);setSelection(null);toast.success('Lead permanently deleted');void refresh();}} onClose={() => { setSelection(null); void refresh(); }} />}
    {adding && <NewLead onClose={() => setAdding(false)} onAdded={lead => { setAdding(false); setData(current => current ? { ...current, leads: [lead,...current.leads], totalLeadCount: current.totalLeadCount + 1 } : current); toast.success('Lead added'); open(lead); }} />}
  </main>;
}
