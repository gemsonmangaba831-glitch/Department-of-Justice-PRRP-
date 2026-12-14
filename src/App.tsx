import { useCallback, useEffect, useState } from 'react';
import type { CaseRecord, DiscordInquiry, PublicUser, RtcOrderDocument } from './types.ts';
import { apiFetch } from './utils/api.ts';
import { LoginScreen } from './components/LoginScreen.tsx';
import { DesktopShell } from './components/DesktopShell.tsx';
import { PortalEntrance } from './components/PortalEntrance.tsx';

import {
  clearCachedDeviceBanReceipt,
  getCachedDeviceBanReceipt,
  type DeviceBanNotice,
} from './utils/deviceSecurity.ts';

export default function App() {
  // Keep Bearer token strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [cases, setCases] = useState<CaseRecord[]>([]);
  const [inquiries, setInquiries] = useState<DiscordInquiry[]>([]);
  const [rtcOrders, setRtcOrders] = useState<RtcOrderDocument[]>([]);
  const [showEntrance, setShowEntrance] = useState(true);
  const [deviceBan, setDeviceBan] = useState<DeviceBanNotice | null>(() =>
    getCachedDeviceBanReceipt()
  );

  useEffect(() => {
    const handleBanned = (ev: Event) => {
      const detail = (ev as CustomEvent<DeviceBanNotice>).detail;
      if (!detail) return;
      setDeviceBan(detail);
      setToken(null);
      setUser(null);
      setCases([]);
      setInquiries([]);
      setRtcOrders([]);
    };
    window.addEventListener('prrp-device-banned', handleBanned);
    return () => window.removeEventListener('prrp-device-banned', handleBanned);
  }, []);

  const refreshCases = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{ cases: CaseRecord[] }>('/api/cases', { token });
      setCases(res.cases || []);
    } catch {
      // ignore transient errors
    }
  }, [token]);

  const refreshInquiries = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{ inquiries: DiscordInquiry[] }>('/api/inquiries', {
        token,
      });
      setInquiries(res.inquiries || []);
    } catch {
      // ignore
    }
  }, [token]);

  const refreshRtcOrders = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiFetch<{ orders: RtcOrderDocument[] }>('/api/rtc-orders', { token });
      setRtcOrders(res.orders || []);
    } catch {
      // ignore
    }
  }, [token]);

  useEffect(() => {
    if (!token || !user) return;
    void refreshCases();
    void refreshInquiries();
    void refreshRtcOrders();
  }, [token, user, refreshCases, refreshInquiries, refreshRtcOrders]);

  const handleAuthenticated = (nextToken: string, nextUser: PublicUser) => {
    clearCachedDeviceBanReceipt();
    setDeviceBan(null);
    setToken(nextToken);
    setUser(nextUser);
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setCases([]);
    setInquiries([]);
    setRtcOrders([]);
  };

  if (!token || !user) {
    return (
      <>
        <LoginScreen
          onAuthenticated={handleAuthenticated}
          onReplayEntrance={() => setShowEntrance(true)}
          entranceVisible={showEntrance}
          initialBanNotice={deviceBan}
          onBanCleared={() => setDeviceBan(null)}
        />
        {showEntrance && (
          <PortalEntrance onProceed={() => setShowEntrance(false)} />
        )}
      </>
    );
  }

  return (
    <DesktopShell
      user={user}
      token={token}
      cases={cases}
      inquiries={inquiries}
      rtcOrders={rtcOrders}
      onRefreshCases={refreshCases}
      onRefreshInquiries={refreshInquiries}
      onRefreshOrders={refreshRtcOrders}
      onSessionUpdate={handleAuthenticated}
      onLogout={handleLogout}
    />
  );
}
