'use client';

import type { Session } from 'next-auth';
import { disablePhoneAlerts } from '@/components/admin/MobileAppSettings';
import { SessionProvider, signOut, useSession } from 'next-auth/react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  CalendarDays,
  Download,
  FileText,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  ArrowLeft,
  MoreHorizontal,
  ShieldCheck,
  Package,
  Users,
} from 'lucide-react';
import { COMPANY_INFO } from '@/lib/data';
import { isCrmOwnerRole } from '@/lib/crm-types';
import styles from './layout.module.css';
import { WorkTrackingProvider, WorkTrackingStatus } from '@/components/admin/WorkTracking';
import FollowUpAlerts from '@/components/admin/FollowUpAlerts';
import AppUpdateNotice from '@/components/admin/AppUpdateNotice';

type AdminShellProps = {
  children: React.ReactNode;
  session: Session | null;
  canAccessDeveloper: boolean;
};

function AdminShellInner({
  children,
  canAccessDeveloper,
}: Omit<AdminShellProps, 'session'>) {
  const { data: session, status } = useSession();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);

  const handleSignOut = async () => {
    await disablePhoneAlerts().catch(() => undefined);
    setSidebarOpen(false);
    if (canAccessDeveloper) {
      await fetch('/api/admin/developer/pin', {
        method: 'DELETE',
        credentials: 'same-origin',
      }).catch(() => undefined);
    }
    await signOut({ redirect: false });
    window.location.assign('/admin/login');
  };

  useEffect(() => {
    if (pathname === '/admin/login' || pathname === '/admin/login/') return;

    if (status === 'unauthenticated') {
      window.location.assign('/admin/login');
    }
  }, [pathname, status]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const previous = document.body.style.overflow;
    const previousFocus = document.activeElement;
    document.body.style.overflow = 'hidden';
    sidebarRef.current?.querySelector<HTMLAnchorElement>('a[href]')?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSidebarOpen(false);
      if (event.key === 'Tab') {
        const controls = sidebarRef.current?.querySelectorAll<HTMLElement>('a[href],button:not(:disabled)');
        if (!controls?.length) return;
        const first = controls[0], last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', close);
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', close); if (previousFocus instanceof HTMLElement) previousFocus.focus(); };
  }, [sidebarOpen]);

  const hiddenSiteChrome = (
    <style jsx global>{`
      #site-navbar,
      #site-footer,
      #site-whatsapp,
      #site-chat-widget {
        display: none !important;
      }
    `}</style>
  );

  if (pathname === '/admin/login' || pathname === '/admin/login/') {
    return <>{hiddenSiteChrome}{children}</>;
  }

  if (status === 'loading') {
    return <div className={styles.loading}>Loading secure admin…</div>;
  }
  if (pathname === '/admin/mobile' || pathname === '/admin/mobile/') {
    return <>{hiddenSiteChrome}{children}</>;
  }

  const isNavItemActive = (href: string) =>
    href === '/admin'
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  const adminName = session?.user?.name || 'Admin';
  const adminEmail = session?.user?.email || 'Authenticated admin';
  const ownerAccess = isCrmOwnerRole(session?.user?.role);
  const navItems = ownerAccess
    ? [
        { href: '/admin', icon: <LayoutDashboard size={20} />, label: 'Dashboard' },
        { href: '/admin/leads', icon: <Users size={20} />, label: 'Sales CRM' },
        { href: '/admin/follow-ups', icon: <Bell size={20} />, label: 'Follow-up queue' },
        { href: '/admin/machine-drawings', icon: <FileText size={20} />, label: 'Machine PDF drawings' },
        { href: '/admin/operations', icon: <Activity size={20} />, label: 'Team action centre' },
        { href: '/admin/integrations', icon: <Activity size={20} />, label: 'Ads & Conversations' },
        { href: '/admin/meetings', icon: <CalendarDays size={20} />, label: 'Meetings' },
        { href: '/admin/categories', icon: <LayoutGrid size={20} />, label: 'Categories' },
        { href: '/admin/products', icon: <Package size={20} />, label: 'Products' },
        { href: '/admin/settings', icon: <Download size={20} />, label: 'Catalog' },
        { href: '/admin/blogs', icon: <FileText size={20} />, label: 'Blogs' },
        ...(canAccessDeveloper
          ? [{ href: '/admin/developer', icon: <Activity size={20} />, label: 'Developer (PIN)' }]
          : []),
      ]
    : [{ href: '/admin/leads', icon: <Users size={20} />, label: 'My Sales CRM' }, { href: '/admin/follow-ups', icon: <Bell size={20} />, label: 'My follow-ups' }];

  const mobileItems = [
    { href: '/admin/mobile', label: 'Leads', icon: Users },
    { href: '/admin/follow-ups', label: 'Follow-ups', icon: Bell },
    ...(ownerAccess ? [{ href: '/admin/integrations', label: 'Ads', icon: Activity }, { href: '/admin/meetings', label: 'Meetings', icon: CalendarDays }] : []),
    ...(canAccessDeveloper ? [{ href: '/admin/developer', label: 'Developer', icon: ShieldCheck }] : []),
  ];
  const pageName = navItems.find(item => isNavItemActive(item.href))?.label || 'Workspace';

  return (
    <div className={styles.adminLayout}>
      {hiddenSiteChrome}

      <aside ref={sidebarRef} id="admin-navigation" className={`${styles.sidebar} ${sidebarOpen ? styles.sidebarOpen : ''}`}>
        <div className={styles.sidebarHeader}>
          <div className={styles.logoImageWrap}>
            <Image
              src={COMPANY_INFO.displayLogoPath}
              alt={COMPANY_INFO.name}
              width={1632}
              height={607}
              className={styles.logoImage}
              priority
              sizes="120px"
            />
          </div>
          <div>
            <span className={styles.logoName}>Admin Panel</span>
            <span className={styles.logoTag}>Spectra Pack</span>
          </div>
        </div>

        <nav className={styles.sidebarNav} aria-label="Admin workspace">
          <span className={styles.navGroupLabel}>Sales workspace</span>
          {navItems.slice(0, ownerAccess ? 4 : 2).map((item) => (
            <Link key={item.href} href={item.href}
              className={`${styles.navItem} ${isNavItemActive(item.href) ? styles.navItemActive : ''}`}
              onClick={() => setSidebarOpen(false)}>{item.icon}<span>{item.label}</span></Link>
          ))}
          {ownerAccess && <>
            <span className={styles.navGroupLabel}>Website management</span>
            {navItems.slice(4).map((item) => (
              <Link key={item.href} href={item.href}
                className={`${styles.navItem} ${isNavItemActive(item.href) ? styles.navItemActive : ''}`}
                onClick={() => setSidebarOpen(false)}>{item.icon}<span>{item.label}</span></Link>
            ))}
          </>}
        </nav>

        <div className={styles.sidebarFooter}>
          <div className={styles.userInfo}>
            <span>{adminName}</span>
            <span className={styles.userEmail}>{adminEmail}</span>
            <span className={styles.rolePill}>{ownerAccess ? 'Owner' : 'Sales staff'}</span>
          </div>
          <button type="button" className={styles.logoutBtn} onClick={() => void handleSignOut()}>
            <LogOut size={18} /> Sign Out
          </button>
        </div>
      </aside>

      <div className={styles.mainContent}>
        <header className={styles.topBar}>
          <Link href="/admin/mobile?tab=workspace" className={styles.backToApp} aria-label="Back to mobile workspace"><ArrowLeft size={22}/></Link>
          <button
            type="button"
            className={styles.menuToggle}
            aria-label="Toggle admin navigation"
            aria-expanded={sidebarOpen}
            aria-controls="admin-navigation"
            onClick={() => setSidebarOpen((open) => !open)}
          >
            <Menu size={24} />
          </button>
          <span className={styles.workspaceTitle}><span className={styles.desktopTitle}>Spectra Pack / </span>{pageName}</span>
          <div className={styles.desktopTracking}><WorkTrackingStatus /></div>
          <Link href="/" className={styles.viewSite} target="_blank" rel="noopener noreferrer">
            View Website →
          </Link>
        </header>
        <div className={styles.contentArea}>{children}</div>
      </div>

      <nav className={styles.mobileTabs} aria-label="App navigation">
        {mobileItems.map(({href,label,icon:Icon}) => <Link key={href} href={href} aria-current={isNavItemActive(href) ? 'page' : undefined}><Icon size={22}/><span>{label}</span></Link>)}
        <button type="button" onClick={() => setSidebarOpen(open => !open)} aria-expanded={sidebarOpen} aria-controls="admin-navigation"><MoreHorizontal size={22}/><span>More</span></button>
      </nav>

      {sidebarOpen && (
        <button
          type="button"
          className={styles.overlay}
          aria-label="Close admin navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}
    </div>
  );
}


export default function AdminShell({
  children,
  session,
  canAccessDeveloper,
}: AdminShellProps) {
  return (
    <SessionProvider session={session} refetchOnWindowFocus={false}>
      <FollowUpAlerts />
      <AppUpdateNotice />
      <WorkTrackingProvider><AdminShellInner canAccessDeveloper={canAccessDeveloper}>
        {children}
      </AdminShellInner></WorkTrackingProvider>
    </SessionProvider>
  );
}
