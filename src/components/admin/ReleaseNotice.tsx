'use client';
import {useEffect,useState} from 'react';
import Link from 'next/link';
import styles from './LeadOverview.module.css';
export default function ReleaseNotice(){
 const [release,setRelease]=useState<{id:string;title:string;notes:string}|null>(null);
 useEffect(()=>{const c=new AbortController();const check=async()=>{if(document.visibilityState!=='visible')return;try{const r=await fetch('/api/crm/release',{cache:'no-store',signal:c.signal});if(!r.ok)return;const d=await r.json();if(sessionStorage.getItem('spectra-release-dismissed')!==d.id)setRelease(d);}catch{}};void check();const timer=setInterval(()=>void check(),60000);return()=>{c.abort();clearInterval(timer);};},[]);
 if(!release)return null;
 return <aside className={styles.share} aria-label="CRM update"><strong>{release.title}</strong><p>{release.notes}</p><div className={styles.shareActions}><Link className={styles.action} href="/admin/mobile?tab=profile">Updates & notification settings</Link><button className={styles.action} onClick={()=>{sessionStorage.setItem('spectra-release-dismissed',release.id);setRelease(null);}}>Dismiss update</button></div></aside>;
}
