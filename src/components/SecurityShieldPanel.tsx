import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import type {
  BannedDeviceRecord,
  PublicUser,
  SecurityOverviewResponse,
} from '../types.ts';
import { apiFetch, formatTimestamp } from '../utils/api.ts';

const OWNER_SECURITY_EMAIL = 'gemsonmangaba831@gmail.com';

interface SecurityShieldPanelProps {
  user: PublicUser;
  token: string;
}

function buildSecurityReportText(overview: SecurityOverviewResponse): string {
  const activeBans = overview.bannedDevices.filter((b) => b.active);
  const incidentLines =
    overview.incidents.length > 0
      ? overview.incidents
          .slice(0, 30)
          .map(
            (inc, idx) =>
              `${idx + 1}. [${inc.category}] ${inc.summary}\n` +
              `   Time: ${new Date(inc.createdAt).toLocaleString()} | Route: ${inc.route}\n` +
              `   Device ID: ${inc.deviceId} | Fingerprint: ${inc.deviceFingerprint}\n` +
              `   IP: ${inc.ipAddress}${inc.attemptedUsername ? ` | Target: ${inc.attemptedUsername}` : ''}`
          )
          .join('\n\n')
      : 'No security incidents recorded.';

  const banLines =
    activeBans.length > 0
      ? activeBans
          .map(
            (b, idx) =>
              `${idx + 1}. [${b.category}] Device ${b.deviceId} (${b.deviceFingerprint})\n` +
              `   IP: ${b.ipAddress} | Reason: ${b.reason}\n` +
              `   Banned At: ${new Date(b.bannedAt).toLocaleString()}`
          )
          .join('\n\n')
      : 'No active banned devices.';

  return [
    'Philippine Republic Roleplay (PRRP) — Department of Justice Security Shield',
    `Security Owner: ${overview.ownerEmail || OWNER_SECURITY_EMAIL}`,
    `Generated: ${new Date().toLocaleString()}`,
    '',
    '============================================================',
    `ACTIVE PERMANENTLY BANNED DEVICES (${activeBans.length})`,
    '============================================================',
    banLines,
    '',
    '============================================================',
    `RECENT SECURITY INCIDENTS (${overview.incidents.length})`,
    '============================================================',
    incidentLines,
  ].join('\n');
}

export const SecurityShieldPanel: React.FC<SecurityShieldPanelProps> = ({ user, token }) => {
  const isOwnerAdmin = user.role === 'ADMIN';
  const [overview, setOverview] = useState<SecurityOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Manual ban form
  const [banDeviceId, setBanDeviceId] = useState('');
  const [banIp, setBanIp] = useState('');
  const [banReason, setBanReason] = useState('');
  const [banBusy, setBanBusy] = useState(false);

  // Confirmation modal for unban
  const [confirmUnbanTarget, setConfirmUnbanTarget] = useState<BannedDeviceRecord | null>(null);
  const [unbanBusy, setUnbanBusy] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<SecurityOverviewResponse>('/api/security/overview', { token });
      setOverview(res);
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to load Security Shield telemetry.',
      });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleDownloadReport = () => {
    if (!overview) return;
    const text = buildSecurityReportText(overview);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PRRP_Security_Report_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleComposeMailto = async () => {
    if (!overview) return;
    const activeBans = overview.bannedDevices.filter((b) => b.active);
    const subject = encodeURIComponent(
      `[PRRP Security Shield] ${overview.incidents.length} Alert(s) · ${activeBans.length} Banned Device(s)`
    );
    const body = encodeURIComponent(buildSecurityReportText(overview).slice(0, 1600));
    const mailtoHref = `mailto:${overview.ownerEmail || OWNER_SECURITY_EMAIL}?subject=${subject}&body=${body}`;
    const anchor = document.createElement('a');
    anchor.href = mailtoHref;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);

    if (isOwnerAdmin) {
      try {
        await apiFetch('/api/security/mark-emailed', {
          method: 'POST',
          token,
          body: {},
        });
        await loadOverview();
      } catch {
        // non-fatal
      }
    }
  };

  const handleManualBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerAdmin) return;
    setBanBusy(true);
    setStatusMsg(null);
    try {
      await apiFetch('/api/security/ban', {
        method: 'POST',
        token,
        body: {
          deviceId: banDeviceId,
          ipAddress: banIp,
          reason: banReason,
        },
      });
      setBanDeviceId('');
      setBanIp('');
      setBanReason('');
      setStatusMsg({ type: 'ok', text: 'Device permanently banned across account creation & access.' });
      await loadOverview();
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to issue manual ban.',
      });
    } finally {
      setBanBusy(false);
    }
  };

  const handleConfirmUnban = async () => {
    if (!confirmUnbanTarget || !isOwnerAdmin) return;
    setUnbanBusy(true);
    setStatusMsg(null);
    try {
      await apiFetch(`/api/security/unban/${confirmUnbanTarget.id}`, {
        method: 'POST',
        token,
      });
      setConfirmUnbanTarget(null);
      setStatusMsg({ type: 'ok', text: 'Device ban lifted.' });
      await loadOverview();
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to lift device ban.',
      });
    } finally {
      setUnbanBusy(false);
    }
  };

  const activeBans = (overview?.bannedDevices || []).filter((b) => b.active);
  const allIncidents = overview?.incidents || [];
  const pendingCount = overview?.pendingAlertCount ?? 0;

  return (
    <div className="p-6 rounded-lg border border-stone-200 bg-white space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h3 className="font-serif text-xl font-semibold text-stone-900 flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-red-700" />
            <span>Anti-Hack, Anti-Raid &amp; Device-Ban Security Shield</span>
          </h3>
          <p className="text-xs text-stone-600 mt-1">
            Linked Security Owner: <strong className="text-[#132B5B]">{OWNER_SECURITY_EMAIL}</strong>{' '}
            · Automatically bans offending devices on exploit probes, raid account floods, brute-force,
            or spam (no cloud billing required).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-md hover:bg-stone-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadReport}
            disabled={!overview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-md hover:bg-stone-50 disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Report (.txt)</span>
          </button>

          <button
            type="button"
            onClick={() => void handleComposeMailto()}
            disabled={!overview}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-md disabled:opacity-50"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Email Report to {OWNER_SECURITY_EMAIL}</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-3 rounded-lg border text-xs ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 rounded-lg border border-red-200 bg-red-50/70">
          <p className="text-[11px] font-bold uppercase tracking-wider text-red-800">
            Active Device Bans
          </p>
          <p className="text-2xl font-bold text-red-950 mt-1 tabular-nums">{activeBans.length}</p>
          <p className="text-[11px] text-red-700 mt-0.5">Blocked from creating accounts</p>
        </div>

        <div className="p-4 rounded-lg border border-amber-200 bg-amber-50/70">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-900">
            Blocked Attack / Spam Events
          </p>
          <p className="text-2xl font-bold text-amber-950 mt-1 tabular-nums">
            {allIncidents.length}
          </p>
          <p className="text-[11px] text-amber-800 mt-0.5">
            {pendingCount} unreviewed incident(s)
          </p>
        </div>

        <div className="p-4 rounded-lg border border-stone-200 bg-[#FAF6EE]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700">
            Security Owner Protection
          </p>
          <p className="text-xs font-semibold text-[#132B5B] mt-2 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Active ({OWNER_SECURITY_EMAIL})</span>
          </p>
          <p className="text-[11px] text-stone-600 mt-1 flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>Self-hosted firewall &amp; device-lock active 24/7.</span>
          </p>
        </div>
      </div>

      {/* Banned Devices List */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
          <Ban className="w-4 h-4 text-red-700" />
          <span>Banned Devices Registry</span>
        </h4>

        {(overview?.bannedDevices || []).length === 0 ? (
          <div className="p-4 rounded-lg border border-stone-200 bg-stone-50 text-xs text-stone-500">
            No devices have been banned yet. Any hack, raid, brute-force, or spam attempt will
            automatically record and lock the offending device here.
          </div>
        ) : (
          <div className="overflow-x-auto border border-stone-200 rounded-lg">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-stone-50 border-b border-stone-200 text-stone-600">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold">Category</th>
                  <th className="py-2.5 px-3 font-semibold">Device / Fingerprint</th>
                  <th className="py-2.5 px-3 font-semibold">Reason</th>
                  <th className="py-2.5 px-3 font-semibold">Banned At</th>
                  {isOwnerAdmin && <th className="py-2.5 px-3 font-semibold text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {(overview?.bannedDevices || []).map((ban) => (
                  <tr key={ban.id} className={ban.active ? 'bg-red-50/30' : 'opacity-65'}>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                          ban.active
                            ? 'bg-red-100 text-red-800 border border-red-200'
                            : 'bg-stone-100 text-stone-600 border border-stone-200'
                        }`}
                      >
                        {ban.active ? 'BANNED' : 'LIFTED'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] font-semibold text-stone-800 whitespace-nowrap">
                      {ban.category}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-stone-700">
                      <div>{ban.deviceId}</div>
                      <div className="text-[10px] text-stone-500">
                        FP: {ban.deviceFingerprint?.slice(0, 16) || 'n/a'} · IP: {ban.ipAddress}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-stone-700 max-w-xs">{ban.reason}</td>
                    <td className="py-2.5 px-3 text-stone-500 whitespace-nowrap tabular-nums">
                      {formatTimestamp(ban.bannedAt)}
                    </td>
                    {isOwnerAdmin && (
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {ban.active ? (
                          <button
                            type="button"
                            onClick={() => setConfirmUnbanTarget(ban)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium border border-stone-300 rounded hover:bg-white text-stone-700"
                          >
                            <Unlock className="w-3 h-3" />
                            <span>Unban</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-stone-400">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Manual Device Ban (Owner Admin Only) */}
      {isOwnerAdmin && (
        <form
          onSubmit={handleManualBan}
          className="p-4 rounded-lg border border-stone-200 bg-[#FAF6EE] grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
        >
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Device ID / Fingerprint
            </label>
            <input
              type="text"
              value={banDeviceId}
              onChange={(e) => setBanDeviceId(e.target.value)}
              placeholder="dev-..."
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-stone-300 rounded"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              IP Address (Optional)
            </label>
            <input
              type="text"
              value={banIp}
              onChange={(e) => setBanIp(e.target.value)}
              placeholder="203.0.113.10"
              className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-stone-300 rounded"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-stone-700 mb-1">
              Ban Reason
            </label>
            <input
              type="text"
              required
              value={banReason}
              onChange={(e) => setBanReason(e.target.value)}
              placeholder="Manual security block..."
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
            />
          </div>
          <button
            type="submit"
            disabled={banBusy}
            className="px-3 py-1.5 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded disabled:opacity-50"
          >
            {banBusy ? 'Banning...' : 'Ban Device'}
          </button>
        </form>
      )}

      {/* Security Incident Log */}
      <div className="space-y-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-stone-700">
          Recent Hack, Raid &amp; Spam Incident Log
        </h4>
        {allIncidents.length === 0 ? (
          <p className="text-xs text-stone-500">No security incidents recorded.</p>
        ) : (
          <div className="max-h-60 overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-lg">
            {allIncidents.slice(0, 30).map((inc) => (
              <div key={inc.id} className="p-3 text-xs flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-800 font-mono text-[10px] font-bold">
                      {inc.category}
                    </span>
                    <span className="font-mono text-[11px] text-stone-500">{inc.route}</span>
                    {inc.emailedToOwner && (
                      <span className="text-[10px] font-medium text-emerald-700">
                        Reviewed by {OWNER_SECURITY_EMAIL}
                      </span>
                    )}
                  </div>
                  <p className="text-stone-800">{inc.summary}</p>
                  <p className="text-[11px] text-stone-500 font-mono">
                    Device: {inc.deviceId} · IP: {inc.ipAddress}
                    {inc.attemptedUsername ? ` · Target: ${inc.attemptedUsername}` : ''}
                  </p>
                </div>
                <span className="text-[11px] text-stone-400 tabular-nums shrink-0">
                  {formatTimestamp(inc.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Confirmation Modal: Unban Device */}
      {confirmUnbanTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white border border-stone-200 shadow-2xl p-5 space-y-4">
            <h4 className="font-serif text-lg font-bold text-stone-900">Lift Device Ban?</h4>
            <p className="text-xs text-stone-600 leading-relaxed">
              Are you sure you want to unban device{' '}
              <span className="font-mono font-semibold text-stone-900">
                {confirmUnbanTarget.deviceId}
              </span>{' '}
              (IP: {confirmUnbanTarget.ipAddress})? This device will be able to access the portal
              and register again.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={unbanBusy}
                onClick={() => setConfirmUnbanTarget(null)}
                className="px-3.5 py-2 text-xs font-medium border border-stone-300 rounded-lg hover:bg-stone-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={unbanBusy}
                onClick={() => void handleConfirmUnban()}
                className="px-4 py-2 text-xs font-semibold bg-red-700 hover:bg-red-800 text-white rounded-lg disabled:opacity-60"
              >
                {unbanBusy ? 'Unbanning...' : 'Confirm Unban'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
