'use client';

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Columns3,
  ChevronRight,
  Download,
  Flame,
  FileText,
  Plus,
  RefreshCw,
  Search,
  List,
  Send,
  ShieldCheck,
  StickyNote,
  UserPlus,
  UserRound,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import QuickAssign from '@/components/admin/QuickAssign';
import {
  CRM_ACTIVITY_LABELS,
  CRM_ACTIVITY_TYPES,
  CRM_MANUAL_SOURCE_LABELS,
  CRM_MANUAL_SOURCES,
  CRM_PRIORITIES,
  CRM_PRIORITY_LABELS,
  isCrmOwnerRole,
  type CrmActivity,
  type CrmActivityType,
  type CrmLead,
  type CrmManualSource,
  type CrmPriority,
  type CrmTeamMember,
  type CrmWorkspace,
} from '@/lib/crm-types';
import {
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  type LeadStatus,
} from '@/lib/lead-status';
import styles from './page.module.css';
import CrmCommunications from './CrmCommunications';
import CrmImport from './CrmImport';
import LeadListPagination, { LEAD_LIST_PAGE_SIZE } from './LeadListPagination';
import { loadCompleteCrmWorkspace } from '@/lib/crm-workspace-loader';
import { isNewIncomingLead, isStaffFedLead } from '@/lib/crm-lead-origin';
import DeleteLead from '@/components/admin/DeleteLead';
import LeadOverview, { LeadDateFilters } from '@/components/admin/LeadOverview';
import ShareLead from '@/components/admin/ShareLead';
import EmployeeProgress from '@/components/admin/EmployeeProgress';
import QuotationSent from '@/components/admin/QuotationSent';
import LeadTemperature, { LeadTemperatureBoard, LeadTemperatureFilters } from '@/components/admin/LeadTemperature';
import { leadTemperatureLabel, leadTemperatureRank, matchesLeadTemperature, type LeadTemperatureFilter } from '@/lib/lead-temperature';
import { hasQuotation } from '@/lib/crm-followups';
import overviewStyles from '@/components/admin/LeadOverview.module.css';
import { crmSource, crmSourceLabel, crmMatchesDate, crmArrival, crmArrivalLabel, crmInterest, crmRequirement, CRM_PERIODS, CRM_SOURCE_LABELS, type CrmDateFilter } from '@/lib/crm-presentation';

type LeadView = 'all' | 'mine' | 'unassigned' | 'unread' | 'due-today' | 'overdue' | 'no-follow-up' | 'incoming' | 'staff-fed' | 'quotations' | 'quotation-follow-ups';
const EMPTY_LEADS: CrmLead[] = [];

const channelLabel = crmSourceLabel;

const contactActivityTypes = new Set(['call', 'whatsapp', 'email', 'meeting', 'site_visit']);

const mergeActivities = (current: CrmActivity[], incoming: CrmActivity[]) => {
  const activities = new Map(current.map((activity) => [activity.id, activity]));
  incoming.forEach((activity) => activities.set(activity.id, activity));
  return Array.from(activities.values()).sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime());
};

const activityEvidence = (activity: CrmActivity) => {
  if (activity.activityType === 'communication_launch') return 'App launch requested';
  if (activity.metadata.status === 'accepted') return 'Email server accepted';
  if (activity.metadata.status === 'pending') return 'Email request pending';
  if (activity.metadata.status === 'uncertain') return 'Email result uncertain';
  if (activity.metadata.status === 'failed') return 'Email submission failed';
  if (activity.metadata.contactStatus === 'completed') return 'Contact reported by employee';
  if (activity.metadata.contactStatus === 'attempted') return 'Contact attempted';
  return '';
};

type ManualLeadForm = {
  name: string;
  phone: string;
  email: string;
  company: string;
  machineInterest: string;
  message: string;
  source: CrmManualSource;
  priority: CrmPriority;
  estimatedValue: string;
  assignedTo: string;
};

type LeadDraft = {
  name: string;
  phone: string;
  email: string;
  company: string;
  machineInterest: string;
  message: string;
  status: LeadStatus;
  priority: CrmPriority;
  nextFollowUpAt: string;
  estimatedValue: string;
};

const newManualLead = (): ManualLeadForm => ({
  name: '',
  phone: '',
  email: '',
  company: '',
  machineInterest: '',
  message: '',
  source: 'staff-phone',
  priority: 'medium',
  estimatedValue: '',
  assignedTo: '',
});

const toLocalDateTimeValue = (value: string | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
};

const toLeadDraft = (lead: CrmLead): LeadDraft => ({
  name: lead.name,
  phone: lead.phone,
  email: lead.email,
  company: lead.company,
  machineInterest: lead.machineInterest,
  message: lead.message,
  status: lead.status,
  priority: lead.priority,
  nextFollowUpAt: toLocalDateTimeValue(lead.nextFollowUpAt),
  estimatedValue: lead.estimatedValue === null ? '' : String(lead.estimatedValue),
});

const formatDateTime = (value: string | null) => {
  if (!value) return 'Not set';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not set';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
};

const formatMoney = (value: number | null) =>
  value === null
    ? 'Value not set'
    : new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        maximumFractionDigits: 0,
      }).format(value);

const dateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`;

const isClosedLead = (lead: CrmLead) =>
  lead.temperature === 'bogus' || lead.status === 'won' || lead.status === 'lost' || lead.status === 'spam';

const isOverdue = (lead: CrmLead) =>
  Boolean(
    lead.nextFollowUpAt &&
      !isClosedLead(lead) &&
      new Date(lead.nextFollowUpAt).getTime() < Date.now(),
  );

const isDueToday = (lead: CrmLead) =>
  Boolean(
    lead.nextFollowUpAt &&
      !isClosedLead(lead) &&
      dateKey(new Date(lead.nextFollowUpAt)) === dateKey(new Date()),
  );

const sourceLabel = (source: string) => {
  if (source in CRM_MANUAL_SOURCE_LABELS) {
    return CRM_MANUAL_SOURCE_LABELS[source as CrmManualSource];
  }
  if (source === 'contact') return 'Website contact';
  if (source === 'google-ads-lead-form') return 'Google Ads lead form';
  if (source === 'meta-lead-ad') return 'Meta lead form';
  if (source === 'meta-click-to-whatsapp') return 'Meta Click-to-WhatsApp';
  if (source === 'whatsapp-inbound') return 'WhatsApp enquiry';
  if (source === 'meeting-page') return 'Website meeting';
  if (source.includes('lead-magnet')) return 'Website popup';
  if (source.startsWith('product-')) return 'Product page';
  if (source.startsWith('seo-')) return 'Location page';
  if (source.startsWith('chatbot')) return 'Chatbot';
  return source.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
};

const activityLabel = (type: string) => {
  if (type in CRM_ACTIVITY_LABELS) {
    return CRM_ACTIVITY_LABELS[type as CrmActivityType];
  }
  const labels: Record<string, string> = {
    created: 'Lead created',
    updated: 'Lead updated',
    status_change: 'Stage changed',
    assignment: 'Assignment',
    follow_up: 'Follow-up',
    communication_launch: 'Contact app requested',
    email_sent: 'Email accepted by server',
    email_accepted: 'Email accepted by server',
    email_pending: 'Email submission pending',
    email_uncertain: 'Email result uncertain',
    email_failed: 'Email failed',
    call_recording: 'Recorded phone call',
    email_send: 'Email send request',
    communication_send: 'Email send request',
  };
  return labels[type] || type.replace(/_/g, ' ');
};

const escapeCSVCell = (value: unknown) => {
  let cell = String(value ?? '').replace(/\0/g, '');
  if (/^[\s]*[=+\-@]/.test(cell)) cell = `'${cell}`;
  return `"${cell.replace(/"/g, '""')}"`;
};

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
    headers: init?.body
      ? { 'Content-Type': 'application/json', ...init.headers }
      : init?.headers,
  });
  const data = await response.json().catch(() => null);

  if (response.status === 401) {
    window.location.assign('/admin/login?callbackUrl=/admin/leads');
    throw new Error('Please sign in again.');
  }
  if (!response.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Request failed.');
  }
  return data as T;
}

export default function SalesCrmPage() {
  const [workspace, setWorkspace] = useState<CrmWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [view, setView] = useState<LeadView>('all');
  const [stageFilter, setStageFilter] = useState<'all' | LeadStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | CrmPriority>('all');
  const [assigneeFilter, setAssigneeFilter] = useState('all');
  const [channelFilter, setChannelFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<CrmDateFilter>({period:'all',from:'',to:''});
  const [interestFilter, setInterestFilter] = useState('all');
  const [temperatureFilter, setTemperatureFilter] = useState<LeadTemperatureFilter>('all');
  const [sort, setSort] = useState('temperature');
  const [displayMode, setDisplayMode] = useState<'list' | 'pipeline' | 'categories'>('list');
  const initialQueryApplied = useRef(false);
  const [selectedLeadId, setSelectedLeadId] = useState('');
  const [leadDraft, setLeadDraft] = useState<LeadDraft | null>(null);
  const [leadActivities, setLeadActivities] = useState<CrmActivity[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [activityType, setActivityType] = useState<CrmActivityType>('note');
  const [activityBody, setActivityBody] = useState('');
  const [activityOutcome, setActivityOutcome] = useState('');
  const [contactStatus, setContactStatus] = useState<'completed' | 'attempted' | 'not_applicable'>('not_applicable');
  const [savingLead, setSavingLead] = useState(false);
  const [savingActivity, setSavingActivity] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [manualLead, setManualLead] = useState<ManualLeadForm>(newManualLead);
  const [addingLead, setAddingLead] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [employeeName, setEmployeeName] = useState('');
  const [employeeEmail, setEmployeeEmail] = useState('');
  const [employeePassword, setEmployeePassword] = useState('');
  const [addingEmployee, setAddingEmployee] = useState(false);
  const [updatingMember, setUpdatingMember] = useState('');
  const [updatingStageLead, setUpdatingStageLead] = useState('');
  const [listPage, setListPage] = useState(1);
  const [loadProgress, setLoadProgress] = useState({ loaded: 0, total: 0 });
  const selectedLeadRef = useRef('');
  const activityRequestRef = useRef(0);
  const workspaceRequestRef = useRef(false);
  const workspaceMutationRef = useRef(0);
  const communicationRequestIds = useRef(new Map<string, string>());

  const loadWorkspace = useCallback(async (silent = false) => {
    if (workspaceRequestRef.current) return;
    workspaceRequestRef.current = true;
    const mutationVersion = workspaceMutationRef.current;
    if (silent) setRefreshing(true);
    else setLoading(true);

    try {
      const data = await loadCompleteCrmWorkspace(
        offset => requestJson<CrmWorkspace>(offset ? `/api/crm?offset=${offset}` : '/api/crm'),
        (loaded, total) => { if (!silent) setLoadProgress({ loaded, total }); },
      );
      if (mutationVersion === workspaceMutationRef.current) setWorkspace(data);
      setError('');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load the CRM.');
    } finally {
      workspaceRequestRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspace();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadWorkspace(true);
    }, 30_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void loadWorkspace(true);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadWorkspace]);

  useEffect(() => { selectedLeadRef.current = selectedLeadId; }, [selectedLeadId]);

  useEffect(() => {
    if (!selectedLeadId && !addOpen && !teamOpen) return;
    const dialogs = document.querySelectorAll<HTMLElement>('[data-crm-dialog]');
    const dialog = dialogs.item(dialogs.length - 1);
    if (!dialog) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]'));
    (focusable()[0] || dialog).focus();
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const elements = focusable();
      const first = elements[0];
      const last = elements[elements.length - 1];
      if (!first) { event.preventDefault(); dialog.focus(); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    dialog.addEventListener('keydown', trapFocus);
    return () => {
      document.body.style.overflow = previousOverflow;
      dialog.removeEventListener('keydown', trapFocus);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [addOpen, selectedLeadId, teamOpen]);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (selectedLeadId) setSelectedLeadId('');
      else if (addOpen) setAddOpen(false);
      else if (teamOpen) setTeamOpen(false);
    };
    window.addEventListener('keydown', onEscape);
    return () => window.removeEventListener('keydown', onEscape);
  }, [addOpen, selectedLeadId, teamOpen]);

  const viewer = workspace?.viewer;
  const ownerAccess = Boolean(viewer?.canViewAllLeads);
  const leads = workspace?.leads || EMPTY_LEADS;
  const team = workspace?.team || [];
  const activeTeam = team.filter((member) => member.active);
  const selectedLead = leads.find((lead) => lead.id === selectedLeadId) || null;

  useEffect(() => {
    if (!viewer?.userId || ownerAccess) return;
    setView('mine');
  }, [ownerAccess, viewer?.userId]);

  useEffect(() => {
    if (selectedLeadId && workspace && !selectedLead) {
      setSelectedLeadId('');
      setLeadDraft(null);
      setLeadActivities([]);
    }
  }, [selectedLead, selectedLeadId, workspace]);

  const openLead = useCallback(async (lead: CrmLead) => {
    const requestVersion = ++activityRequestRef.current;
    selectedLeadRef.current = lead.id;
    setSelectedLeadId(lead.id);
    setLeadDraft(toLeadDraft(lead));
    setLeadActivities([]);
    setActivitiesLoading(true);
    setActivityBody('');
    setActivityOutcome('');
    setActivityType('note');
    setContactStatus('not_applicable');
    try {
      const data = await requestJson<{ activities: CrmActivity[] }>(
        `/api/crm/leads/${lead.id}/activities`,
      );
      if (activityRequestRef.current === requestVersion && selectedLeadRef.current === lead.id) setLeadActivities((current) => mergeActivities(current, data.activities));
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Could not load activity.');
    } finally {
      if (activityRequestRef.current === requestVersion) setActivitiesLoading(false);
    }
  }, []);

  useEffect(()=>{
    if(!workspace) return;
    const params=new URLSearchParams(window.location.search),id=params.get('lead');
    if(!id) return;
    const lead=workspace.leads.find(item=>item.id===id);
    params.delete('lead');
    window.history.replaceState({},'',window.location.pathname+(params.size?'?'+params.toString():''));
    if(lead) void openLead(lead);
  },[workspace,openLead]);

  const filteredLeads = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return leads.filter((lead) => {
      if (!matchesLeadTemperature(lead, temperatureFilter)) return false;
      if (view === 'quotations' && !hasQuotation(lead)) return false;
      if(view==='quotation-follow-ups'&&(!hasQuotation(lead)||isClosedLead(lead)||lead.nextFollowUpAt&&!isOverdue(lead)))return false;
      if (view === 'incoming' && isStaffFedLead(lead)) return false;
      if (view === 'staff-fed' && !isStaffFedLead(lead)) return false;
      if (view === 'mine' && lead.assignedTo !== viewer?.userId && lead.createdBy !== viewer?.userId) return false;
      if (view === 'unassigned' && lead.assignedTo) return false;
      if (view === 'unread' && lead.read) return false;
      if (view === 'due-today' && !isDueToday(lead)) return false;
      if (view === 'overdue' && !isOverdue(lead)) return false;
      if (view === 'no-follow-up' && (lead.nextFollowUpAt || isClosedLead(lead))) return false;
      if (stageFilter !== 'all' && lead.status !== stageFilter) return false;
      if (priorityFilter !== 'all' && lead.priority !== priorityFilter) return false;
      if (assigneeFilter !== 'all' && lead.assignedTo !== assigneeFilter) return false;
      if (channelFilter !== 'all' && crmSource(lead) !== channelFilter) return false;
      if (!crmMatchesDate(lead,dateFilter)) return false;
      if (interestFilter !== 'all' && (crmInterest(lead) || 'unspecified') !== interestFilter) return false;
      if (!normalizedSearch) return true;
      return [lead.name, lead.company, lead.email, lead.phone, crmRequirement(lead), lead.message, lead.source, lead.assigneeName, channelLabel(lead), lead.attribution?.utmCampaign || '', lead.attribution?.utmTerm || '']
        .some((value) => value.toLowerCase().includes(normalizedSearch));
    }).sort((left, right) => {
      if (sort === 'temperature') return leadTemperatureRank(left.temperature) - leadTemperatureRank(right.temperature) || Date.parse(crmArrival(right)) - Date.parse(crmArrival(left));
      if (sort === 'follow-up') return (left.nextFollowUpAt ? new Date(left.nextFollowUpAt).getTime() : Infinity) - (right.nextFollowUpAt ? new Date(right.nextFollowUpAt).getTime() : Infinity);
      if (sort === 'value') return (right.estimatedValue || 0) - (left.estimatedValue || 0);
      if (sort === 'priority') return CRM_PRIORITIES.indexOf(right.priority) - CRM_PRIORITIES.indexOf(left.priority);
      return Date.parse(crmArrival(right)) - Date.parse(crmArrival(left));
    });
  }, [assigneeFilter, channelFilter, dateFilter, interestFilter, leads, priorityFilter, search, sort, stageFilter, temperatureFilter, view, viewer?.userId]);

  useEffect(() => { setListPage(1); }, [assigneeFilter, channelFilter, dateFilter, interestFilter, priorityFilter, search, sort, stageFilter, temperatureFilter, view]);
  const currentListPage = Math.min(listPage, Math.max(1, Math.ceil(filteredLeads.length / LEAD_LIST_PAGE_SIZE)));
  const visibleLeads = filteredLeads.slice((currentListPage - 1) * LEAD_LIST_PAGE_SIZE, currentListPage * LEAD_LIST_PAGE_SIZE);

  const openLeads = leads.filter((lead) => !isClosedLead(lead));
  const stats = {
    new: leads.filter(isNewIncomingLead).length,
    staffFed: leads.filter(isStaffFedLead).length,
    dueToday: leads.filter(isDueToday).length,
    overdue: leads.filter(isOverdue).length,
    won: leads.filter((lead) => lead.status === 'won').length,
    unassigned: leads.filter((lead) => !lead.assignedTo && !isClosedLead(lead)).length,
    noFollowUp: openLeads.filter((lead) => !lead.nextFollowUpAt).length,
    pipeline: openLeads.reduce((sum, lead) => sum + (lead.estimatedValue || 0), 0),
  };

  const showLeadOrigin = (group: 'incoming' | 'staff-fed') => {
    setTemperatureFilter('all');
    setView(group); setStageFilter(group === 'incoming' ? 'new' : 'all');
    setSearch(''); setDateFilter({ period: 'all', from: '', to: '' });
    setChannelFilter('all'); setInterestFilter('all'); setPriorityFilter('all'); setAssigneeFilter('all');
  };

  const updateLeadLocally = (lead: CrmLead, resetDraft = true) => {
    workspaceMutationRef.current += 1;
    if (lead.temperature === 'bogus' && !viewer?.canViewAllLeads) {
      setWorkspace(current => current ? { ...current, leads: current.leads.filter(item => item.id !== lead.id), recentActivities: current.recentActivities.filter(item => item.leadId !== lead.id), totalLeadCount: Math.max(0, current.totalLeadCount - 1) } : current);
      if (selectedLeadRef.current === lead.id) { selectedLeadRef.current = ''; setSelectedLeadId(''); setLeadDraft(null); setLeadActivities([]); }
      return;
    }
    setWorkspace((current) => current
      ? { ...current, leads: current.leads.map((item) => (item.id === lead.id ? lead : item)) }
      : current);
    if (resetDraft && selectedLeadRef.current === lead.id) setLeadDraft(toLeadDraft(lead));
  };

  const assignmentSaved = (lead: CrmLead) => {
    workspaceMutationRef.current += 1;
    setWorkspace(current => current ? { ...current, leads: current.leads.map(item => item.id === lead.id ? lead : item) } : current);
    // Assignment saves independently; keep any customer/stage edits in the drawer.
  };

  const moveLeadToStage = async (lead: CrmLead, status: LeadStatus) => {
    if (lead.status === status || updatingStageLead) return;
    setUpdatingStageLead(lead.id);
    try {
      const data = await requestJson<{ lead: CrmLead }>(`/api/crm/leads/${lead.id}`, {
        method: 'PATCH', body: JSON.stringify({ status }),
      });
      updateLeadLocally(data.lead);
      toast.success(`Moved to ${LEAD_STATUS_LABELS[status]}`);
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Could not move this lead.');
    } finally {
      setUpdatingStageLead('');
    }
  };

  const saveLead = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedLead || !leadDraft) return;
    setSavingLead(true);
    try {
      const data = await requestJson<{ lead: CrmLead }>(`/api/crm/leads/${selectedLead.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...leadDraft,
          nextFollowUpAt: leadDraft.nextFollowUpAt ? new Date(leadDraft.nextFollowUpAt).toISOString() : null,
        }),
      });
      updateLeadLocally(data.lead);
      toast.success('Lead updated');
      const activityData = await requestJson<{ activities: CrmActivity[] }>(`/api/crm/leads/${selectedLead.id}/activities`);
      if (selectedLeadRef.current === selectedLead.id) setLeadActivities((current) => mergeActivities(current, activityData.activities));
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Could not save lead.');
    } finally {
      setSavingLead(false);
    }
  };

  const addActivity = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedLead) return;
    setSavingActivity(true);
    try {
      const data = await requestJson<{ activity: CrmActivity }>(`/api/crm/leads/${selectedLead.id}/activities`, {
        method: 'POST',
        body: JSON.stringify({ activityType, body: activityBody, outcome: activityOutcome, contactStatus: contactActivityTypes.has(activityType) ? contactStatus : 'not_applicable' }),
      });
      workspaceMutationRef.current += 1;
      if (selectedLeadRef.current === selectedLead.id) {
        setLeadActivities((current) => [data.activity, ...current]);
        setActivityBody('');
        setActivityOutcome('');
        setContactStatus('not_applicable');
      }
      toast.success('Work update added');
      void loadWorkspace(true);
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Could not add work update.');
    } finally {
      setSavingActivity(false);
    }
  };

  const submitManualLead = async (event: FormEvent) => {
    event.preventDefault();
    setAddingLead(true);
    try {
      const data = await requestJson<{ lead: CrmLead }>('/api/crm', {
        method: 'POST',
        body: JSON.stringify(manualLead),
      });
      workspaceMutationRef.current += 1;
      setWorkspace((current) => current ? { ...current, leads: [data.lead, ...current.leads], totalLeadCount: current.totalLeadCount + 1, nextOffset: current.nextOffset === null ? null : current.nextOffset + 1 } : current);
      setManualLead(newManualLead());
      setAddOpen(false);
      toast.success('Lead added to CRM');
      void openLead(data.lead);
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Could not add lead.');
    } finally {
      setAddingLead(false);
    }
  };

  const defaultAssignee = viewer?.userId || activeTeam[0]?.userId || '';
  const openManualLead = useCallback(() => {
    setManualLead({ ...newManualLead(), assignedTo: defaultAssignee });
    setAddOpen(true);
  }, [defaultAssignee]);

  useEffect(() => {
    if (!viewer?.userId || initialQueryApplied.current) return;
    const params = new URLSearchParams(window.location.search);
    const period = params.get('period');
    if (period && period in CRM_PERIODS) setDateFilter({period:period as CrmDateFilter['period'],from:params.get('from') || '',to:params.get('to') || ''});
    if (params.get('source') && params.get('source')! in CRM_SOURCE_LABELS) setChannelFilter(params.get('source')!);
    if (['Very interested','Interested','Exploring','unspecified'].includes(params.get('interest') || '')) setInterestFilter(params.get('interest')!);
    const requestedView = params.get('view');
    if(params.get('q'))setSearch(params.get('q')!);
    if(ownerAccess&&params.get('assignee'))setAssigneeFilter(params.get('assignee')!);
    const allowedViews: LeadView[] = ['all', 'mine', 'unassigned', 'unread', 'due-today', 'overdue', 'no-follow-up', 'incoming', 'staff-fed','quotations','quotation-follow-ups'];
    if (requestedView && allowedViews.includes(requestedView as LeadView)) {
      if (ownerAccess || requestedView === 'quotation-follow-ups' || requestedView === 'quotations' || requestedView === 'mine' || requestedView === 'unread' || requestedView === 'due-today' || requestedView === 'overdue' || requestedView === 'no-follow-up') {
        setView(requestedView as LeadView);
      }
    }
    if (params.get('new') === '1') openManualLead();
    if (params.get('view') || params.get('new')) {
      window.history.replaceState({}, '', window.location.pathname);
    }
    initialQueryApplied.current = true;
  }, [ownerAccess, viewer?.userId, openManualLead]);

  useEffect(()=>{
    if(!viewer?.userId || !initialQueryApplied.current)return;
    const params=new URLSearchParams(window.location.search);
    for(const key of ['period','from','to','source','interest','q'])params.delete(key);
    if(dateFilter.period!=='all')params.set('period',dateFilter.period);
    if(dateFilter.period==='custom'){if(dateFilter.from)params.set('from',dateFilter.from);if(dateFilter.to)params.set('to',dateFilter.to);}
    if(channelFilter!=='all')params.set('source',channelFilter);
    if(interestFilter!=='all')params.set('interest',interestFilter);
    if(search)params.set('q',search);
    window.history.replaceState({},'',window.location.pathname+(params.size?'?'+params.toString():''));
  },[dateFilter,channelFilter,interestFilter,search,viewer?.userId]);

  const addEmployee = async (event: FormEvent) => {
    event.preventDefault();
    setAddingEmployee(true);
    try {
      const data = await requestJson<{ member: CrmTeamMember }>('/api/crm/team', {
        method: 'POST',
        body: JSON.stringify({ displayName: employeeName, email: employeeEmail, password: employeePassword }),
      });
      workspaceMutationRef.current += 1;
      setWorkspace((current) => current ? { ...current, team: [...current.team, data.member] } : current);
      setEmployeeName('');
      setEmployeeEmail('');
      setEmployeePassword('');
      toast.success('Employee login created');
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Could not add employee.');
    } finally {
      setAddingEmployee(false);
    }
  };

  const toggleMember = async (member: CrmTeamMember) => {
    setUpdatingMember(member.userId);
    try {
      const data = await requestJson<{ member: CrmTeamMember }>(`/api/crm/team/${encodeURIComponent(member.userId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !member.active }),
      });
      workspaceMutationRef.current += 1;
      setWorkspace((current) => current ? {
        ...current,
        team: current.team.map((item) => item.userId === data.member.userId ? data.member : item),
      } : current);
      toast.success(data.member.active ? 'Employee activated' : 'Employee access disabled');
    } catch (requestError) {
      toast.error(requestError instanceof Error ? requestError.message : 'Could not update employee.');
    } finally {
      setUpdatingMember('');
    }
  };

  const exportCSV = () => {
    if (!ownerAccess) return;
    const headers = ['Name', 'Phone', 'Email', 'Company', 'Machine', 'Form Source', 'Origin', 'Marketing Channel', 'Campaign', 'UTM Source', 'UTM Medium', 'Keyword / Term', 'Landing Page', 'Stage', 'Category', 'Priority', 'Assigned To', 'Next Follow-up', 'Last Activity', 'Estimated Value', 'Added By', 'Received (IST)', 'Customer interest', 'Requirement'];
    const rows = filteredLeads.map((lead) => [
      lead.name, lead.phone, lead.email, lead.company, lead.machineInterest,
      sourceLabel(lead.source), lead.origin, channelLabel(lead), lead.attribution?.utmCampaign || '', lead.attribution?.utmSource || '', lead.attribution?.utmMedium || '', lead.attribution?.utmTerm || '', lead.attribution?.landingPath || '', LEAD_STATUS_LABELS[lead.status],
      leadTemperatureLabel(lead.temperature), CRM_PRIORITY_LABELS[lead.priority], lead.assigneeName,
      lead.nextFollowUpAt ? formatDateTime(lead.nextFollowUpAt) : '',
      lead.lastActivityAt ? formatDateTime(lead.lastActivityAt) : '',
      lead.estimatedValue ?? '', lead.creatorName, crmArrivalLabel(lead), crmInterest(lead), lead.message,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(escapeCSVCell).join(',')).join('\r\n');
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `spectra-crm-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const staffMembers = team.filter((member) => !isCrmOwnerRole(member.role));
  const activeStaffCount = staffMembers.filter((member) => member.active).length;

  if (loading && !workspace) {
    return <div className={styles.loadingState} role="status"><RefreshCw className={styles.spin} /> Loading all CRM leads{loadProgress.total ? ` (${loadProgress.loaded} of ${loadProgress.total})` : ''}…</div>;
  }

  if (error && !workspace) {
    return (
      <div className={styles.errorState}>
        <AlertTriangle size={26} />
        <div><h1>CRM needs attention</h1><p>{error}</p></div>
        <button className="btn btn-primary" onClick={() => void loadWorkspace()}>Try again</button>
      </div>
    );
  }

  return (
    <div className={styles.crmPage}>
      <div className={styles.pageHeader}>
        <div>
          <div className={styles.eyebrow}><ShieldCheck size={14} /> SALES WORKSPACE <span>/</span> LEADS</div>
          <h1>Lead workspace</h1>
          <p>{ownerAccess ? 'Qualify enquiries, move deals forward, and keep every follow-up visible.' : 'Your assigned enquiries, next steps, and customer conversations.'}</p>
        </div>
        <div className={styles.headerActions}>
          <button className={styles.iconButton} onClick={() => void loadWorkspace(true)} disabled={refreshing} title="Refresh CRM"><RefreshCw size={17} className={refreshing ? styles.spin : ''} /></button>
          {ownerAccess && <button className="btn btn-outline btn-sm" onClick={exportCSV} disabled={!filteredLeads.length}><Download size={16} /> Export view</button>}
          {ownerAccess && <button className="btn btn-outline btn-sm" onClick={() => setTeamOpen(true)}><Users size={16} /> Team ({activeStaffCount}/10)</button>}
          <button className="btn btn-primary btn-sm" onClick={openManualLead}><Plus size={16} /> Add Lead</button>
          {workspace && <CrmImport viewer={workspace.viewer} team={workspace.team} onImported={() => void loadWorkspace(true)} />}
        </div>
      </div>

      {error && <div className={styles.inlineWarning}><AlertTriangle size={16} /> {error}</div>}

      <LeadOverview refreshKey={workspace?.totalLeadCount} onSelect={(period,source='all',interest='all')=>{setTemperatureFilter('all');setDateFilter({period,from:'',to:''});setChannelFilter(source === 'staff-fed' ? 'all' : source);setInterestFilter(interest);setView(source === 'staff-fed' ? 'staff-fed' : 'all');setStageFilter('all');setPriorityFilter('all');setAssigneeFilter('all');setSearch('');}}/>

      {workspace && <EmployeeProgress refreshKey={workspace} onOpen={id=>{const lead=leads.find(item=>item.id===id);if(lead)void openLead(lead);}}/>}
      <div className={styles.kpiGrid}>
        <button className={styles.kpiCard} onClick={()=>{setTemperatureFilter('all');setView('quotations');setStageFilter('all');setSearch('');setDateFilter({period:'all',from:'',to:''});setChannelFilter('all');setInterestFilter('all');setAssigneeFilter('all');setPriorityFilter('all');}}><span className={`${styles.kpiIcon} ${styles.blue}`}><FileText size={20}/></span><span><strong>{leads.filter(hasQuotation).length}</strong><small>Quotations sent</small></span></button>
        <button className={styles.kpiCard} onClick={() => showLeadOrigin('incoming')}><span className={`${styles.kpiIcon} ${styles.blue}`}><Workflow size={20} /></span><span><strong>{stats.new}</strong><small>New leads</small></span></button>
        <button className={styles.kpiCard} onClick={() => showLeadOrigin('staff-fed')}><span className={`${styles.kpiIcon} ${styles.blue}`}><UserPlus size={20} /></span><span><strong>{stats.staffFed}</strong><small>Staff feed leads</small></span></button>
        <button className={styles.kpiCard} onClick={() => { setView('due-today'); setStageFilter('all'); }}><span className={`${styles.kpiIcon} ${styles.amber}`}><CalendarClock size={20} /></span><span><strong>{stats.dueToday}</strong><small>Due today</small></span></button>
        <button className={styles.kpiCard} onClick={() => { setView('overdue'); setStageFilter('all'); }}><span className={`${styles.kpiIcon} ${styles.red}`}><Flame size={20} /></span><span><strong>{stats.overdue}</strong><small>Overdue</small></span></button>
        <button className={styles.kpiCard} onClick={() => { setView('all'); setStageFilter('won'); }}><span className={`${styles.kpiIcon} ${styles.green}`}><CheckCircle2 size={20} /></span><span><strong>{stats.won}</strong><small>Won leads</small></span></button>
        {ownerAccess && <button className={styles.kpiCard} onClick={() => { setView('unassigned'); setStageFilter('all'); }}><span className={`${styles.kpiIcon} ${styles.purple}`}><UserRound size={20} /></span><span><strong>{stats.unassigned}</strong><small>Unassigned</small></span></button>}
      </div>

      <div className={styles.pipelineOverview}>
        <div><span>Open pipeline estimate</span><strong>{formatMoney(stats.pipeline)}</strong><small>{openLeads.length} active leads · values entered by your team</small></div>
        <button type="button" onClick={() => { setView('no-follow-up'); setStageFilter('all'); setAssigneeFilter('all'); }}><CalendarClock size={18} /><span><strong>{stats.noFollowUp} need a follow-up date</strong><small>Schedule the next step for every open enquiry</small></span><ChevronRight size={17} /></button>
      </div>

      {ownerAccess && activeTeam.length > 0 && (
        <section className={styles.teamOverview}>
          <div className={styles.sectionHeading}><div><h2>Team workload</h2><p>Live assignment and pending follow-up overview</p></div><span>{openLeads.length} active leads</span></div>
          <div className={styles.teamStrip}>
            {activeTeam.map((member) => {
              const assigned = openLeads.filter((lead) => lead.assignedTo === member.userId);
              const overdue = assigned.filter(isOverdue).length;
              const won = leads.filter((lead) => lead.assignedTo === member.userId && lead.status === 'won').length;
              const latestWork = workspace?.recentActivities.find((activity) => activity.actorId === member.userId);
              return (
                <button key={member.userId} className={styles.teamCard} onClick={() => { setAssigneeFilter(member.userId); setView('all'); }}>
                  <span className={styles.avatar}>{member.displayName.slice(0, 1).toUpperCase()}</span>
                  <span className={styles.teamCardText}><strong>{member.displayName}</strong><small>{assigned.length} active · {overdue} overdue · {won} won</small><small>{latestWork ? `Latest update: ${formatDateTime(latestWork.createdAt)}` : 'No recent work updates'}</small></span>
                  <ChevronRight size={16} />
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section className={styles.leadsSection}>
        <div className={styles.toolbar}>
          <div className={styles.searchBox}><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, phone, company or machine…" aria-label="Search CRM leads" /></div>
          <div className={styles.viewSwitch} role="group" aria-label="Lead layout">
            <button type="button" aria-pressed={displayMode === 'list'} className={displayMode === 'list' ? styles.viewActive : ''} onClick={() => setDisplayMode('list')}><List size={16} /> List</button>
            <button type="button" aria-pressed={displayMode === 'pipeline'} className={displayMode === 'pipeline' ? styles.viewActive : ''} onClick={() => setDisplayMode('pipeline')}><Columns3 size={16} /> Pipeline</button>
            <button type="button" aria-pressed={displayMode === 'categories'} className={displayMode === 'categories' ? styles.viewActive : ''} onClick={() => setDisplayMode('categories')}><Flame size={16} /> Call categories</button>
          </div>
          <div className={styles.filters}>
            <select value={view} onChange={(event) => setView(event.target.value as LeadView)} aria-label="Lead view">{ownerAccess && <option value="all">All leads</option>}<option value="mine">My leads</option><option value="quotations">Quotations sent</option><option value="quotation-follow-ups">Quotation follow-ups</option><option value="incoming">Incoming enquiries</option><option value="staff-fed">Staff feed leads</option>{ownerAccess && <option value="unassigned">Unassigned</option>}<option value="unread">Unread leads</option><option value="due-today">Due today</option><option value="overdue">Overdue</option><option value="no-follow-up">No follow-up date</option></select>
            <select value={stageFilter} onChange={(event) => setStageFilter(event.target.value as 'all' | LeadStatus)} aria-label="Stage filter"><option value="all">All stages</option>{LEAD_STATUSES.map((status) => <option key={status} value={status}>{LEAD_STATUS_LABELS[status]}</option>)}</select>
            <details className={styles.advancedFilters}>
              <summary>More filters</summary>
              <div className={styles.advancedFilterControls}>
                <select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value as 'all' | CrmPriority)} aria-label="Priority filter"><option value="all">All priorities</option>{CRM_PRIORITIES.map((priority) => <option key={priority} value={priority}>{CRM_PRIORITY_LABELS[priority]}</option>)}</select>
                {ownerAccess && <select value={assigneeFilter} onChange={(event) => setAssigneeFilter(event.target.value)} aria-label="Assignee filter"><option value="all">All team members</option>{activeTeam.map((member) => <option key={member.userId} value={member.userId}>{member.displayName}</option>)}</select>}
                <select value={channelFilter} onChange={(event) => setChannelFilter(event.target.value)} aria-label="Marketing channel filter"><option value="all">All channels</option>{Object.entries(CRM_SOURCE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
                <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Sort leads"><option value="temperature">Call order: Hot, Warm, Cold</option><option value="newest">Newest first</option><option value="follow-up">Follow-up soonest</option><option value="priority">Highest priority</option><option value="value">Highest value</option></select>
              </div>
            </details>
            {(temperatureFilter !== 'all' || search || view !== (ownerAccess ? 'all' : 'mine') || stageFilter !== 'all' || priorityFilter !== 'all' || assigneeFilter !== 'all' || channelFilter !== 'all' || dateFilter.period !== 'all' || interestFilter !== 'all') && <button className={styles.clearFilters} onClick={() => { setTemperatureFilter('all'); setSearch(''); setView(ownerAccess ? 'all' : 'mine'); setStageFilter('all'); setPriorityFilter('all'); setAssigneeFilter('all'); setChannelFilter('all'); setDateFilter({period:'all',from:'',to:''});setInterestFilter('all'); }}>Clear</button>}
          </div>
        </div>

        <LeadDateFilters value={dateFilter} onChange={setDateFilter} source={channelFilter} onSourceChange={setChannelFilter} interest={interestFilter} onInterestChange={setInterestFilter}/>
        <LeadTemperatureFilters leads={leads} value={temperatureFilter} onChange={setTemperatureFilter} canViewBogus={viewer?.canViewAllLeads === true}/>
        <div className={styles.listHeading}><span>{filteredLeads.length} of {leads.length} leads</span><small>Auto-refreshes every 30 seconds · Arrival dates in IST</small></div>
        {displayMode === 'list' && <LeadListPagination page={currentListPage} total={filteredLeads.length} onChange={setListPage} />}

        {filteredLeads.length === 0 ? (
          <div className={styles.emptyState}><Users size={30} /><h2>No leads found</h2><p>Adjust the filters or add a staff enquiry to the CRM.</p><button className="btn btn-primary btn-sm" onClick={openManualLead}><Plus size={16} /> Add Lead</button></div>
        ) : displayMode === 'categories' ? (
          <LeadTemperatureBoard leads={filteredLeads} canViewBogus={viewer?.canViewAllLeads === true} onOpen={lead => void openLead(lead)} onUpdate={lead => updateLeadLocally(lead, false)}/>
        ) : displayMode === 'pipeline' ? (
          <div className={styles.pipelineBoard} aria-label="Sales pipeline">
            {LEAD_STATUSES.filter((status) => status !== 'spam').map((status) => {
              const stageLeads = filteredLeads.filter((lead) => lead.status === status);
              const stageValue = stageLeads.reduce((total, lead) => total + (lead.estimatedValue || 0), 0);
              return <section className={`${styles.pipelineColumn} ${styles[`pipeline_${status}`]}`} key={status} aria-labelledby={`stage-${status}`}>
                <header><span><i /><strong id={`stage-${status}`}>{LEAD_STATUS_LABELS[status]}</strong></span><b>{stageLeads.length}</b><small>{formatMoney(stageValue)}</small></header>
                <div className={styles.pipelineCards}>
                  {stageLeads.map((lead) => <article className={styles.pipelineCard} key={lead.id}>
                    <button type="button" className={styles.pipelineCardMain} onClick={() => void openLead(lead)}>
                      <span className={styles.pipelineCardTitle}><strong>{lead.name}</strong>{!lead.read && <i aria-label="New lead" />}</span>
                      <span className={styles.pipelineCardCompany}>{lead.company || lead.email || lead.phone || 'Contact details missing'}</span>
                      <span className={styles.pipelineCardInterest}>{lead.machineInterest || 'General enquiry'}</span>
                      <span className={styles.pipelineCardMeta}><span>{channelLabel(lead)}</span><b>{formatMoney(lead.estimatedValue)}</b></span>
                      <span className={styles.pipelineCardOwner}><span className={styles.miniAvatar}>{lead.assigneeName.slice(0, 1).toUpperCase()}</span>{lead.assigneeName}<span>{lead.nextFollowUpAt ? `Follow-up ${formatDateTime(lead.nextFollowUpAt)}` : 'Follow-up not set'}</span></span>
                    </button>
                    {ownerAccess && <QuickAssign lead={lead} team={team} onAssigned={assignmentSaved} disabled={savingLead} />}
                    <LeadTemperature lead={lead} onUpdate={lead => updateLeadLocally(lead, false)}/>
                    <label className={styles.pipelineMove}>Move to<select aria-label={`Move ${lead.name} to another stage`} value={lead.status} disabled={updatingStageLead === lead.id} onChange={(event) => void moveLeadToStage(lead, event.target.value as LeadStatus)}>{LEAD_STATUSES.filter((item) => item !== 'spam').map((item) => <option key={item} value={item}>{LEAD_STATUS_LABELS[item]}</option>)}</select></label>
                  </article>)}
                  {stageLeads.length === 0 && <p className={styles.pipelineEmpty}>No leads in this stage</p>}
                </div>
              </section>;
            })}
          </div>
        ) : (
          <div className={styles.leadTable}>
            <div className={styles.tableHeader}><span>Customer · Source · Received</span><span>Requirement &amp; interest</span><span>Assigned to</span><span>Lead category</span><span>Stage</span><span>Next follow-up</span><span /></div>
            {visibleLeads.map((lead) => (
              <article key={lead.id} className={`${styles.leadRow} ${!lead.read ? styles.unreadLead : ''} ${isOverdue(lead) ? styles.overdueLead : ''}`} onClick={() => void openLead(lead)}>
                <div className={styles.customerCell}><div className={styles.rowTitle}><button type="button" className={styles.rowOpen} aria-label={`Open lead: ${lead.name}`} onClick={event=>{event.stopPropagation();void openLead(lead);}}>{lead.name}</button>{!lead.read && <span className={styles.newDot}>New</span>}</div><span>{lead.company || lead.phone || lead.email || 'No company'}</span><small>{channelLabel(lead)}</small><small>{crmArrivalLabel(lead)}</small>{lead.attribution?.utmCampaign && <small title={lead.attribution.utmCampaign}>Campaign: {lead.attribution.utmCampaign}</small>}</div>
                <div className={styles.requirementCell}><strong title={crmRequirement(lead)}>{crmRequirement(lead)}</strong>{crmInterest(lead) && <span className={overviewStyles.interest} title="Customer-submitted answer">{crmInterest(lead)}</span>}<span>{formatMoney(lead.estimatedValue)}</span><small className={`${styles.priority} ${styles[`priority_${lead.priority}`]}`}>{CRM_PRIORITY_LABELS[lead.priority]}</small></div>
                <div className={styles.ownerCell}>{ownerAccess ? <QuickAssign lead={lead} team={team} onAssigned={assignmentSaved} disabled={savingLead} /> : <><span className={styles.miniAvatar}>{lead.assigneeName.slice(0, 1).toUpperCase()}</span><span>{lead.assigneeName}</span></>}</div>
                <div className={styles.temperatureCell}><LeadTemperature lead={lead} onUpdate={lead => updateLeadLocally(lead, false)}/></div>
                <div><span className={`${styles.statusBadge} ${styles[`status_${lead.status}`]}`}>{LEAD_STATUS_LABELS[lead.status]}</span></div>
                <div className={`${styles.followUpCell} ${isOverdue(lead) ? styles.followUpOverdue : ''}`}><CalendarClock size={15} /><span>{lead.nextFollowUpAt ? formatDateTime(lead.nextFollowUpAt) : 'Not scheduled'}</span></div>
                <ChevronRight size={18} className={styles.rowChevron} />
              </article>
            ))}
          </div>
        )}
        {displayMode === 'list' && <LeadListPagination page={currentListPage} total={filteredLeads.length} onChange={setListPage} />}
      </section>

      {ownerAccess && workspace?.recentActivities.length ? (
        <section className={styles.activityFeed}>
          <div className={styles.sectionHeading}><div><h2>Latest team activity</h2><p>Who worked on which lead</p></div><Activity size={20} /></div>
          <div className={styles.activityGrid}>
            {workspace.recentActivities.slice(0, 12).map((activity) => (
              <button key={activity.id} className={styles.activityCard} onClick={() => { const lead = leads.find((item) => item.id === activity.leadId); if (lead) void openLead(lead); }}>
                <span className={styles.activityMarker} /><span><strong>{activity.actorName}</strong> · {activityLabel(activity.activityType)}<small>{activity.leadName} · {formatDateTime(activity.createdAt)}</small></span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {addOpen && (
        <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAddOpen(false); }}>
          <section className={styles.modal} data-crm-dialog tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="add-lead-title">
            <div className={styles.modalHeader}><div><h2 id="add-lead-title">Add staff lead</h2><p>Phone, WhatsApp, referral or marketplace enquiry</p></div><button className={styles.closeButton} onClick={() => setAddOpen(false)} aria-label="Close"><X /></button></div>
            <form onSubmit={submitManualLead} className={styles.formGrid}>
              <label><span>Customer name *</span><input autoFocus value={manualLead.name} onChange={(event) => setManualLead({ ...manualLead, name: event.target.value })} required /></label>
              <label><span>Phone</span><input value={manualLead.phone} onChange={(event) => setManualLead({ ...manualLead, phone: event.target.value })} placeholder="+91 98765 43210" /></label>
              <label><span>Email</span><input type="email" value={manualLead.email} onChange={(event) => setManualLead({ ...manualLead, email: event.target.value })} /></label>
              <label><span>Company</span><input value={manualLead.company} onChange={(event) => setManualLead({ ...manualLead, company: event.target.value })} /></label>
              <label className={styles.fullField}><span>Machine / requirement</span><input value={manualLead.machineInterest} onChange={(event) => setManualLead({ ...manualLead, machineInterest: event.target.value })} placeholder="e.g. Band sealer, 500 pouches/hour" /></label>
              <label><span>Lead source</span><select value={manualLead.source} onChange={(event) => setManualLead({ ...manualLead, source: event.target.value as CrmManualSource })}>{CRM_MANUAL_SOURCES.map((source) => <option key={source} value={source}>{CRM_MANUAL_SOURCE_LABELS[source]}</option>)}</select></label>
              <label><span>Priority</span><select value={manualLead.priority} onChange={(event) => setManualLead({ ...manualLead, priority: event.target.value as CrmPriority })}>{CRM_PRIORITIES.map((priority) => <option key={priority} value={priority}>{CRM_PRIORITY_LABELS[priority]}</option>)}</select></label>
              <label><span>Estimated value (₹)</span><input type="number" min="0" step="1000" value={manualLead.estimatedValue} onChange={(event) => setManualLead({ ...manualLead, estimatedValue: event.target.value })} /></label>
              {ownerAccess && <label><span>Assign to</span><select value={manualLead.assignedTo} onChange={(event) => setManualLead({ ...manualLead, assignedTo: event.target.value })}>{activeTeam.map((member) => <option key={member.userId} value={member.userId}>{member.displayName}</option>)}</select></label>}
              <label className={styles.fullField}><span>Customer requirement / first note</span><textarea rows={4} value={manualLead.message} onChange={(event) => setManualLead({ ...manualLead, message: event.target.value })} placeholder="What does the customer need?" /></label>
              <p className={styles.formHint}>Customer name plus phone or email is required.</p>
              <div className={styles.modalActions}><button type="button" className="btn btn-outline" onClick={() => setAddOpen(false)}>Cancel</button><button className="btn btn-primary" disabled={addingLead}>{addingLead ? 'Adding…' : 'Add to CRM'}</button></div>
            </form>
          </section>
        </div>
      )}

      {teamOpen && ownerAccess && (
        <div className={styles.modalBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setTeamOpen(false); }}>
          <section className={`${styles.modal} ${styles.teamModal}`} data-crm-dialog tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="team-title">
            <div className={styles.modalHeader}><div><h2 id="team-title">CRM team</h2><p>{activeStaffCount} of 10 employee accounts active</p></div><button className={styles.closeButton} onClick={() => setTeamOpen(false)} aria-label="Close"><X /></button></div>
            <form className={styles.employeeForm} onSubmit={addEmployee}>
              <div className={styles.employeeFormTitle}><UserPlus size={18} /><strong>Create employee login</strong></div>
              <label><span>Name</span><input value={employeeName} onChange={(event) => setEmployeeName(event.target.value)} required /></label>
              <label><span>Email</span><input type="email" value={employeeEmail} onChange={(event) => setEmployeeEmail(event.target.value)} required /></label>
              <label><span>Temporary password</span><input type="password" autoComplete="new-password" minLength={10} value={employeePassword} onChange={(event) => setEmployeePassword(event.target.value)} required placeholder="Minimum 10 characters" /></label>
              <button className="btn btn-primary" disabled={addingEmployee || activeStaffCount >= 10}>{addingEmployee ? 'Creating…' : 'Create login'}</button>
              <p>Share the temporary password privately. The employee signs in at <strong>/admin/login</strong>.</p>
            </form>
            <div className={styles.memberList}>
              {team.map((member) => (
                <div key={member.userId} className={styles.memberRow}>
                  <span className={styles.avatar}>{member.displayName.slice(0, 1).toUpperCase()}</span>
                  <span className={styles.memberIdentity}><strong>{member.displayName}</strong><small>{member.email}</small></span>
                  <span className={styles.memberRole}>{!member.active ? 'Disabled' : isCrmOwnerRole(member.role) ? 'Owner' : 'Sales staff'}</span>
                  {!isCrmOwnerRole(member.role) && <button className={member.active ? styles.disableButton : styles.enableButton} disabled={updatingMember === member.userId} onClick={() => void toggleMember(member)}>{updatingMember === member.userId ? 'Saving…' : member.active ? 'Disable' : 'Enable'}</button>}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {selectedLead && leadDraft && (
        <div className={styles.drawerBackdrop} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedLeadId(''); }}>
          <aside className={styles.drawer} data-crm-dialog tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="lead-detail-title">
            <div className={styles.drawerHeader}><div><span className={`${styles.statusBadge} ${styles[`status_${selectedLead.status}`]}`}>{LEAD_STATUS_LABELS[selectedLead.status]}</span><h2 id="lead-detail-title">{selectedLead.name}</h2><p>{selectedLead.company || sourceLabel(selectedLead.source)}</p></div><button className={styles.closeButton} onClick={() => setSelectedLeadId('')} aria-label="Close lead"><X /></button></div>
            {workspace?.capabilities.permanentLeadDeletion && <DeleteLead lead={selectedLead} onDeleted={()=>{workspaceMutationRef.current++;setWorkspace(current=>current?{...current,leads:current.leads.filter(lead=>lead.id!==selectedLead.id),recentActivities:current.recentActivities.filter(activity=>activity.leadId!==selectedLead.id),totalLeadCount:Math.max(0,current.totalLeadCount-1)}:current);setSelectedLeadId('');setLeadActivities([]);toast.success('Lead permanently deleted');void loadWorkspace(true);}}/>}
            {viewer && <ShareLead lead={selectedLead} viewer={viewer}/>}<p className={overviewStyles.meta}>{crmSourceLabel(selectedLead)} · Received {crmArrivalLabel(selectedLead)}{crmInterest(selectedLead) ? ` · ${crmInterest(selectedLead)} (customer answer)` : ''}</p><CrmCommunications key={selectedLead.id} lead={selectedLead} emailSending={workspace?.capabilities?.emailSending === true} whatsappSending={workspace?.capabilities?.whatsappSending === true} whatsappTemplateSending={workspace?.capabilities?.whatsappTemplateSending === true} whatsappTemplateName={workspace?.capabilities?.whatsappTemplateName || null} phoneCalling={workspace?.capabilities?.phoneCalling === true} requestIds={communicationRequestIds.current} onActivity={(activity) => {
              workspaceMutationRef.current += 1;
              if (selectedLeadRef.current === activity.leadId) setLeadActivities((current) => [activity, ...current.filter((item) => item.id !== activity.id)]);
              void loadWorkspace(true);
            }} />

            <section className={styles.attributionPanel} aria-labelledby="lead-attribution-title">
              <div className={styles.sectionHeading}><h2 id="lead-attribution-title">Lead attribution</h2><span>{channelLabel(selectedLead)}</span></div>
              <dl className={styles.attributionGrid}>
                <div><dt>Enquiry form / source</dt><dd>{sourceLabel(selectedLead.source)}</dd></div>
                <div><dt>Campaign</dt><dd>{selectedLead.attribution?.utmCampaign || 'Not supplied'}</dd></div>
                <div><dt>Source / medium</dt><dd>{[selectedLead.attribution?.utmSource, selectedLead.attribution?.utmMedium].filter(Boolean).join(' / ') || 'Not supplied'}</dd></div>
                <div><dt>Keyword / term</dt><dd>{selectedLead.attribution?.utmTerm || 'Not supplied by source'}</dd></div>
                <div><dt>Landing page</dt><dd>{selectedLead.attribution?.landingPath || 'Not captured'}</dd></div>
                <div><dt>Referring website</dt><dd>{selectedLead.attribution?.referrer || 'Not captured'}</dd></div>
                <div><dt>Ad click identifier</dt><dd>{selectedLead.attribution?.gclid ? 'Google click ID captured' : selectedLead.attribution?.gbraid ? 'Google GBRAID captured' : selectedLead.attribution?.wbraid ? 'Google WBRAID captured' : selectedLead.attribution?.msclkid ? 'Microsoft click ID captured' : 'Not captured'}</dd></div>
                {selectedLead.attribution?.firstTouch && <div><dt>First visit campaign</dt><dd>{selectedLead.attribution.firstTouch.utmCampaign || selectedLead.attribution.firstTouch.utmSource || selectedLead.attribution.firstTouch.landingPath || 'Direct visit'}</dd></div>}
              </dl>
            </section>

            <QuotationSent lead={selectedLead} onUpdate={lead=>{updateLeadLocally(lead);void loadWorkspace(true);}}/>
            <div className={styles.formGrid}><LeadTemperature lead={selectedLead} onUpdate={lead => updateLeadLocally(lead, false)} showHelp/></div>
            <form onSubmit={saveLead} className={styles.drawerForm}>
              <div className={styles.drawerSectionTitle}><Workflow size={17} /><strong>Sales progress</strong></div>
              <div className={styles.formGrid}>
                <label><span>Stage</span><select value={leadDraft.status} onChange={(event) => setLeadDraft({ ...leadDraft, status: event.target.value as LeadStatus })}>{LEAD_STATUSES.map((status) => <option key={status} value={status}>{LEAD_STATUS_LABELS[status]}</option>)}</select></label>
                <label><span>Priority</span><select value={leadDraft.priority} onChange={(event) => setLeadDraft({ ...leadDraft, priority: event.target.value as CrmPriority })}>{CRM_PRIORITIES.map((priority) => <option key={priority} value={priority}>{CRM_PRIORITY_LABELS[priority]}</option>)}</select></label>
                <label className={styles.fullField}><span>Next follow-up (your local time)</span><div className={styles.inlineInput}><input type="datetime-local" value={leadDraft.nextFollowUpAt} onChange={(event) => setLeadDraft({ ...leadDraft, nextFollowUpAt: event.target.value })} />{leadDraft.nextFollowUpAt && <button type="button" onClick={() => setLeadDraft({ ...leadDraft, nextFollowUpAt: '' })}>Clear</button>}</div><span className={styles.followUpShortcuts}>{[1, 3, 7].map((days) => <button key={days} type="button" onClick={() => { const next = new Date(); next.setDate(next.getDate() + days); next.setHours(10, 0, 0, 0); setLeadDraft({ ...leadDraft, nextFollowUpAt: toLocalDateTimeValue(next.toISOString()) }); }}>{days === 1 ? 'Tomorrow, 10 AM' : `In ${days} days, 10 AM`}</button>)}</span></label>
                <label><span>Estimated value (₹)</span><input type="number" min="0" step="1000" value={leadDraft.estimatedValue} onChange={(event) => setLeadDraft({ ...leadDraft, estimatedValue: event.target.value })} /></label>
                {ownerAccess && <div><span>Assigned employee · saves immediately</span><QuickAssign lead={selectedLead} team={team} onAssigned={assignmentSaved} disabled={savingLead}/></div>}
              </div>

              <div className={styles.drawerSectionTitle}><UserRound size={17} /><strong>Customer &amp; requirement</strong></div>
              <div className={styles.formGrid}>
                <label><span>Name</span><input value={leadDraft.name} onChange={(event) => setLeadDraft({ ...leadDraft, name: event.target.value })} required /></label>
                <label><span>Company</span><input value={leadDraft.company} onChange={(event) => setLeadDraft({ ...leadDraft, company: event.target.value })} /></label>
                <label><span>Phone</span><input value={leadDraft.phone} onChange={(event) => setLeadDraft({ ...leadDraft, phone: event.target.value })} /></label>
                <label><span>Email</span><input type="email" value={leadDraft.email} onChange={(event) => setLeadDraft({ ...leadDraft, email: event.target.value })} /></label>
                <label className={styles.fullField}><span>Machine / requirement</span><input value={leadDraft.machineInterest} onChange={(event) => setLeadDraft({ ...leadDraft, machineInterest: event.target.value })} /></label>
                <label className={styles.fullField}><span>Original requirement</span><textarea rows={3} value={leadDraft.message} onChange={(event) => setLeadDraft({ ...leadDraft, message: event.target.value })} /></label>
              </div>
              <div className={styles.leadMeta}><span>Source: <strong>{sourceLabel(selectedLead.source)}</strong></span><span>Added by: <strong>{selectedLead.creatorName}</strong></span><span>Created: <strong>{formatDateTime(selectedLead.createdAt)}</strong></span></div>
              <button className="btn btn-primary" disabled={savingLead}>{savingLead ? 'Saving changes…' : 'Save lead changes'}</button>
            </form>

            <section className={styles.workLog}>
              <div className={styles.drawerSectionTitle}><StickyNote size={17} /><strong>Add work update</strong></div>
              <form onSubmit={addActivity} className={styles.activityForm}>
                <select value={activityType} onChange={(event) => { setActivityType(event.target.value as CrmActivityType); setContactStatus('not_applicable'); }} aria-label="Work type">{CRM_ACTIVITY_TYPES.map((type) => <option key={type} value={type}>{CRM_ACTIVITY_LABELS[type]}</option>)}</select>
                {contactActivityTypes.has(activityType) && <select value={contactStatus} onChange={(event) => setContactStatus(event.target.value as typeof contactStatus)} aria-label="Contact result"><option value="not_applicable">No contact result recorded</option><option value="attempted">Attempted / no response</option><option value="completed">Contact completed</option></select>}
                <textarea rows={3} value={activityBody} onChange={(event) => setActivityBody(event.target.value)} required placeholder="What work was done? What did the customer say?" />
                <div className={styles.activityFormFooter}><input value={activityOutcome} onChange={(event) => setActivityOutcome(event.target.value)} placeholder="Outcome (optional)" /><button className="btn btn-primary btn-sm" disabled={savingActivity}><Send size={15} /> {savingActivity ? 'Adding…' : 'Add update'}</button></div>
              </form>
              <div className={styles.timeline}>
                {activitiesLoading ? <p className={styles.muted}>Loading work history…</p> : leadActivities.length === 0 ? <p className={styles.muted}>No work updates yet.</p> : leadActivities.map((activity) => (
                  <div className={styles.timelineItem} key={activity.id}><span className={styles.timelineDot} /><div><div className={styles.timelineTop}><strong>{activityLabel(activity.activityType)}</strong><time>{formatDateTime(activity.createdAt)}</time></div>{activityEvidence(activity) && <span className={styles.activityEvidence}>{activityEvidence(activity)}</span>}<p>{activity.body}</p>{activity.activityType === 'call_recording' && typeof activity.metadata.callRequestId === 'string' && <audio controls preload="none" src={`/api/crm/leads/${encodeURIComponent(selectedLead.id)}/recordings/${encodeURIComponent(activity.metadata.callRequestId)}`} aria-label={`Call recording for ${selectedLead.name}`} />}{activity.outcome && <span className={styles.outcome}>Outcome: {activity.outcome}</span>}<small>{activity.actorName}</small></div></div>
                ))}
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
