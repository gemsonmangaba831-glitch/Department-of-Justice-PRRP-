import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  ShieldAlert,
  Ban,
  KeyRound,
} from 'lucide-react';
import type { PublicUser, SecurityIncidentCategory, UserRole } from '../types.ts';
import { apiFetch, formatTimestamp } from '../utils/api.ts';
import {
  clearCachedDeviceBanReceipt,
  getCachedDeviceBanReceipt,
  setCachedDeviceBanReceipt,
  type DeviceBanNotice,
} from '../utils/deviceSecurity.ts';
import { DojSeal } from './DojSeal.tsx';

const OWNER_SECURITY_EMAIL = 'gemsonmangaba831@gmail.com';

interface LoginScreenProps {
  onAuthenticated: (token: string, user: PublicUser) => void;
  onReplayEntrance?: () => void;
  entranceVisible?: boolean;
  initialBanNotice?: DeviceBanNotice | null;
  onBanCleared?: () => void;
}

type LoginRoleOption = 'AUTO' | Exclude<UserRole, 'ADMIN'>;

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onAuthenticated,
  onReplayEntrance,
  entranceVisible = false,
  initialBanNotice = null,
  onBanCleared,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Form fields
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginRole, setLoginRole] = useState<LoginRoleOption>('AUTO');
  const [department, setDepartment] = useState<Exclude<UserRole, 'ADMIN'>>('CITIZEN');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clockText, setClockText] = useState('');
  const [banNotice, setBanNotice] = useState<DeviceBanNotice | null>(
    () => initialBanNotice || getCachedDeviceBanReceipt()
  );

  // Self-hosted Security Owner access (no Google Cloud / billing setup required)
  const [ownerPanelOpen, setOwnerPanelOpen] = useState(false);
  const [ownerClaimed, setOwnerClaimed] = useState<boolean>(true);
  const [ownerEmailInput, setOwnerEmailInput] = useState(OWNER_SECURITY_EMAIL);
  const [ownerPasswordInput, setOwnerPasswordInput] = useState('');
  const [ownerBusy, setOwnerBusy] = useState(false);

  useEffect(() => {
    if (initialBanNotice) {
      setBanNotice(initialBanNotice);
    }
  }, [initialBanNotice]);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const [deviceStatus, ownerStatus] = await Promise.all([
          apiFetch<{
            banned: boolean;
            ownerEmail?: string;
            banRecord?: {
              id: string;
              category: SecurityIncidentCategory;
              reason: string;
              bannedAt: string;
            };
          }>('/api/security/device-status'),
          apiFetch<{ ownerEmail: string; claimed: boolean }>('/api/security/owner-status'),
        ]);
        if (!active) return;
        setOwnerClaimed(ownerStatus.claimed);
        if (deviceStatus.banned && deviceStatus.banRecord) {
          const receipt: DeviceBanNotice = {
            id: deviceStatus.banRecord.id,
            category: deviceStatus.banRecord.category,
            reason: deviceStatus.banRecord.reason,
            bannedAt: deviceStatus.banRecord.bannedAt,
            ownerEmail: deviceStatus.ownerEmail || OWNER_SECURITY_EMAIL,
          };
          setBanNotice(receipt);
          setCachedDeviceBanReceipt(receipt);
        } else {
          clearCachedDeviceBanReceipt();
          setBanNotice(null);
          onBanCleared?.();
        }
      } catch {
        // Keep cached state if offline
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, [onBanCleared]);

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClockText(
        now.toLocaleTimeString('en-PH', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        })
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 15000);
    return () => clearInterval(timer);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/login', {
        method: 'POST',
        body: {
          username,
          password,
          requestedRole: loginRole === 'AUTO' ? undefined : loginRole,
        },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      const latestBan = getCachedDeviceBanReceipt();
      if (latestBan) setBanNotice(latestBan);
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch<{ token: string; user: PublicUser }>('/api/auth/register', {
        method: 'POST',
        body: { username, department, password },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      const latestBan = getCachedDeviceBanReceipt();
      if (latestBan) setBanNotice(latestBan);
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setOwnerBusy(true);
    try {
      const endpoint = ownerClaimed ? '/api/security/owner-login' : '/api/security/owner-claim';
      const res = await apiFetch<{ token: string; user: PublicUser }>(endpoint, {
        method: 'POST',
        body: {
          email: ownerEmailInput,
          password: ownerPasswordInput,
        },
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Security Owner authentication failed.');
    } finally {
      setOwnerBusy(false);
    }
  };

  const todayFormatted = new Date().toLocaleDateString('en-PH', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const renderOwnerAccessSection = (buttonLabel: string) => (
    <div className="pt-3 border-t border-stone-200 space-y-2.5">
      {!ownerPanelOpen ? (
        <button
          type="button"
          onClick={() => {
            setOwnerPanelOpen(true);
            setError(null);
          }}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#FAF6EE] hover:bg-[#F3ECDD] text-[#132B5B] border border-stone-300 rounded-lg text-xs font-semibold transition-colors"
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>{buttonLabel}</span>
        </button>
      ) : (
        <form
          onSubmit={handleOwnerSubmit}
          className="p-3.5 rounded-lg border border-stone-300 bg-[#FAF6EE] space-y-2.5"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#132B5B]">
              {ownerClaimed
                ? 'Security Owner Sign In'
                : 'First-Time Security Owner Setup'}
            </p>
            <button
              type="button"
              onClick={() => setOwnerPanelOpen(false)}
              className="text-[11px] text-stone-500 hover:text-stone-800"
            >
              Close
            </button>
          </div>
          <p className="text-[11px] text-stone-600">
            {ownerClaimed
              ? `Sign in with your Security Owner password for ${OWNER_SECURITY_EMAIL}.`
              : `Create an 8+ character Security Owner password for ${OWNER_SECURITY_EMAIL} to manage device bans directly.`}
          </p>
          <input
            type="email"
            required
            value={ownerEmailInput}
            onChange={(e) => setOwnerEmailInput(e.target.value)}
            className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-stone-300 rounded"
          />
          <input
            type="password"
            required
            minLength={ownerClaimed ? 1 : 8}
            value={ownerPasswordInput}
            onChange={(e) => setOwnerPasswordInput(e.target.value)}
            placeholder={
              ownerClaimed
                ? 'Enter Security Owner password'
                : 'Set Security Owner password (min. 8 chars)'
            }
            className="w-full px-3 py-1.5 text-xs bg-white border border-stone-300 rounded"
          />
          <button
            type="submit"
            disabled={ownerBusy}
            className="w-full py-2 px-3 bg-[#132B5B] hover:bg-[#0E2147] text-white text-xs font-semibold rounded disabled:opacity-60"
          >
            {ownerBusy
              ? 'Verifying...'
              : ownerClaimed
              ? 'Enter Security Owner Console'
              : 'Activate & Enter Security Console'}
          </button>
        </form>
      )}
    </div>
  );

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-gradient-to-br from-white via-[#FCF9F1] to-[#F2E9D6] text-stone-900 flex flex-col justify-between">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(255,255,255,0.9),transparent_55%),radial-gradient(circle_at_bottom_right,rgba(229,213,182,0.45),transparent_60%)]" />

      {/* Top OS bar */}
      <header className="relative z-10 flex items-center justify-between px-4 py-4 sm:px-8 sm:py-5 border-b border-stone-200 bg-white/70 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <DojSeal size={34} />
          <div className="leading-tight">
            <p className="text-xs tracking-widest uppercase text-amber-800 font-semibold">
              Philippine Republic Roleplay
            </p>
            <p className="text-sm font-semibold text-[#132B5B]">
              Justice Workstation OS
            </p>
          </div>
        </div>
        <div className="text-right tabular-nums">
          <p className="text-sm font-medium text-stone-900">{clockText}</p>
          <p className="text-xs text-stone-600">{todayFormatted}</p>
        </div>
      </header>

      {/* Center Sign-In Terminal */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
        <div
          className={`w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white/95 text-stone-900 rounded-xl border border-stone-200 shadow-2xl overflow-hidden transition-all duration-500 ${
            entranceVisible
              ? 'opacity-0 translate-y-4 scale-[0.985]'
              : 'doj-login-enter opacity-100 translate-y-0 scale-100'
          }`}
        >
          {/* Left Institutional Brief */}
          <div className="lg:col-span-5 bg-gradient-to-b from-white via-[#FCF9F2] to-[#F3ECDD] p-5 sm:p-8 flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-stone-200">
            <div className="flex items-center gap-3 mb-6">
              <DojSeal size={56} />
              <div>
                <p className="text-[11px] font-semibold tracking-[0.18em] uppercase text-stone-600">
                  Philippine Republic Roleplay
                </p>
                <div className="h-px bg-amber-600/50 my-1" />
                <h1 className="font-serif text-lg font-bold text-[#132B5B] tracking-wide">
                  DEPARTMENT OF JUSTICE
                </h1>
              </div>
            </div>

            <h2 className="font-serif text-2xl font-semibold text-stone-900 leading-snug mb-3">
              Workstation Sign-In Required
            </h2>
            <p className="text-sm text-stone-600 leading-relaxed mb-4">
              Authenticate to access your PRRP desktop terminal. Once signed in, open the{' '}
              <strong className="text-stone-900">Department of Justice</strong> portal or launch
              authorized judicial and investigative applications according to your verified role.
            </p>
            <div className="p-3 rounded-lg border border-stone-200 bg-white/80 text-xs text-stone-600 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#132B5B] shrink-0 mt-0.5" />
              <span>
                Protected by PRRP Anti-Hack &amp; Anti-Raid Security Shield ({OWNER_SECURITY_EMAIL}).
                Hack, raid, or spam attempts trigger an automatic permanent device ban.
              </span>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="lg:col-span-7 p-5 sm:p-8 bg-white flex flex-col justify-center space-y-5">
            {banNotice ? (
              <div className="space-y-4">
                <div className="p-5 rounded-xl border-2 border-red-300 bg-red-50 text-red-950 space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0">
                      <Ban className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-widest text-red-700">
                        Security Enforcement · {banNotice.category}
                      </p>
                      <h3 className="font-serif text-xl font-bold text-red-950">
                        Device Permanently Banned
                      </h3>
                    </div>
                  </div>
                  <p className="text-xs leading-relaxed text-red-900">{banNotice.reason}</p>
                  <div className="p-3 rounded-lg bg-white/80 border border-red-200 text-[11px] text-red-900 space-y-1">
                    <p>
                      <strong>Action:</strong> Account creation and portal access are permanently
                      disabled on this device.
                    </p>
                    <p>
                      <strong>Ban Reference:</strong>{' '}
                      <span className="font-mono">{banNotice.id}</span>
                    </p>
                    <p>
                      <strong>Recorded:</strong> {formatTimestamp(banNotice.bannedAt)}
                    </p>
                    <p>
                      <strong>Security Owner:</strong> {banNotice.ownerEmail || OWNER_SECURITY_EMAIL}
                    </p>
                  </div>
                </div>

                {error && (
                  <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                    {error}
                  </div>
                )}

                <div className="space-y-1">
                  <p className="text-[11px] text-stone-500 flex items-center gap-1.5">
                    <ShieldAlert className="w-3.5 h-3.5 text-[#132B5B]" />
                    <span>Security Owner Override ({OWNER_SECURITY_EMAIL}):</span>
                  </p>
                  {renderOwnerAccessSection(`Security Owner Recovery (${OWNER_SECURITY_EMAIL})`)}
                </div>
              </div>
            ) : (
              <>
                {/* Segmented Mode Tabs */}
                <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      mode === 'login'
                        ? 'bg-white text-stone-900 shadow-sm'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Personnel &amp; Visitor Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                      mode === 'register'
                        ? 'bg-white text-stone-900 shadow-sm'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    Register Account
                  </button>
                </div>

                {error && (
                  <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
                    {error}
                  </div>
                )}

                {mode === 'login' ? (
                  <form onSubmit={handleLogin} className="space-y-4">
                    <div>
                      <h3 className="font-serif text-xl font-semibold text-stone-900">
                        Sign In to PRRP Workstation
                      </h3>
                      <p className="text-xs text-stone-500 mt-1">
                        Enter your username and password. Restricted roles verify exact official credentials.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Username
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Enter username"
                        className="w-full px-3.5 py-2.5 text-sm font-mono border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter password"
                          className="w-full px-3.5 py-2.5 pr-10 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-3 text-stone-400 hover:text-stone-700"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Role / Department Clearance
                      </label>
                      <select
                        value={loginRole}
                        onChange={(e) => setLoginRole(e.target.value as LoginRoleOption)}
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                      >
                        <option value="AUTO">Automatic (Based on Verified Account Credentials)</option>
                        <option value="DOJ">DOJ Prosecutor (Requires Official DOJ Credentials)</option>
                        <option value="SUPREME_COURT">Supreme Court Justice (Requires Official DOJ/SC Credentials)</option>
                        <option value="RTC">Regional Trial Court Judge (Requires Official RTC Credentials)</option>
                        <option value="CIDG">CIDG Personnel (Requires Official CIDG Credentials)</option>
                        <option value="CITIZEN">Citizen / Public Visitor</option>
                      </select>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#132B5B] hover:bg-[#0E2147] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60"
                    >
                      <span>{submitting ? 'Signing In...' : 'Sign In to Desktop'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleRegister} className="space-y-4">
                    <div>
                      <h3 className="font-serif text-xl font-semibold text-stone-900">
                        Create Workstation Account
                      </h3>
                      <p className="text-xs text-stone-500 mt-1">
                        Public registration creates a Citizen / Visitor account. Rapid multi-account
                        creation from the same device is automatically blocked.
                      </p>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Username
                      </label>
                      <input
                        type="text"
                        required
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Choose a username"
                        className="w-full px-3.5 py-2.5 text-sm font-mono border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Department
                      </label>
                      <select
                        value={department}
                        onChange={(e) =>
                          setDepartment(e.target.value as Exclude<UserRole, 'ADMIN'>)
                        }
                        className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                      >
                        <option value="CITIZEN">Citizen / Public Visitor</option>
                        <option value="DOJ">DOJ Prosecutor (Official Credentials Required)</option>
                        <option value="SUPREME_COURT">SC Justice (Official Credentials Required)</option>
                        <option value="RTC">RTC Judge (Official Credentials Required)</option>
                        <option value="CIDG">CIDG Personnel (Official Credentials Required)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Password (min. 6 characters)
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Create password"
                          className="w-full px-3.5 py-2.5 pr-10 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-3 text-stone-400 hover:text-stone-700"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#132B5B] hover:bg-[#0E2147] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>{submitting ? 'Creating Account...' : 'Register & Enter Desktop'}</span>
                    </button>
                  </form>
                )}

                {renderOwnerAccessSection(`Security Owner Access (${OWNER_SECURITY_EMAIL})`)}
              </>
            )}
          </div>
        </div>
      </main>

      {/* Quiet footer */}
      <footer className="relative z-10 px-4 sm:px-8 py-4 text-xs text-stone-600 flex flex-wrap items-center justify-between gap-2 border-t border-stone-200 bg-white/60">
        <span>Republic of PRRP · Department of Justice Workstation</span>
        <div className="flex items-center gap-4">
          {onReplayEntrance && (
            <button
              type="button"
              onClick={onReplayEntrance}
              className="text-xs font-medium text-[#132B5B] hover:underline whitespace-nowrap shrink-0"
            >
              Replay Entrance
            </button>
          )}
          <span>Authorized Personnel &amp; Citizens Only</span>
        </div>
      </footer>
    </div>
  );
};
