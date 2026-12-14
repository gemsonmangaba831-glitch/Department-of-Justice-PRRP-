import React, { useEffect, useRef, useState } from 'react';
import {
  Shield,
  Gavel,
  Scale,
  BookOpen,
  Lock,
  Minus,
  X,
  LogOut,
  LayoutGrid,
  Maximize2,
  Minimize2,
  ChevronLeft,
  FileText,
  Users,
  Send,
  Building2,
  Settings,
  ExternalLink,
} from 'lucide-react';
import type {
  CaseRecord,
  DesktopAppId,
  DiscordInquiry,
  DojPage,
  PublicUser,
  RtcOrderDocument,
} from '../types.ts';
import { formatRoleLabel } from '../utils/api.ts';
import { localSwitchDojScRole } from '../utils/localDb.ts';
import { DojSeal } from './DojSeal.tsx';
import { DojPortalApp } from './DojPortalApp.tsx';
import { CidgApp } from './CidgApp.tsx';
import { RtcApp } from './RtcApp.tsx';
import { RtcOrderApp } from './RtcOrderApp.tsx';
import { SupremeCourtApp } from './SupremeCourtApp.tsx';

interface DesktopShellProps {
  user: PublicUser;
  token: string;
  cases: CaseRecord[];
  inquiries: DiscordInquiry[];
  rtcOrders: RtcOrderDocument[];
  onRefreshCases: () => Promise<void>;
  onRefreshInquiries: () => Promise<void>;
  onRefreshOrders: () => Promise<void>;
  onSessionUpdate: (nextToken: string, nextUser: PublicUser) => void;
  onLogout: () => void;
}

interface AppWindowState {
  isOpen: boolean;
  isMinimized: boolean;
  isMaximized: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
}

const APP_IDS: DesktopAppId[] = ['doj', 'cidg', 'rtc', 'rtc_order', 'supreme_court'];
const DOJ_DISCORD_URL = 'https://discord.gg/TcHRszaBU';

function DiscordMark({ className = 'w-7 h-7' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z" />
    </svg>
  );
}

function getDefaultWindowGeometry(
  appId: DesktopAppId
): Omit<AppWindowState, 'isOpen' | 'isMinimized' | 'isMaximized' | 'zIndex'> {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  const offsets: Record<DesktopAppId, { dx: number; dy: number }> = {
    doj: { dx: 120, dy: 28 },
    cidg: { dx: 155, dy: 52 },
    rtc: { dx: 190, dy: 76 },
    rtc_order: { dx: 210, dy: 90 },
    supreme_court: { dx: 225, dy: 100 },
  };

  const width = Math.max(360, Math.min(1080, vw - 160));
  const height = Math.max(360, Math.min(680, vh - 120));
  const maxX = Math.max(12, vw - width - 16);
  const maxY = Math.max(12, vh - height - 64);

  return {
    x: Math.min(offsets[appId].dx, maxX),
    y: Math.min(offsets[appId].dy, maxY),
    width,
    height,
  };
}

function createInitialWindows(): Record<DesktopAppId, AppWindowState> {
  return {
    doj: {
      ...getDefaultWindowGeometry('doj'),
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 10,
    },
    cidg: {
      ...getDefaultWindowGeometry('cidg'),
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 10,
    },
    rtc: {
      ...getDefaultWindowGeometry('rtc'),
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 10,
    },
    rtc_order: {
      ...getDefaultWindowGeometry('rtc_order'),
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 10,
    },
    supreme_court: {
      ...getDefaultWindowGeometry('supreme_court'),
      isOpen: false,
      isMinimized: false,
      isMaximized: false,
      zIndex: 10,
    },
  };
}

export const DesktopShell: React.FC<DesktopShellProps> = ({
  user,
  token,
  cases,
  inquiries,
  rtcOrders,
  onRefreshCases,
  onRefreshInquiries,
  onRefreshOrders,
  onSessionUpdate,
  onLogout,
}) => {
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [mobileOpenApp, setMobileOpenApp] = useState<DesktopAppId | null>(null);

  const [windows, setWindows] = useState<Record<DesktopAppId, AppWindowState>>(createInitialWindows);
  const [focusedApp, setFocusedApp] = useState<DesktopAppId | null>(null);
  const [topZ, setTopZ] = useState(20);
  const [dojPage, setDojPage] = useState<DojPage>('home');
  const [startMenuOpen, setStartMenuOpen] = useState(false);
  const [accessModal, setAccessModal] = useState<{ title: string; message: string } | null>(null);
  const [switchingRole, setSwitchingRole] = useState(false);
  const [clockText, setClockText] = useState('');
  const [dateText, setDateText] = useState('');

  const desktopRef = useRef<HTMLDivElement | null>(null);
  const dragState = useRef<{
    appId: DesktopAppId;
    startPointerX: number;
    startPointerY: number;
    startWinX: number;
    startWinY: number;
  } | null>(null);

  // Detect whether device viewport is mobile/CP (< 768px) or desktop (>= 768px)
  useEffect(() => {
    const updateViewport = () => {
      setIsMobileDevice(window.innerWidth < 768);
    };
    updateViewport();
    const mql = window.matchMedia('(max-width: 767px)');
    const onMediaChange = (e: MediaQueryListEvent) => setIsMobileDevice(e.matches);
    mql.addEventListener('change', onMediaChange);
    window.addEventListener('resize', updateViewport);
    return () => {
      mql.removeEventListener('change', onMediaChange);
      window.removeEventListener('resize', updateViewport);
    };
  }, []);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClockText(
        now.toLocaleTimeString('en-PH', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      );
      setDateText(
        now.toLocaleDateString('en-PH', {
          month: '2-digit',
          day: '2-digit',
          year: 'numeric',
        })
      );
    };
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, []);

  // Global pointer listeners for smooth desktop window dragging
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragState.current;
      if (!drag) return;

      const container = desktopRef.current;
      const maxX = container ? Math.max(0, container.clientWidth - 180) : window.innerWidth - 180;
      const maxY = container ? Math.max(0, container.clientHeight - 48) : window.innerHeight - 96;

      const nextX = Math.min(maxX, Math.max(0, drag.startWinX + (e.clientX - drag.startPointerX)));
      const nextY = Math.min(maxY, Math.max(0, drag.startWinY + (e.clientY - drag.startPointerY)));

      setWindows((prev) => ({
        ...prev,
        [drag.appId]: {
          ...prev[drag.appId],
          x: nextX,
          y: nextY,
        },
      }));
    };

    const handlePointerUp = () => {
      dragState.current = null;
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  const bringToFront = (appId: DesktopAppId) => {
    setTopZ((prevZ) => {
      const nextZ = prevZ + 1;
      setWindows((prev) => ({
        ...prev,
        [appId]: {
          ...prev[appId],
          isMinimized: false,
          zIndex: nextZ,
        },
      }));
      return nextZ;
    });
    setFocusedApp(appId);
  };

  const handleSwitchDojScRole = async (targetRole: 'DOJ' | 'SUPREME_COURT') => {
    if (user.username !== 'doj#prrp' || user.role === targetRole || switchingRole) return;
    setSwitchingRole(true);
    try {
      const res = await localSwitchDojScRole(token, targetRole);
      onSessionUpdate(res.token, res.user);
    } catch (err) {
      setAccessModal({
        title: 'Role Switch Blocked',
        message: err instanceof Error ? err.message : 'Unable to switch role.',
      });
    } finally {
      setSwitchingRole(false);
    }
  };

  const launchApp = (appId: DesktopAppId, targetDojPage?: DojPage) => {
    setStartMenuOpen(false);

    // Role-based launch permissions:
    // - CIDG: strictly CIDG (and ADMIN)
    // - DOJ / SUPREME_COURT: DOJ, Supreme Court, and RTC
    // - RTC: DOJ and RTC
    const canOpenCidg = ['CIDG', 'ADMIN'].includes(user.role);
    const canOpenRtc = ['RTC', 'CIDG', 'DOJ', 'SUPREME_COURT', 'ADMIN'].includes(user.role);
    const canOpenSc = ['SUPREME_COURT', 'DOJ', 'ADMIN'].includes(user.role);

    if (appId === 'cidg' && !canOpenCidg) {
      setAccessModal({
        title: 'CIDG Terminal — Access Denied',
        message: `Access to the CIDG Case Portal is restricted strictly to authorized CIDG credentials. Your current role (${formatRoleLabel(
          user.role
        )}) does not have CIDG clearance.`,
      });
      return;
    }

    if (appId === 'rtc' && !canOpenRtc) {
      setAccessModal({
        title: 'Regional Trial Court — Access Denied',
        message: `Access to the Regional Trial Court application is restricted to authorized justice personnel.`,
      });
      return;
    }

    if (appId === 'rtc_order' && !canOpenRtc) {
      setAccessModal({
        title: 'RTC ORDER — Access Denied',
        message: `Access to RTC ORDER documents is restricted to authorized RTC, CIDG, DOJ, and Supreme Court personnel.`,
      });
      return;
    }

    if (appId === 'supreme_court' && !canOpenSc) {
      setAccessModal({
        title: 'Supreme Court — Access Denied',
        message: `Access to the Supreme Court application is restricted to Supreme Court Justices and Department of Justice officials.`,
      });
      return;
    }

    if (appId === 'doj' && targetDojPage) {
      setDojPage(targetDojPage);
    }

    if (isMobileDevice) {
      setMobileOpenApp(appId);
      return;
    }

    setTopZ((prevZ) => {
      const nextZ = prevZ + 1;
      setWindows((prev) => {
        const current = prev[appId];
        const geometry = current.isOpen ? {} : getDefaultWindowGeometry(appId);
        return {
          ...prev,
          [appId]: {
            ...current,
            ...geometry,
            isOpen: true,
            isMinimized: false,
            zIndex: nextZ,
          },
        };
      });
      return nextZ;
    });
    setFocusedApp(appId);
  };

  const minimizeApp = (appId: DesktopAppId) => {
    setWindows((prev) => {
      const next = {
        ...prev,
        [appId]: { ...prev[appId], isMinimized: true },
      };
      if (focusedApp === appId) {
        const remainingVisible = APP_IDS.filter(
          (id) => id !== appId && next[id].isOpen && !next[id].isMinimized
        ).sort((a, b) => next[b].zIndex - next[a].zIndex);
        setFocusedApp(remainingVisible[0] ?? null);
      }
      return next;
    });
  };

  const toggleMaximizeApp = (appId: DesktopAppId) => {
    setTopZ((prevZ) => {
      const nextZ = prevZ + 1;
      setWindows((prev) => ({
        ...prev,
        [appId]: {
          ...prev[appId],
          isMaximized: !prev[appId].isMaximized,
          isMinimized: false,
          zIndex: nextZ,
        },
      }));
      return nextZ;
    });
    setFocusedApp(appId);
  };

  const closeApp = (appId: DesktopAppId) => {
    setWindows((prev) => {
      const next = {
        ...prev,
        [appId]: {
          ...prev[appId],
          isOpen: false,
          isMinimized: false,
          isMaximized: false,
        },
      };
      if (focusedApp === appId) {
        const remainingVisible = APP_IDS.filter(
          (id) => next[id].isOpen && !next[id].isMinimized
        ).sort((a, b) => next[b].zIndex - next[a].zIndex);
        setFocusedApp(remainingVisible[0] ?? null);
      }
      return next;
    });
  };

  const minimizeAll = () => {
    setWindows((prev) => {
      const next = { ...prev };
      for (const id of APP_IDS) {
        if (next[id].isOpen) {
          next[id] = { ...next[id], isMinimized: true };
        }
      }
      return next;
    });
    setFocusedApp(null);
  };

  const handleTitleBarPointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    appId: DesktopAppId
  ) => {
    if ((e.target as HTMLElement).closest('button')) {
      return;
    }
    const win = windows[appId];
    bringToFront(appId);
    if (win.isMaximized) return;

    dragState.current = {
      appId,
      startPointerX: e.clientX,
      startPointerY: e.clientY,
      startWinX: win.x,
      startWinY: win.y,
    };
  };

  const handleTaskbarAppClick = (appId: DesktopAppId) => {
    const win = windows[appId];
    if (win.isMinimized || focusedApp !== appId) {
      bringToFront(appId);
    } else {
      minimizeApp(appId);
    }
  };

  const openApps = APP_IDS.filter((id) => windows[id].isOpen);
  const anyVisibleWindow = openApps.some((id) => !windows[id].isMinimized);

  const canSeeCidgBadgeLock = !['CIDG', 'ADMIN'].includes(user.role);
  const canSeeScBadgeLock = !['SUPREME_COURT', 'DOJ', 'ADMIN'].includes(user.role);

  const appMeta: Record<
    DesktopAppId,
    { label: string; subtitle: string; restrictedNote?: string }
  > = {
    doj: {
      label: 'Department of Justice',
      subtitle: 'Main PRRP Portal & Criminal Code',
    },
    cidg: {
      label: 'CIDG',
      subtitle: 'Case Reports & Investigations',
      restrictedNote: canSeeCidgBadgeLock ? 'Restricted' : undefined,
    },
    rtc: {
      label: 'Regional Trial Court',
      subtitle:
        user.role === 'CIDG'
          ? 'Case Status View'
          : 'Case Status, Review & SC Elevation',
    },
    rtc_order: {
      label: 'RTC ORDER',
      subtitle:
        user.role === 'CIDG'
          ? 'View & Download Court Documents'
          : 'Information, Warrants & Court Calendar',
    },
    supreme_court: {
      label: 'Supreme Court',
      subtitle: 'Appellate Receiving Desk',
      restrictedNote: canSeeScBadgeLock ? 'SC / DOJ Only' : undefined,
    },
  };

  const renderAppContent = (appId: DesktopAppId) => {
    if (appId === 'doj') {
      return (
        <DojPortalApp
          user={user}
          token={token}
          activePage={dojPage}
          onNavigate={setDojPage}
          onSessionUpdate={onSessionUpdate}
          onLogout={onLogout}
          cases={cases}
          onRefreshCases={onRefreshCases}
          inquiries={inquiries}
          onRefreshInquiries={onRefreshInquiries}
          onOpenDesktopApp={(target) => launchApp(target)}
        />
      );
    }
    if (appId === 'cidg') {
      return (
        <CidgApp
          user={user}
          token={token}
          cases={cases}
          onRefreshCases={onRefreshCases}
        />
      );
    }
    if (appId === 'rtc') {
      return (
        <RtcApp
          user={user}
          token={token}
          cases={cases}
          onRefreshCases={onRefreshCases}
        />
      );
    }
    if (appId === 'rtc_order') {
      return (
        <RtcOrderApp
          user={user}
          token={token}
          cases={cases}
          rtcOrders={rtcOrders}
          onRefreshOrders={onRefreshOrders}
        />
      );
    }
    return (
      <SupremeCourtApp
        user={user}
        token={token}
        cases={cases}
        onRefreshCases={onRefreshCases}
      />
    );
  };

  const accessRestrictedModal = accessModal && (
    <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-2xl bg-white border border-stone-200 shadow-2xl p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-red-50 text-red-700 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-serif text-lg font-semibold text-stone-900">
              {accessModal.title}
            </h3>
            <p className="text-xs text-stone-600 leading-relaxed mt-1">
              {accessModal.message}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setAccessModal(null)}
            className="px-4 py-2.5 text-xs font-medium text-stone-700 border border-stone-300 rounded-lg hover:bg-stone-50"
          >
            Dismiss
          </button>
          <button
            type="button"
            onClick={() => {
              setAccessModal(null);
              onLogout();
            }}
            className="px-4 py-2.5 text-xs font-medium bg-[#132B5B] text-white rounded-lg hover:bg-[#0E2147]"
          >
            Switch Account
          </button>
        </div>
      </div>
    </div>
  );

  // =========================================================================
  // CP / MOBILE VIEWPORT: Smartphone Home Screen + Full-Screen App Mode
  // =========================================================================
  if (isMobileDevice) {
    if (mobileOpenApp) {
      return (
        <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-white">
          {/* Compact Mobile App Top Bar (48px, < 8% of viewport) */}
          <header className="h-12 px-2 bg-stone-900 text-white flex items-center justify-between gap-2 shrink-0 border-b border-stone-800">
            <button
              type="button"
              onClick={() => setMobileOpenApp(null)}
              className="min-h-[44px] px-2.5 flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-white rounded-lg whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Home</span>
            </button>
            <span className="text-xs font-semibold truncate text-center">
              {appMeta[mobileOpenApp].label}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[44px] px-2.5 text-xs font-medium text-stone-300 hover:text-white rounded-lg whitespace-nowrap shrink-0"
            >
              Logout
            </button>
          </header>

          {/* Full-screen scrollable application body */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden select-text">
            {renderAppContent(mobileOpenApp)}
          </div>

          {accessRestrictedModal}
        </div>
      );
    }

    const mobileGridApps: Array<{
      id: string;
      label: string;
      iconBg: string;
      iconColor: string;
      locked?: boolean;
      icon: React.ReactNode;
      onPress?: () => void;
      href?: string;
    }> = [
      {
        id: 'm-doj',
        label: 'DOJ Portal',
        iconBg: 'bg-white border border-white/80',
        iconColor: 'text-[#132B5B]',
        icon: <DojSeal size={40} />,
        onPress: () => launchApp('doj', 'home'),
      },
      {
        id: 'm-cidg',
        label: 'CIDG',
        iconBg: 'bg-[#132B5B]',
        iconColor: 'text-amber-300',
        locked: canSeeCidgBadgeLock,
        icon: <Shield className="w-7 h-7" />,
        onPress: () => launchApp('cidg'),
      },
      {
        id: 'm-rtc',
        label: 'RTC Court',
        iconBg: 'bg-[#2B251F]',
        iconColor: 'text-amber-200',
        icon: <Gavel className="w-7 h-7" />,
        onPress: () => launchApp('rtc'),
      },
      {
        id: 'm-rtc-order',
        label: 'RTC ORDER',
        iconBg: 'bg-white border border-stone-200/80 overflow-hidden',
        iconColor: 'text-[#132B5B]',
        icon: (
          <img
            src="/assets/aistudio/image_67f3e6a9.png"
            alt="RTC ORDER"
            className="w-full h-full object-cover object-[47%_46%] scale-[1.06]"
          />
        ),
        onPress: () => launchApp('rtc_order'),
      },
      {
        id: 'm-sc',
        label: 'Supreme Ct.',
        iconBg: 'bg-[#3D1D13]',
        iconColor: 'text-amber-200',
        locked: canSeeScBadgeLock,
        icon: <Scale className="w-7 h-7" />,
        onPress: () => launchApp('supreme_court'),
      },
      {
        id: 'm-code',
        label: 'Penal Code',
        iconBg: 'bg-[#F8FAFC] border border-stone-200/80',
        iconColor: 'text-[#132B5B]',
        icon: <BookOpen className="w-7 h-7" />,
        onPress: () => launchApp('doj', 'constitution'),
      },
      {
        id: 'm-records',
        label: 'Case Record',
        iconBg: 'bg-[#1E3A5F]',
        iconColor: 'text-white',
        icon: <FileText className="w-7 h-7" />,
        onPress: () => launchApp('doj', 'case_record'),
      },
      {
        id: 'm-command',
        label: 'Command',
        iconBg: 'bg-[#8B5E24]',
        iconColor: 'text-amber-50',
        icon: <Users className="w-7 h-7" />,
        onPress: () => launchApp('doj', 'chain_of_command'),
      },
      {
        id: 'm-discord',
        label: 'DOJ Discord',
        iconBg: 'bg-[#5865F2]',
        iconColor: 'text-white',
        icon: <DiscordMark className="w-7 h-7" />,
        href: DOJ_DISCORD_URL,
      },
      {
        id: 'm-contact',
        label: 'Contacts',
        iconBg: 'bg-[#14532D]',
        iconColor: 'text-emerald-100',
        icon: <Send className="w-6 h-6" />,
        onPress: () => launchApp('doj', 'contact'),
      },
      {
        id: 'm-about',
        label: 'About DOJ',
        iconBg: 'bg-[#44403C]',
        iconColor: 'text-stone-100',
        icon: <Building2 className="w-7 h-7" />,
        onPress: () => launchApp('doj', 'about'),
      },
      {
        id: 'm-settings',
        label: 'Settings',
        iconBg: 'bg-[#57534E]',
        iconColor: 'text-white',
        icon: <Settings className="w-7 h-7" />,
        onPress: () => launchApp('doj', 'settings'),
      },
      ...(user.role === 'ADMIN'
        ? [
            {
              id: 'm-accounts',
              label: 'Accounts',
              iconBg: 'bg-[#132B5B]',
              iconColor: 'text-amber-300',
              icon: <Users className="w-7 h-7" />,
              onPress: () => launchApp('doj', 'account_manager'),
            },
          ]
        : []),
      {
        id: 'm-switch',
        label: 'Switch User',
        iconBg: 'bg-[#7F1D1D]',
        iconColor: 'text-red-100',
        icon: <LogOut className="w-6 h-6" />,
        onPress: onLogout,
      },
    ];

    return (
      <div className="relative h-[100dvh] w-screen overflow-hidden flex flex-col justify-between bg-gradient-to-b from-[#FBF2E3] via-[#F2CCA0] to-[#DF9E7A] select-none">
        {/* Warm atmospheric mobile wallpaper glow */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.65),transparent_50%),radial-gradient(circle_at_bottom_left,rgba(190,88,65,0.28),transparent_55%)]" />

        {/* Mobile Status Header */}
        <header className="relative z-10 h-11 px-5 flex items-center justify-between text-stone-900 shrink-0">
          <span className="text-xs font-bold tabular-nums tracking-tight">{clockText}</span>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-stone-800 truncate max-w-[160px]">
              {formatRoleLabel(user.role)}
            </span>
            <button
              type="button"
              onClick={onLogout}
              className="min-h-[40px] px-2 text-[11px] font-semibold text-[#132B5B] hover:underline"
            >
              Sign Out
            </button>
          </div>
        </header>

        {/* Scrollable Home Grid Area */}
        <main className="relative z-10 flex-1 overflow-y-auto px-4 pt-2 pb-4 flex flex-col justify-between gap-4">
          {/* Compact Signed-In Identity Card */}
          <div className="rounded-2xl bg-white/75 backdrop-blur-md border border-white/80 shadow-sm px-4 py-3 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-900">
                  {user.badgeId} · {dateText}
                </p>
                <p className="text-sm font-bold text-stone-900 truncate">{user.displayName}</p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-white border border-stone-200 flex items-center justify-center shrink-0 p-1">
                <DojSeal size={28} />
              </div>
            </div>

            {user.username === 'doj#prrp' && (
              <div className="pt-2 border-t border-stone-200/80 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-stone-700">Active Role</span>
                <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
                  <button
                    type="button"
                    disabled={switchingRole}
                    onClick={() => handleSwitchDojScRole('DOJ')}
                    className={`min-h-[36px] px-3 text-xs font-medium rounded-md transition-colors ${
                      user.role === 'DOJ'
                        ? 'bg-white text-[#132B5B] font-semibold shadow-2xs'
                        : 'text-stone-700'
                    }`}
                  >
                    DOJ
                  </button>
                  <button
                    type="button"
                    disabled={switchingRole}
                    onClick={() => handleSwitchDojScRole('SUPREME_COURT')}
                    className={`min-h-[36px] px-3 text-xs font-medium rounded-md transition-colors ${
                      user.role === 'SUPREME_COURT'
                        ? 'bg-white text-[#132B5B] font-semibold shadow-2xs'
                        : 'text-stone-700'
                    }`}
                  >
                    Supreme Court
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 4-Column Smartphone App Icon Grid */}
          <div className="grid grid-cols-4 gap-x-3 gap-y-5 flex-1 content-start pt-1">
            {mobileGridApps.map((item) => {
              const tileInner = (
                <>
                  <div
                    className={`relative w-14 h-14 rounded-2xl shadow-md flex items-center justify-center transition-transform active:scale-95 ${item.iconBg} ${item.iconColor}`}
                  >
                    {item.icon}
                    {item.locked && (
                      <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-stone-900 border border-white text-amber-300 flex items-center justify-center shadow-xs">
                        <Lock className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-stone-900 text-center leading-tight line-clamp-1 max-w-full">
                    {item.label}
                  </span>
                </>
              );

              if (item.href) {
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex flex-col items-center gap-1.5 min-h-[44px] focus-visible:outline-none group"
                  >
                    {tileInner}
                  </a>
                );
              }

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.onPress}
                  className="flex flex-col items-center gap-1.5 min-h-[44px] focus-visible:outline-none group"
                >
                  {tileInner}
                </button>
              );
            })}
          </div>
        </main>

        {/* Bottom Dock Section (Inspired by smartphone home dock) */}
        <div className="relative z-10 px-4 pb-4 pt-1 shrink-0 space-y-2.5">
          {/* Subtle page indicator dots */}
          <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
            <span className="w-1.5 h-1.5 rounded-full bg-stone-900/80" />
            <span className="w-1.5 h-1.5 rounded-full bg-stone-900/25" />
          </div>

          <nav
            aria-label="Mobile quick dock"
            className="p-2.5 rounded-3xl bg-white/65 backdrop-blur-md border border-white/80 shadow-xl grid grid-cols-4 gap-2"
          >
            <button
              type="button"
              onClick={() => launchApp('doj', 'home')}
              aria-label="Open Department of Justice"
              className="min-h-[48px] flex items-center justify-center active:scale-95 transition-transform"
            >
              <div className="w-12 h-12 rounded-2xl bg-white shadow-sm border border-stone-200/70 flex items-center justify-center p-1">
                <DojSeal size={36} />
              </div>
            </button>
            <button
              type="button"
              onClick={() => launchApp('cidg')}
              aria-label="Open CIDG Portal"
              className="min-h-[48px] flex items-center justify-center active:scale-95 transition-transform"
            >
              <div className="relative w-12 h-12 rounded-2xl bg-[#132B5B] shadow-sm text-amber-300 flex items-center justify-center">
                <Shield className="w-6 h-6" />
                {canSeeCidgBadgeLock && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-stone-900 border border-white text-amber-300 flex items-center justify-center">
                    <Lock className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
            </button>
            <button
              type="button"
              onClick={() => launchApp('rtc')}
              aria-label="Open Regional Trial Court"
              className="min-h-[48px] flex items-center justify-center active:scale-95 transition-transform"
            >
              <div className="w-12 h-12 rounded-2xl bg-[#2B251F] shadow-sm text-amber-200 flex items-center justify-center">
                <Gavel className="w-6 h-6" />
              </div>
            </button>
            <button
              type="button"
              onClick={() => launchApp('supreme_court')}
              aria-label="Open Supreme Court"
              className="min-h-[48px] flex items-center justify-center active:scale-95 transition-transform"
            >
              <div className="relative w-12 h-12 rounded-2xl bg-[#3D1D13] shadow-sm text-amber-200 flex items-center justify-center">
                <Scale className="w-6 h-6" />
                {canSeeScBadgeLock && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-stone-900 border border-white text-amber-300 flex items-center justify-center">
                    <Lock className="w-2.5 h-2.5" />
                  </span>
                )}
              </div>
            </button>
          </nav>
        </div>

        {accessRestrictedModal}
      </div>
    );
  }

  // =========================================================================
  // DESKTOP / PC VIEWPORT: Windowed Workstation OS
  // =========================================================================
  return (
    <div className="relative h-screen w-screen overflow-hidden bg-gradient-to-br from-white via-[#FCF9F1] to-[#F2E9D6] flex flex-col select-none">
      {/* Computer Monitor Desktop Workspace */}
      <div ref={desktopRef} className="relative flex-1 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-white via-[#FCF9F1] to-[#EFE4CE]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.95),transparent_55%),radial-gradient(circle_at_bottom_right,rgba(214,195,155,0.35),transparent_60%)]" />

        {/* Desktop Icons Grid */}
        <div className="relative z-10 h-full p-6 sm:p-8 flex flex-col justify-between pointer-events-none">
          <div className="flex flex-col sm:flex-row items-start justify-between gap-6">
            {/* Left Desktop Application Icons */}
            <div className="grid grid-cols-2 sm:grid-flow-col sm:grid-rows-4 gap-2.5 pointer-events-auto">
              <button
                type="button"
                onClick={() => launchApp('doj', 'home')}
                className="group w-28 p-2.5 rounded-lg hover:bg-stone-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132B5B] transition-colors flex flex-col items-center text-center"
              >
                <div className="w-14 h-14 rounded-xl bg-white border border-stone-200 shadow-sm flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform p-1">
                  <DojSeal size={48} />
                </div>
                <span className="text-xs font-semibold text-stone-900 leading-tight">
                  Department of Justice
                </span>
              </button>

              <button
                type="button"
                onClick={() => launchApp('cidg')}
                className="group relative w-28 p-2.5 rounded-lg hover:bg-stone-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132B5B] transition-colors flex flex-col items-center text-center"
              >
                <div className="relative w-14 h-14 rounded-xl bg-[#132B5B] border border-blue-900/20 shadow-sm flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform text-amber-300">
                  <Shield className="w-7 h-7" />
                  {canSeeCidgBadgeLock && (
                    <span
                      title="Restricted Agency Terminal"
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-stone-900 border border-stone-600 text-amber-300 flex items-center justify-center"
                    >
                      <Lock className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <span className="text-xs font-semibold text-stone-900 leading-tight">
                  CIDG Case Portal
                </span>
              </button>

              <button
                type="button"
                onClick={() => launchApp('rtc')}
                className="group w-28 p-2.5 rounded-lg hover:bg-stone-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132B5B] transition-colors flex flex-col items-center text-center"
              >
                <div className="w-14 h-14 rounded-xl bg-[#2B251F] border border-amber-700/30 shadow-sm flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform text-amber-200">
                  <Gavel className="w-7 h-7" />
                </div>
                <span className="text-xs font-semibold text-stone-900 leading-tight">
                  Regional Trial Court
                </span>
              </button>

              <button
                type="button"
                onClick={() => launchApp('rtc_order')}
                className="group w-28 p-2.5 rounded-lg hover:bg-stone-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132B5B] transition-colors flex flex-col items-center text-center"
              >
                <div className="w-14 h-14 rounded-xl bg-white border border-stone-200 shadow-sm flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform overflow-hidden p-0.5">
                  <img
                    src="/assets/aistudio/image_67f3e6a9.png"
                    alt="RTC ORDER"
                    className="w-full h-full object-cover object-[47%_46%] scale-[1.06]"
                  />
                </div>
                <span className="text-xs font-semibold text-stone-900 leading-tight">
                  RTC ORDER
                </span>
              </button>

              <button
                type="button"
                onClick={() => launchApp('supreme_court')}
                className="group w-28 p-2.5 rounded-lg hover:bg-stone-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132B5B] transition-colors flex flex-col items-center text-center"
              >
                <div className="relative w-14 h-14 rounded-xl bg-[#3D1D13] border border-amber-700/30 shadow-sm flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform text-amber-200">
                  <Scale className="w-7 h-7" />
                  {canSeeScBadgeLock && (
                    <span
                      title="Restricted Appellate Chamber"
                      className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-stone-900 border border-stone-600 text-amber-300 flex items-center justify-center"
                    >
                      <Lock className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <span className="text-xs font-semibold text-stone-900 leading-tight">
                  Supreme Court
                </span>
              </button>

              <button
                type="button"
                onClick={() => launchApp('doj', 'constitution')}
                className="group w-28 p-2.5 rounded-lg hover:bg-stone-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132B5B] transition-colors flex flex-col items-center text-center"
              >
                <div className="w-14 h-14 rounded-xl bg-white border border-stone-300 shadow-sm flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform text-[#132B5B]">
                  <BookOpen className="w-7 h-7" />
                </div>
                <span className="text-xs font-semibold text-stone-900 leading-tight">
                  PRRP Criminal Code
                </span>
              </button>

              <a
                href={DOJ_DISCORD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="group w-28 p-2.5 rounded-lg hover:bg-stone-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5865F2] transition-colors flex flex-col items-center text-center"
              >
                <div className="w-14 h-14 rounded-xl bg-[#5865F2] border border-[#4752C4] shadow-sm flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform text-white">
                  <DiscordMark className="w-7 h-7" />
                </div>
                <span className="text-xs font-semibold text-stone-900 leading-tight">
                  DOJ Discord
                </span>
              </a>

              {user.role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={() => launchApp('doj', 'account_manager')}
                  className="group w-28 p-2.5 rounded-lg hover:bg-stone-900/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#132B5B] transition-colors flex flex-col items-center text-center"
                >
                  <div className="w-14 h-14 rounded-xl bg-[#132B5B] border border-amber-500/40 shadow-sm flex items-center justify-center mb-1.5 group-hover:scale-105 transition-transform text-amber-300">
                    <Users className="w-7 h-7" />
                  </div>
                  <span className="text-xs font-semibold text-stone-900 leading-tight">
                    Account Manager
                  </span>
                </button>
              )}
            </div>

            {/* Desktop Welcome Card when no window is visible */}
            {!anyVisibleWindow && (
              <div className="pointer-events-auto max-w-md w-full rounded-xl border border-stone-200 bg-gradient-to-b from-white to-[#FAF5EA] p-6 text-stone-900 shadow-xl">
                <div className="flex items-center gap-3 mb-3">
                  <DojSeal size={46} />
                  <div>
                    <p className="text-[11px] uppercase tracking-widest text-amber-800 font-semibold">
                      Signed In · {formatRoleLabel(user.role)}
                    </p>
                    <h2 className="font-serif text-lg font-semibold text-stone-900">
                      Welcome, {user.displayName}
                    </h2>
                  </div>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed mb-4">
                  Click the <strong className="text-stone-900">Department of Justice</strong> desktop
                  application to open the main Philippine Republic Roleplay portal, or launch your
                  agency terminal. Windows can be dragged, minimized to the taskbar, or closed.
                </p>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => launchApp('doj', 'home')}
                    className="px-4 py-2 bg-[#132B5B] text-white hover:bg-[#0E2147] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Open Department of Justice
                  </button>
                  {user.role === 'ADMIN' && (
                    <button
                      type="button"
                      onClick={() => launchApp('doj', 'account_manager')}
                      className="px-3.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-300 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Admin Account Manager
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onLogout}
                    className="px-3.5 py-2 bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Switch Account
                  </button>
                </div>

                {user.username === 'doj#prrp' && (
                  <div className="mt-4 pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-stone-600">
                      Active Official Role:
                    </span>
                    <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
                      <button
                        type="button"
                        disabled={switchingRole}
                        onClick={() => handleSwitchDojScRole('DOJ')}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                          user.role === 'DOJ'
                            ? 'bg-white text-[#132B5B] font-semibold shadow-2xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        DOJ
                      </button>
                      <button
                        type="button"
                        disabled={switchingRole}
                        onClick={() => handleSwitchDojScRole('SUPREME_COURT')}
                        className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                          user.role === 'SUPREME_COURT'
                            ? 'bg-white text-[#132B5B] font-semibold shadow-2xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        Supreme Court
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Open Application Windows */}
        {openApps.map((appId) => {
          const win = windows[appId];
          if (!win.isOpen || win.isMinimized) return null;

          const isFocused = focusedApp === appId;

          return (
            <div
              key={appId}
              onPointerDown={() => {
                if (!isFocused) bringToFront(appId);
              }}
              style={
                win.isMaximized
                  ? { zIndex: win.zIndex }
                  : {
                      zIndex: win.zIndex,
                      left: `${win.x}px`,
                      top: `${win.y}px`,
                      width: `${win.width}px`,
                      height: `${win.height}px`,
                    }
              }
              className={`absolute flex flex-col bg-white border shadow-2xl overflow-hidden ${
                win.isMaximized
                  ? 'inset-0 rounded-none border-stone-300'
                  : 'rounded-xl border-stone-400/80'
              } ${isFocused ? 'ring-1 ring-amber-400/50' : 'opacity-95'}`}
            >
              {/* Draggable Computer Window Title Bar */}
              <div
                onPointerDown={(e) => handleTitleBarPointerDown(e, appId)}
                onDoubleClick={() => toggleMaximizeApp(appId)}
                className={`h-10 px-3 flex items-center justify-between gap-4 shrink-0 border-b select-none ${
                  win.isMaximized ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
                } ${
                  isFocused
                    ? 'bg-stone-900 text-stone-100 border-stone-800'
                    : 'bg-stone-800 text-stone-300 border-stone-700'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0 pointer-events-none">
                  {appId === 'doj' && <DojSeal size={20} />}
                  {appId === 'cidg' && <Shield className="w-4 h-4 text-amber-300 shrink-0" />}
                  {appId === 'rtc' && <Gavel className="w-4 h-4 text-amber-200 shrink-0" />}
                  {appId === 'rtc_order' && (
                    <div className="w-5 h-5 rounded bg-white overflow-hidden flex items-center justify-center shrink-0">
                      <img
                        src="/assets/aistudio/image_67f3e6a9.png"
                        alt="RTC ORDER"
                        className="w-full h-full object-cover object-[47%_46%] scale-[1.06]"
                      />
                    </div>
                  )}
                  {appId === 'supreme_court' && (
                    <Scale className="w-4 h-4 text-amber-200 shrink-0" />
                  )}
                  <span className="text-xs font-semibold truncate">
                    {appMeta[appId].label}
                  </span>
                  <span className="hidden sm:inline text-[11px] text-stone-400 truncate">
                    — {appMeta[appId].subtitle}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => minimizeApp(appId)}
                    className="w-7 h-7 rounded hover:bg-white/10 flex items-center justify-center text-stone-300 hover:text-white"
                    title="Minimize to Taskbar"
                    aria-label={`Minimize ${appMeta[appId].label}`}
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleMaximizeApp(appId)}
                    className="w-7 h-7 rounded hover:bg-white/10 flex items-center justify-center text-stone-300 hover:text-white"
                    title={win.isMaximized ? 'Restore Window' : 'Maximize Window'}
                    aria-label={
                      win.isMaximized
                        ? `Restore ${appMeta[appId].label}`
                        : `Maximize ${appMeta[appId].label}`
                    }
                  >
                    {win.isMaximized ? (
                      <Minimize2 className="w-3.5 h-3.5" />
                    ) : (
                      <Maximize2 className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => closeApp(appId)}
                    className="w-7 h-7 rounded hover:bg-red-600 flex items-center justify-center text-stone-300 hover:text-white"
                    title="Close Application"
                    aria-label={`Close ${appMeta[appId].label}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Window Body */}
              <div className="flex-1 overflow-y-auto select-text">
                {renderAppContent(appId)}
              </div>
            </div>
          );
        })}

        {accessRestrictedModal}

        {/* Start Menu Popover */}
        {startMenuOpen && (
          <>
            <div
              className="fixed inset-0 z-[90]"
              onClick={() => setStartMenuOpen(false)}
            />
            <div className="absolute bottom-3 left-3 z-[95] w-80 rounded-xl border border-stone-200 bg-gradient-to-b from-white to-[#F7F1E4] text-stone-900 shadow-2xl p-4 space-y-4">
              <div className="border-b border-stone-200 pb-3 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-stone-900">{user.displayName}</p>
                  <p className="text-[11px] text-stone-500">
                    {formatRoleLabel(user.role)} · {user.badgeId}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="p-2 rounded-lg hover:bg-stone-900/5 text-stone-600 hover:text-stone-900"
                  title="Log out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1">
                <p className="text-[10px] uppercase tracking-widest text-stone-500 px-2 pb-1">
                  PRRP Applications
                </p>
                {APP_IDS.map((appId) => (
                  <button
                    key={appId}
                    type="button"
                    onClick={() => launchApp(appId)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-stone-900/5 text-left text-xs text-stone-800"
                  >
                    <span className="font-medium">{appMeta[appId].label}</span>
                    {appMeta[appId].restrictedNote && (
                      <span className="text-[10px] text-amber-800 font-medium">
                        {appMeta[appId].restrictedNote}
                      </span>
                    )}
                  </button>
                ))}
                <a
                  href={DOJ_DISCORD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setStartMenuOpen(false)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg hover:bg-[#5865F2]/10 text-left text-xs text-[#5865F2] font-medium"
                >
                  <span className="flex items-center gap-2">
                    <DiscordMark className="w-4 h-4" />
                    <span>DOJ Discord Server</span>
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {user.username === 'doj#prrp' && (
                <div className="pt-3 border-t border-stone-200 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-stone-600">Role Mode</span>
                  <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
                    <button
                      type="button"
                      disabled={switchingRole}
                      onClick={() => handleSwitchDojScRole('DOJ')}
                      className={`px-2 py-1 text-[11px] font-medium rounded ${
                        user.role === 'DOJ'
                          ? 'bg-white text-[#132B5B] font-semibold shadow-2xs'
                          : 'text-stone-600'
                      }`}
                    >
                      DOJ
                    </button>
                    <button
                      type="button"
                      disabled={switchingRole}
                      onClick={() => handleSwitchDojScRole('SUPREME_COURT')}
                      className={`px-2 py-1 text-[11px] font-medium rounded ${
                        user.role === 'SUPREME_COURT'
                          ? 'bg-white text-[#132B5B] font-semibold shadow-2xs'
                          : 'text-stone-600'
                      }`}
                    >
                      SC
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Desktop Computer Taskbar */}
      <footer className="relative z-[100] h-12 px-4 bg-gradient-to-r from-white via-[#FCF9F1] to-[#F4ECE0] border-t border-stone-200 text-stone-900 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setStartMenuOpen((prev) => !prev)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-md hover:bg-stone-900/5 text-xs font-semibold text-[#132B5B] transition-colors whitespace-nowrap shrink-0"
            aria-label="Open Start Menu"
          >
            <LayoutGrid className="w-4 h-4 text-[#132B5B]" />
            <span className="hidden sm:inline">PRRP Start</span>
          </button>

          <button
            type="button"
            onClick={minimizeAll}
            className="px-2.5 py-1.5 rounded-md hover:bg-stone-900/5 text-[11px] font-medium text-stone-600 whitespace-nowrap shrink-0"
          >
            Show Desktop
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto">
          {openApps.map((appId) => {
            const win = windows[appId];
            const isFocused = focusedApp === appId && !win.isMinimized;
            return (
              <div
                key={appId}
                className={`flex items-center rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isFocused
                    ? 'bg-white text-[#132B5B] border border-stone-300 border-b-2 border-b-[#B8963E] shadow-2xs'
                    : win.isMinimized
                    ? 'bg-stone-100/80 text-stone-600 hover:bg-white border border-stone-200'
                    : 'bg-white/70 text-stone-800 hover:bg-white border border-stone-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleTaskbarAppClick(appId)}
                  className="px-3 py-1.5 text-left"
                  title={
                    win.isMinimized
                      ? `Restore ${appMeta[appId].label}`
                      : `Minimize ${appMeta[appId].label}`
                  }
                >
                  {appMeta[appId].label}
                </button>
                <button
                  type="button"
                  onClick={() => closeApp(appId)}
                  className="pr-2 pl-1 py-1.5 text-stone-400 hover:text-stone-900"
                  title={`Close ${appMeta[appId].label}`}
                  aria-label={`Close ${appMeta[appId].label}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span className="hidden md:inline text-[11px] font-medium text-stone-700 truncate max-w-[180px]">
            {user.displayName} ({formatRoleLabel(user.role)})
          </span>
          <button
            type="button"
            onClick={onLogout}
            className="px-2.5 py-1 rounded hover:bg-stone-900/5 text-[11px] font-medium text-stone-700 hover:text-stone-950 whitespace-nowrap shrink-0"
            title="Sign Out"
          >
            Logout
          </button>
          <div className="text-right leading-tight tabular-nums text-[11px] pl-2 border-l border-stone-300">
            <p className="font-semibold text-stone-900">{clockText}</p>
            <p className="text-[10px] text-stone-500">{dateText}</p>
          </div>
        </div>
      </footer>
    </div>
  );
};
