import React, { useMemo, useState } from 'react';
import {
  User as UserIcon,
  FileText,
  Settings,
  LogOut,
  Search,
  Copy,
  Check,
  Send,
  ChevronRight,
  Scale,
  Shield,
  Building2,
  BookOpen,
  Gavel,
  Users,
  ArrowRight,
  Lock,
  Download,
} from 'lucide-react';
import type {
  CaseRecord,
  DiscordInquiry,
  DojPage,
  PublicUser,
  UserRole,
} from '../types.ts';
import {
  CRIMINAL_CODE_BOOKS,
  CRIMINAL_CODE_PREAMBLE,
} from '../data/criminalCode.ts';
import {
  BALITA_NGAYON,
  CHAIN_OF_COMMAND_SECTIONS,
  DISCORD_CONTACTS,
  DOJ_ABOUT_TEXT,
} from '../data/directory.ts';
import {
  apiFetch,
  formatCaseStage,
  formatRoleLabel,
  formatTimestamp,
} from '../utils/api.ts';
import {
  searchCriminalCode,
  filterCasesByQuery,
  type CriminalCodeMatchDetail,
} from '../utils/legalAnalyzer.ts';
import { DojSeal } from './DojSeal.tsx';
import { NewCaseForm } from './NewCaseForm.tsx';
import {
  downloadCaseRecordJpeg,
  downloadCaseRecordText,
} from '../utils/caseExport.ts';
import { SecurityShieldPanel } from './SecurityShieldPanel.tsx';

interface DojPortalAppProps {
  user: PublicUser;
  token: string;
  activePage: DojPage;
  onNavigate: (page: DojPage) => void;
  onLogout: () => void;
  cases: CaseRecord[];
  onRefreshCases: () => Promise<void>;
  inquiries: DiscordInquiry[];
  onRefreshInquiries: () => Promise<void>;
  onOpenDesktopApp: (appId: 'cidg' | 'rtc' | 'supreme_court') => void;
}

export const DojPortalApp: React.FC<DojPortalAppProps> = ({
  user,
  token,
  activePage,
  onNavigate,
  onLogout,
  cases,
  onRefreshCases,
  inquiries,
  onRefreshInquiries,
  onOpenDesktopApp,
}) => {
  const [profileOpen, setProfileOpen] = useState(false);

  // Constitution / Criminal Code filters
  const [codeSearch, setCodeSearch] = useState('');
  const [codeSeverity, setCodeSeverity] = useState<'ALL' | 'Minor' | 'Serious' | 'Grave'>('ALL');
  const [selectedBook, setSelectedBook] = useState<string>('ALL');

  // Contact form & copy state
  const [copiedHandle, setCopiedHandle] = useState<string | null>(null);
  const [recipientId, setRecipientId] = useState(DISCORD_CONTACTS[0].id);
  const [inquirySubject, setInquirySubject] = useState('');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [inquiryStatus, setInquiryStatus] = useState<string | null>(null);
  const [inquirySubmitting, setInquirySubmitting] = useState(false);

  // Case record inspection & DOJ endorsement
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(
    cases[0]?.id ?? null
  );
  const [endorsementNotes, setEndorsementNotes] = useState('');
  const [endorseBusy, setEndorseBusy] = useState(false);
  const [endorseFeedback, setEndorseFeedback] = useState<string | null>(null);
  const [showNewCaseForm, setShowNewCaseForm] = useState(false);
  const [caseSearch, setCaseSearch] = useState('');

  // Settings: password change & Admin role management
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordFeedback, setPasswordFeedback] = useState<string | null>(null);

  const [adminUsers, setAdminUsers] = useState<PublicUser[]>([]);
  const [adminLoaded, setAdminLoaded] = useState(false);
  const [adminMessage, setAdminMessage] = useState<string | null>(null);
  const [newAcctName, setNewAcctName] = useState('');
  const [newAcctUsername, setNewAcctUsername] = useState('');
  const [newAcctPassword, setNewAcctPassword] = useState('');
  const [newAcctRole, setNewAcctRole] = useState<UserRole>('CIDG');
  const [newAcctBadge, setNewAcctBadge] = useState('');

  const filteredRegistryCases = useMemo(
    () => filterCasesByQuery(cases, caseSearch),
    [cases, caseSearch]
  );

  const selectedCase = useMemo(
    () =>
      filteredRegistryCases.find((c) => c.id === selectedCaseId) ||
      filteredRegistryCases[0] ||
      cases[0] ||
      null,
    [filteredRegistryCases, cases, selectedCaseId]
  );

  const codeSearchResult = useMemo(
    () => searchCriminalCode(codeSearch),
    [codeSearch]
  );

  const codeMatchBySection = useMemo(() => {
    const map = new Map<number, CriminalCodeMatchDetail>();
    for (const item of codeSearchResult.matches) {
      map.set(item.section.sectionNumber, item);
    }
    return map;
  }, [codeSearchResult]);

  const filteredBooks = useMemo(() => {
    const hasQuery = codeSearch.trim().length > 0;
    return CRIMINAL_CODE_BOOKS.filter(
      (b) => hasQuery || selectedBook === 'ALL' || b.bookNumber === selectedBook
    )
      .map((book) => ({
        ...book,
        titles: book.titles
          .map((title) => ({
            ...title,
            sections: title.sections.filter((sec) => {
              const matchesSearch =
                !hasQuery || codeMatchBySection.has(sec.sectionNumber);
              const matchesSeverity =
                codeSeverity === 'ALL' ||
                (sec.classification &&
                  sec.classification.toLowerCase().includes(codeSeverity.toLowerCase()));
              return matchesSearch && matchesSeverity;
            }),
          }))
          .filter((t) => t.sections.length > 0),
      }))
      .filter((b) => b.titles.length > 0);
  }, [codeSearch, codeMatchBySection, codeSeverity, selectedBook]);

  const visibleRankedMatches = useMemo(() => {
    if (!codeSearch.trim()) return [];
    return codeSearchResult.matches.filter((m) => {
      if (codeSeverity === 'ALL') return true;
      return Boolean(
        m.section.classification &&
          m.section.classification.toLowerCase().includes(codeSeverity.toLowerCase())
      );
    });
  }, [codeSearch, codeSearchResult, codeSeverity]);

  const handleCopyDiscord = async (handle: string) => {
    try {
      await navigator.clipboard.writeText(handle);
      setCopiedHandle(handle);
      setTimeout(() => setCopiedHandle(null), 2000);
    } catch {
      setCopiedHandle(handle);
      setTimeout(() => setCopiedHandle(null), 2000);
    }
  };

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    setInquiryStatus(null);
    setInquirySubmitting(true);
    const official =
      DISCORD_CONTACTS.find((o) => o.id === recipientId) || DISCORD_CONTACTS[0];
    try {
      await apiFetch('/api/inquiries', {
        method: 'POST',
        token,
        body: {
          recipientOfficialId: official.id,
          recipientName: `${official.name} (${official.discordUsername})`,
          subject: inquirySubject,
          message: inquiryMessage,
          senderDiscord: user.discordHandle,
        },
      });
      setInquirySubject('');
      setInquiryMessage('');
      setInquiryStatus(`Inquiry logged for ${official.name} (${official.discordUsername}).`);
      await onRefreshInquiries();
    } catch (err) {
      setInquiryStatus(err instanceof Error ? err.message : 'Unable to send inquiry.');
    } finally {
      setInquirySubmitting(false);
    }
  };

  const handleDojEndorse = async (caseId: string) => {
    setEndorseBusy(true);
    setEndorseFeedback(null);
    try {
      await apiFetch(`/api/cases/${caseId}/endorse-rtc`, {
        method: 'POST',
        token,
        body: { endorsementNotes },
      });
      setEndorsementNotes('');
      setEndorseFeedback('Case officially endorsed to the Regional Trial Court.');
      await onRefreshCases();
    } catch (err) {
      setEndorseFeedback(err instanceof Error ? err.message : 'Endorsement failed.');
    } finally {
      setEndorseBusy(false);
    }
  };

  const loadAdminUsers = async () => {
    if (user.role !== 'ADMIN') return;
    try {
      const res = await apiFetch<{ users: PublicUser[] }>('/api/admin/users', { token });
      setAdminUsers(res.users);
      setAdminLoaded(true);
    } catch {
      // ignore
    }
  };

  const handleOpenPage = (page: DojPage) => {
    onNavigate(page);
    setProfileOpen(false);
    if (page === 'settings' && user.role === 'ADMIN' && !adminLoaded) {
      void loadAdminUsers();
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordFeedback(null);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        token,
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setPasswordFeedback('Password updated successfully.');
    } catch (err) {
      setPasswordFeedback(err instanceof Error ? err.message : 'Unable to update password.');
    }
  };

  const handleRoleChange = async (targetUserId: string, newRole: UserRole) => {
    setAdminMessage(null);
    try {
      await apiFetch(`/api/admin/users/${targetUserId}/role`, {
        method: 'PATCH',
        token,
        body: { role: newRole },
      });
      setAdminMessage('Personnel role updated.');
      await loadAdminUsers();
    } catch (err) {
      setAdminMessage(err instanceof Error ? err.message : 'Failed to update role.');
    }
  };

  const handleCreateAgencyUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminMessage(null);
    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        token,
        body: {
          displayName: newAcctName,
          username: newAcctUsername,
          password: newAcctPassword,
          role: newAcctRole,
          badgeId: newAcctBadge,
        },
      });
      setNewAcctName('');
      setNewAcctUsername('');
      setNewAcctPassword('');
      setNewAcctBadge('');
      setAdminMessage('New personnel account created.');
      await loadAdminUsers();
    } catch (err) {
      setAdminMessage(err instanceof Error ? err.message : 'Failed to create account.');
    }
  };

  const navItems: Array<{ id: DojPage; label: string }> = [
    { id: 'chain_of_command', label: 'CHAIN OF COMMAND' },
    { id: 'constitution', label: 'CONSTITUTION' },
    { id: 'about', label: 'ABOUT' },
    { id: 'contact', label: 'CONTACT' },
  ];

  return (
    <div className="min-h-full flex flex-col bg-gradient-to-br from-white via-[#FCF9F1] to-[#F3EAD8] text-stone-900">
      {/* White & Cream-White Gradient Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-gradient-to-b from-white via-[#FCF9F1] to-[#F4ECE0] shadow-xs">
        {/* Upper bar: Top-right Navigation + Profile Icon */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 pb-2 flex items-center justify-between gap-3 border-b border-stone-200/70">
          <button
            type="button"
            onClick={() => handleOpenPage('home')}
            className="text-xs font-medium tracking-wider uppercase text-stone-600 hover:text-[#132B5B] transition-colors whitespace-nowrap shrink-0"
          >
            Home Portal
          </button>

          <div className="flex items-center gap-3 sm:gap-6 min-w-0">
            <nav
              aria-label="Primary navigation"
              className="flex items-center gap-4 sm:gap-7 overflow-x-auto min-w-0"
            >
              {navItems.map((item) => {
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleOpenPage(item.id)}
                    className={`text-xs font-semibold tracking-wider whitespace-nowrap shrink-0 pb-1 border-b-2 transition-colors ${
                      active
                        ? 'text-[#132B5B] border-[#B8963E]'
                        : 'text-stone-700 border-transparent hover:text-[#132B5B] hover:border-stone-300'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Upper Right Profile Icon Dropdown */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full border border-stone-300 bg-white/90 hover:bg-white hover:border-[#132B5B] transition-colors"
                aria-label="Open profile menu"
                aria-expanded={profileOpen}
              >
                <span className="w-6 h-6 rounded-full bg-[#132B5B] text-white flex items-center justify-center">
                  <UserIcon className="w-3.5 h-3.5" />
                </span>
                <span className="hidden sm:inline text-xs font-medium text-stone-800 max-w-[110px] truncate">
                  {user.displayName}
                </span>
              </button>

              {profileOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setProfileOpen(false)}
                  />
                  <div className="absolute right-0 mt-2 w-60 rounded-lg border border-stone-200 bg-white shadow-xl z-30 py-1.5">
                    <div className="px-4 py-2.5 border-b border-stone-100">
                      <p className="text-xs font-semibold text-stone-900 truncate">
                        {user.displayName}
                      </p>
                      <p className="text-[11px] text-stone-500 truncate">
                        {formatRoleLabel(user.role)} · {user.badgeId}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenPage('case_record')}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-stone-700 hover:bg-[#FCF9F2] hover:text-[#132B5B] text-left"
                    >
                      <FileText className="w-4 h-4 text-stone-500" />
                      <span>Case Record</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenPage('settings')}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-stone-700 hover:bg-[#FCF9F2] hover:text-[#132B5B] text-left"
                    >
                      <Settings className="w-4 h-4 text-stone-500" />
                      <span>Settings</span>
                    </button>
                    <div className="my-1 border-t border-stone-100" />
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onLogout();
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50 text-left"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Logout</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Centered Brand Title (Philippine Republic Roleplay / DEPARTMENT OF JUSTICE) */}
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-center">
          <button
            type="button"
            onClick={() => handleOpenPage('home')}
            className="flex items-center gap-4 text-left group focus:outline-none"
          >
            <DojSeal size={62} className="shrink-0 transition-transform group-hover:scale-[1.02]" />
            <div className="min-w-0">
              <p className="font-serif text-xs sm:text-sm tracking-[0.22em] uppercase text-stone-800 font-medium">
                Philippine Republic Roleplay
              </p>
              <div className="h-[1.5px] w-full bg-gradient-to-r from-[#B8963E] via-[#D4B46A] to-transparent my-1" />
              <h1 className="font-serif text-xl sm:text-3xl font-bold tracking-[0.14em] text-[#132B5B] uppercase">
                Department of Justice
              </h1>
            </div>
          </button>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1">
        {activePage === 'home' && (
          <div>
            {/* Hero Band with white and cream-white gradient */}
            <section className="bg-gradient-to-b from-white/75 via-[#FAF4E8]/80 to-transparent border-b border-stone-200">
              <div className="max-w-7xl mx-auto px-6 py-12 lg:py-16">
                <div className="max-w-3xl flex flex-col justify-center">
                  <p className="text-xs font-medium tracking-widest uppercase text-stone-500 mb-3">
                    Kagawaran ng Katarungan · Official Roleplay Portal
                  </p>
                  <h2 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-semibold text-stone-900 leading-tight [text-wrap:balance] mb-4">
                    Upholding the Rule of Law Across the Republic of PRRP
                  </h2>
                  <p className="text-base text-stone-600 leading-relaxed max-w-2xl mb-8">
                    Serving as the principal legal counsel and prosecution arm of the Philippine
                    Republic Roleplay government—ensuring transparent investigations, accountable
                    trial proceedings, and strict constitutional due process.
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handleOpenPage('constitution')}
                      className="px-5 py-2.5 bg-[#132B5B] hover:bg-[#0E2147] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      Read PRRP Criminal Code
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenPage('chain_of_command')}
                      className="px-5 py-2.5 bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      View Chain of Command
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* BALITA NGAYON Section (echoing picture 1) */}
            <section className="max-w-7xl mx-auto px-6 py-12 border-b border-stone-200">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div>
                  <p className="text-xs uppercase tracking-widest text-stone-500 mb-1">
                    Official Gazettes & Advisories
                  </p>
                  <div className="inline-block bg-gradient-to-r from-[#132B5B] to-[#1D4ED8] text-white px-5 py-2 rounded-sm">
                    <h3 className="font-serif text-lg font-bold tracking-wider uppercase">
                      Balita Ngayon
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenPage('case_record')}
                  className="text-xs font-semibold text-[#132B5B] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <span>Inspect Public Case Record</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {BALITA_NGAYON.map((item) => (
                  <article
                    key={item.id}
                    className="p-6 rounded-lg border border-stone-200 bg-white flex flex-col justify-between"
                  >
                    <div>
                      <div className="text-xs text-stone-500 mb-2 flex items-center gap-2">
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{item.date}</span>
                      </div>
                      <h4 className="font-serif text-lg font-semibold text-stone-900 leading-snug mb-2.5">
                        {item.headline}
                      </h4>
                      <p className="text-sm text-stone-600 leading-relaxed">{item.summary}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {/* Anti-Bypassing Case Pipeline & Agency Terminals */}
            <section className="max-w-7xl mx-auto px-6 py-12">
              <div className="mb-8">
                <p className="text-xs uppercase tracking-widest text-stone-500 mb-1">
                  Institutional Workflow
                </p>
                <h3 className="font-serif text-2xl font-semibold text-stone-900">
                  Authorized Case Filing & Judicial Elevation Pipeline
                </h3>
                <p className="text-sm text-stone-600 mt-1 max-w-2xl">
                  To protect due process and prevent bypassing trial jurisdiction, investigative
                  reports must pass through the Department of Justice or Regional Trial Court before
                  reaching the Supreme Court.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="p-6 rounded-lg border border-stone-200 bg-[#FAF6EE] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-mono text-xs font-semibold text-stone-500">
                        STAGE 01
                      </span>
                      <Shield className="w-4 h-4 text-[#132B5B]" />
                    </div>
                    <h4 className="font-serif text-lg font-semibold text-stone-900 mb-1.5">
                      CIDG Investigative Desk
                    </h4>
                    <p className="text-xs text-stone-600 leading-relaxed mb-4">
                      Restricted exclusively to roled CIDG personnel. Submits investigative papers
                      to DOJ Prosecution or the Regional Trial Court. Direct filing to the Supreme
                      Court is disabled.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDesktopApp('cidg')}
                    className="text-xs font-semibold text-[#132B5B] hover:underline flex items-center gap-1"
                  >
                    <span>Open CIDG App</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-6 rounded-lg border border-stone-200 bg-[#FAF6EE] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-mono text-xs font-semibold text-stone-500">
                        STAGE 02
                      </span>
                      <Gavel className="w-4 h-4 text-[#132B5B]" />
                    </div>
                    <h4 className="font-serif text-lg font-semibold text-stone-900 mb-1.5">
                      Regional Trial Court (RTC)
                    </h4>
                    <p className="text-xs text-stone-600 leading-relaxed mb-4">
                      Receives CIDG reports and DOJ informations. Conducts trial review, issues
                      rulings, remands incomplete files, or formally elevates certified papers to the
                      Supreme Court.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDesktopApp('rtc')}
                    className="text-xs font-semibold text-[#132B5B] hover:underline flex items-center gap-1"
                  >
                    <span>Open Regional Trial Court App</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="p-6 rounded-lg border border-stone-200 bg-[#FAF6EE] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-mono text-xs font-semibold text-stone-500">
                        STAGE 03
                      </span>
                      <Scale className="w-4 h-4 text-[#132B5B]" />
                    </div>
                    <h4 className="font-serif text-lg font-semibold text-stone-900 mb-1.5">
                      Supreme Court of PRRP
                    </h4>
                    <p className="text-xs text-stone-600 leading-relaxed mb-4">
                      Highest judicial authority. Receives appellate dockets exclusively upon formal
                      submission from the Regional Trial Court.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDesktopApp('supreme_court')}
                    className="text-xs font-semibold text-[#132B5B] hover:underline flex items-center gap-1"
                  >
                    <span>Open Supreme Court App</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </section>
          </div>
        )}

        {activePage === 'chain_of_command' && (
          <section className="max-w-5xl mx-auto px-6 py-12">
            <div className="border-b-2 border-[#132B5B] pb-6 mb-10">
              <p className="text-xs uppercase tracking-widest text-stone-500 mb-2">
                Organizational Structure · Republic of PRRP
              </p>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#132B5B] text-[#E5C158] flex items-center justify-center shrink-0">
                  <Scale className="w-5 h-5" />
                </div>
                <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-900">
                  Department of Justice : Chain of Command
                </h2>
              </div>
              <p className="text-sm text-stone-600 mt-3 max-w-3xl leading-relaxed">
                Pursuant to Book IX, Title XIII (Sections 54–58) of the PRRP Criminal Code,
                executive, prosecutorial, investigative, and judicial offices operate under
                defined chains of authority and institutional oversight.
              </p>
            </div>

            <div className="space-y-8">
              {CHAIN_OF_COMMAND_SECTIONS.map((section, sectionIdx) => (
                <div
                  key={section.id}
                  className={
                    sectionIdx < CHAIN_OF_COMMAND_SECTIONS.length - 1
                      ? 'pb-8 border-b border-stone-300'
                      : ''
                  }
                >
                  <div className="mb-4">
                    <h3 className="font-serif text-2xl font-semibold text-[#132B5B]">
                      {section.title}
                    </h3>
                    {section.subtitle && (
                      <p className="text-sm font-semibold uppercase tracking-wider text-stone-600 mt-1">
                        {section.subtitle}
                      </p>
                    )}
                    {section.description && (
                      <p className="text-sm text-stone-600 mt-1.5">
                        {section.description}
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {section.positions.map((item) => (
                      <div
                        key={item.id}
                        className="p-5 rounded-lg border border-stone-200 bg-white space-y-2"
                      >
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                            Position
                          </p>
                          <h4 className="font-serif text-lg font-semibold text-stone-900">
                            {item.position}
                          </h4>
                        </div>

                        <div className="pt-1 flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-semibold text-stone-700">
                            {item.currentLabel}:
                          </span>
                          {item.incumbent ? (
                            <span className="font-semibold text-[#132B5B]">
                              {item.incumbent}
                            </span>
                          ) : (
                            <span className="text-xs italic text-stone-400">—</span>
                          )}
                        </div>

                        {item.duties && (
                          <div className="pt-2 border-t border-stone-100 text-xs text-stone-600 leading-relaxed">
                            <span className="font-semibold text-stone-800">Duties: </span>
                            {item.duties}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {activePage === 'constitution' && (
          <section className="max-w-7xl mx-auto px-6 py-10">
            <div className="border-b border-stone-200 pb-6 mb-8">
              <p className="text-xs uppercase tracking-widest text-stone-500 mb-2">
                {CRIMINAL_CODE_PREAMBLE.subtitle}
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#132B5B] mb-3">
                {CRIMINAL_CODE_PREAMBLE.heading}
              </h2>
              <p className="text-sm font-medium text-stone-700 leading-relaxed max-w-4xl">
                {CRIMINAL_CODE_PREAMBLE.longTitle}
              </p>
            </div>

            {/* Search and Classification Filters */}
            <div className="space-y-3 mb-8">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-xl">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    value={codeSearch}
                    onChange={(e) => setCodeSearch(e.target.value)}
                    placeholder="Type an incident or chat word (e.g. namaril, nagnakaw, pumatay, suhol, section 35)..."
                    className="w-full pl-10 pr-20 py-2 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                  />
                  {codeSearch && (
                    <button
                      type="button"
                      onClick={() => setCodeSearch('')}
                      className="absolute right-2.5 top-1.5 px-2 py-1 text-xs font-medium text-stone-600 hover:text-stone-950 rounded hover:bg-stone-100"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
                    {(['ALL', 'Minor', 'Serious', 'Grave'] as const).map((sev) => (
                      <button
                        key={sev}
                        type="button"
                        onClick={() => setCodeSeverity(sev)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          codeSeverity === sev
                            ? 'bg-white text-stone-900 shadow-xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        {sev === 'ALL' ? 'All Classifications' : `${sev} Offenses`}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Incident Chat Keywords */}
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
                <span className="font-medium text-stone-500">Quick Incident Search:</span>
                {['namaril', 'nagnakaw', 'pumatay', 'suhol', 'kotong', 'peke', 'walang warrant'].map(
                  (sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => setCodeSearch(sample)}
                      className={`px-2.5 py-1 rounded border text-xs transition-colors ${
                        codeSearch.trim().toLowerCase() === sample
                          ? 'bg-[#132B5B] text-white border-[#132B5B]'
                          : 'bg-white text-stone-700 border-stone-300 hover:border-[#132B5B]'
                      }`}
                    >
                      {sample}
                    </button>
                  )
                )}
              </div>

              {/* Automatic Matched Articles Summary */}
              {codeSearch.trim().length > 0 && visibleRankedMatches.length > 0 && (
                <div className="p-4 rounded-lg border border-amber-300 bg-[#FFFDF7] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                      Automatic Criminal Code Article Matches ({visibleRankedMatches.length})
                    </p>
                    <p className="text-xs text-stone-600">
                      Query: <span className="font-semibold text-stone-900">“{codeSearch.trim()}”</span>
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {visibleRankedMatches.slice(0, 6).map((item) => (
                      <a
                        key={item.section.sectionNumber}
                        href={`#criminal-section-${item.section.sectionNumber}`}
                        className="p-3 rounded-md border border-stone-200 bg-white hover:border-[#132B5B] transition-colors block"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-serif text-sm font-semibold text-[#132B5B]">
                            Section {item.section.sectionNumber}. {item.section.title}
                          </span>
                          {item.section.classification && (
                            <span className="text-[11px] font-medium text-stone-500 shrink-0">
                              {item.section.classification}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-600 mt-1">{item.reasons[0]}</p>
                        {item.matchedTerms.length > 0 && (
                          <p className="text-[11px] text-amber-800 font-medium mt-1">
                            Matched: {item.matchedTerms.slice(0, 4).join(', ')}
                          </p>
                        )}
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Book Navigation Rail */}
              <aside className="lg:col-span-3 lg:sticky lg:top-36 border border-stone-200 rounded-lg bg-white p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
                  Index of Books
                </p>
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setSelectedBook('ALL')}
                    className={`w-full text-left px-3 py-2 rounded-md text-xs font-medium transition-colors ${
                      selectedBook === 'ALL'
                        ? 'bg-[#132B5B] text-white'
                        : 'text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    All Books (I – X · Sections 1–62)
                  </button>
                  {CRIMINAL_CODE_BOOKS.map((book) => (
                    <button
                      key={book.bookNumber}
                      type="button"
                      onClick={() => setSelectedBook(book.bookNumber)}
                      className={`w-full text-left px-3 py-2 rounded-md text-xs transition-colors ${
                        selectedBook === book.bookNumber
                          ? 'bg-[#132B5B] text-white font-medium'
                          : 'text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      <span className="font-mono font-semibold mr-1.5">{book.bookNumber}</span>
                      <span className="block text-[11px] opacity-85 truncate">{book.bookName}</span>
                    </button>
                  ))}
                </div>
              </aside>

              {/* Legal Text Reading Column */}
              <div className="lg:col-span-9 space-y-10">
                {filteredBooks.length === 0 ? (
                  <div className="p-8 border border-stone-200 rounded-lg bg-white text-center text-sm text-stone-600">
                    No sections matched your current search or classification filter.
                  </div>
                ) : (
                  filteredBooks.map((book) => (
                    <div
                      key={book.bookNumber}
                      className="p-6 sm:p-8 rounded-lg border border-stone-200 bg-white space-y-8"
                    >
                      <div className="border-b border-stone-200 pb-4">
                        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-amber-800">
                          {book.bookNumber}
                        </p>
                        <h3 className="font-serif text-2xl font-semibold text-stone-900 mt-1">
                          {book.bookName}
                        </h3>
                      </div>

                      {book.titles.map((title) => (
                        <div key={title.titleCode} className="space-y-5">
                          <h4 className="text-xs font-bold uppercase tracking-[0.16em] text-[#132B5B]">
                            {title.titleCode} — {title.titleName}
                          </h4>

                          <div className="divide-y divide-stone-100">
                            {title.sections.map((sec) => {
                              const matchInfo = codeMatchBySection.get(sec.sectionNumber);
                              return (
                                <article
                                  key={sec.sectionNumber}
                                  id={`criminal-section-${sec.sectionNumber}`}
                                  className="py-4 first:pt-0 last:pb-0 scroll-mt-36"
                                >
                                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1.5">
                                    <h5 className="font-serif text-lg font-semibold text-stone-900">
                                      <span className="tabular-nums">
                                        Section {sec.sectionNumber}.
                                      </span>{' '}
                                      {sec.title}
                                    </h5>
                                    {sec.classification && (
                                      <span className="text-xs font-medium text-stone-600">
                                        Classification: {sec.classification} Offense
                                      </span>
                                    )}
                                  </div>
                                  {codeSearch.trim() && matchInfo && matchInfo.reasons[0] && (
                                    <p className="text-xs font-medium text-amber-800 mb-1.5">
                                      {matchInfo.reasons[0]}
                                    </p>
                                  )}
                                  <div className="space-y-1.5 text-sm text-stone-700 leading-relaxed max-w-prose">
                                    {sec.body.map((para, idx) => (
                                      <p key={idx}>{para}</p>
                                    ))}
                                  </div>
                                  {sec.penalty && (
                                    <p className="mt-2 text-xs text-stone-600">
                                      <strong className="text-stone-800">Authorized Penalty:</strong>{' '}
                                      {sec.penalty}
                                    </p>
                                  )}
                                </article>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  ))
                )}

                {/* Enactment Signature Block */}
                <div className="p-8 rounded-lg border border-stone-200 bg-[#FAF6EE]">
                  <h4 className="font-serif text-lg font-bold tracking-wider uppercase text-[#132B5B] mb-6">
                    Enactment
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-stone-700">
                    <div>
                      <div className="border-b border-stone-400 h-8 mb-2" />
                      <p className="font-semibold text-stone-900">Approved by:</p>
                      <p>Head of State / Authorized Legislative Authority</p>
                    </div>
                    <div>
                      <div className="border-b border-stone-400 h-8 mb-2" />
                      <p className="font-semibold text-stone-900">Certified by:</p>
                      <p>Speaker of the Legislature</p>
                    </div>
                    <div>
                      <div className="border-b border-stone-400 h-8 mb-2" />
                      <p className="font-semibold text-stone-900">Date of Enactment</p>
                      <p>Official Publication Record</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {activePage === 'about' && (
          <section className="max-w-5xl mx-auto px-6 py-12 space-y-10">
            <div className="border-b border-stone-200 pb-6">
              <p className="text-xs uppercase tracking-widest text-stone-500 mb-2">
                Kagawaran ng Katarungan · Institutional Profile
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-900">
                About the Department of Justice
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-7 p-8 rounded-lg border border-stone-200 bg-white flex flex-col justify-center">
                <p className="font-serif text-xl sm:text-2xl text-stone-900 leading-relaxed mb-6">
                  {DOJ_ABOUT_TEXT}
                </p>
                <p className="text-sm text-stone-600 leading-relaxed">
                  Within the Philippine Republic Roleplay governance framework, the Department of
                  Justice coordinates closely with investigative bureaus such as the CIDG and NBI
                  while honoring the constitutional independence of the Regional Trial Courts and the
                  Supreme Court under Book IX of the PRRP Criminal Code.
                </p>
              </div>
              <div className="lg:col-span-5 rounded-lg overflow-hidden border border-stone-200 bg-stone-100">
                <img
                  src="/src/assets/images/doj_hall_banner_1796205238779.jpg"
                  alt="Department of Justice Hall"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover min-h-[240px]"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-lg border border-stone-200 bg-[#FAF6EE]">
                <BookOpen className="w-5 h-5 text-[#132B5B] mb-3" />
                <h3 className="font-serif text-lg font-semibold text-stone-900 mb-1.5">
                  Legal Counsel
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Provides authoritative legal opinions and statutory interpretation for executive
                  departments and law enforcement agencies.
                </p>
              </div>
              <div className="p-6 rounded-lg border border-stone-200 bg-[#FAF6EE]">
                <Building2 className="w-5 h-5 text-[#132B5B] mb-3" />
                <h3 className="font-serif text-lg font-semibold text-stone-900 mb-1.5">
                  Prosecution Arm
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Under Section 55 of the Criminal Code, authorized DOJ prosecutors review
                  investigative findings and prosecute violations before competent courts.
                </p>
              </div>
              <div className="p-6 rounded-lg border border-stone-200 bg-[#FAF6EE]">
                <Scale className="w-5 h-5 text-[#132B5B] mb-3" />
                <h3 className="font-serif text-lg font-semibold text-stone-900 mb-1.5">
                  Due Process & Fairness
                </h3>
                <p className="text-xs text-stone-600 leading-relaxed">
                  Upholds the presumption of innocence (Section 5) and prohibits bypassing trial
                  court jurisdiction prior to Supreme Court review.
                </p>
              </div>
            </div>
          </section>
        )}

        {activePage === 'contact' && (
          <section className="max-w-6xl mx-auto px-6 py-12 space-y-10">
            <div className="border-b border-stone-200 pb-6">
              <p className="text-xs uppercase tracking-widest text-stone-500 mb-2">
                Official Discord Directory · Republic of PRRP
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-stone-900">
                Contact Officials via Discord
              </h2>
              <p className="text-sm text-stone-600 mt-2 max-w-2xl">
                Visitors, counsel, and personnel may direct message (DM) the designated officials
                below through Discord or submit an official dispatch log using the form.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Officials Discord Cards */}
              <div className="lg:col-span-7 space-y-4">
                {DISCORD_CONTACTS.map((official) => (
                  <div
                    key={official.id}
                    className="p-5 rounded-lg border border-stone-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="text-xs text-stone-500">
                        <span>{official.agency}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{official.officeHours}</span>
                      </div>
                      <h3 className="font-serif text-lg font-semibold text-stone-900">
                        {official.name}
                      </h3>
                      <p className="text-xs font-medium text-[#132B5B]">{official.position}</p>
                      <p className="text-xs text-stone-600">{official.inquiryScope}</p>
                    </div>

                    <div className="shrink-0 flex flex-col sm:items-end gap-2">
                      <code className="font-mono text-xs px-3 py-1.5 rounded bg-[#FAF6EE] border border-stone-200 text-stone-900">
                        {official.discordUsername}
                      </code>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyDiscord(official.discordUsername)}
                          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-stone-300 hover:bg-stone-50 text-stone-700 whitespace-nowrap shrink-0"
                        >
                          {copiedHandle === official.discordUsername ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-700" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Discord</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRecipientId(official.id)}
                          className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#132B5B] text-white hover:bg-[#0E2147] whitespace-nowrap shrink-0"
                        >
                          Message
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Send Inquiry Form */}
              <div className="lg:col-span-5 p-6 rounded-lg border border-stone-200 bg-white space-y-4">
                <h3 className="font-serif text-xl font-semibold text-stone-900">
                  Log Official Discord Dispatch
                </h3>
                <p className="text-xs text-stone-600">
                  Record an inquiry for the selected officer or magistrate alongside your Discord DM.
                </p>

                {inquiryStatus && (
                  <div className="p-3 rounded-lg border border-stone-200 bg-[#FAF6EE] text-xs text-stone-800">
                    {inquiryStatus}
                  </div>
                )}

                <form onSubmit={handleSendInquiry} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Recipient Official
                    </label>
                    <select
                      value={recipientId}
                      onChange={(e) => setRecipientId(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                    >
                      {DISCORD_CONTACTS.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name} — {o.discordUsername}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Your Discord Handle
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={user.discordHandle}
                      className="w-full px-3 py-2 text-sm font-mono bg-stone-50 border border-stone-200 rounded-lg text-stone-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Subject
                    </label>
                    <input
                      type="text"
                      required
                      value={inquirySubject}
                      onChange={(e) => setInquirySubject(e.target.value)}
                      placeholder="e.g. Request for Hearing Schedule / Legal Query"
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Message Details
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={inquiryMessage}
                      onChange={(e) => setInquiryMessage(e.target.value)}
                      placeholder="Write your official message..."
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={inquirySubmitting}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#132B5B] hover:bg-[#0E2147] text-white text-sm font-medium rounded-lg transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>{inquirySubmitting ? 'Submitting...' : 'Submit Discord Dispatch'}</span>
                  </button>
                </form>

                {inquiries.length > 0 && (
                  <div className="pt-4 border-t border-stone-200">
                    <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                      Recent Dispatches ({inquiries.length})
                    </p>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                      {inquiries.slice(0, 5).map((inq) => (
                        <div
                          key={inq.id}
                          className="p-2.5 rounded border border-stone-200 bg-[#FDFBF7] text-xs"
                        >
                          <p className="font-semibold text-stone-900">{inq.subject}</p>
                          <p className="text-stone-500">To: {inq.recipientName}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {activePage === 'case_record' && (
          <section className="max-w-7xl mx-auto px-6 py-10 space-y-6">
            <div className="border-b border-stone-200 pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-stone-500 mb-1">
                  Profile Archive · Judicial & Prosecutorial Docket
                </p>
                <h2 className="font-serif text-3xl font-semibold text-stone-900">
                  Case Record Registry
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-xs text-stone-600 tabular-nums">
                  Total Dockets Logged: <strong>{cases.length}</strong>
                </p>
                {['DOJ', 'RTC', 'CIDG', 'ADMIN'].includes(user.role) && (
                  <button
                    type="button"
                    onClick={() => setShowNewCaseForm((prev) => !prev)}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {showNewCaseForm ? 'Close Filing Form' : '+ Submit Filed Case'}
                  </button>
                )}
              </div>
            </div>

            {showNewCaseForm && ['DOJ', 'RTC', 'CIDG', 'ADMIN'].includes(user.role) && (
              <NewCaseForm
                user={user}
                token={token}
                defaultDestination={user.role === 'DOJ' ? 'DOJ' : 'RTC'}
                heading="Submit New Case Filing / Investigative Paper"
                onCancel={() => setShowNewCaseForm(false)}
                onSubmitted={async (created) => {
                  setSelectedCaseId(created.id);
                  setShowNewCaseForm(false);
                  setEndorseFeedback(
                    `Case ${created.docketNumber} submitted and added to the registry.`
                  );
                  await onRefreshCases();
                }}
              />
            )}

            {endorseFeedback && (
              <div className="p-3 rounded-lg border border-stone-200 bg-[#FAF6EE] text-xs text-stone-800">
                {endorseFeedback}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Docket Table */}
              <div className="lg:col-span-6 border border-stone-200 rounded-lg bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-stone-200 bg-[#FAF6EE] space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-stone-700">
                    <span>Active & Historical Cases ({filteredRegistryCases.length})</span>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
                    <input
                      type="text"
                      value={caseSearch}
                      onChange={(e) => setCaseSearch(e.target.value)}
                      placeholder="Search case by one word (e.g. namaril, nagnakaw, pumatay, accused, case no.)..."
                      className="w-full pl-8 pr-14 py-1.5 text-xs bg-white border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
                    />
                    {caseSearch && (
                      <button
                        type="button"
                        onClick={() => setCaseSearch('')}
                        className="absolute right-1.5 top-1 px-1.5 py-0.5 text-[11px] text-stone-500 hover:text-stone-900"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                {filteredRegistryCases.length === 0 ? (
                  <div className="p-8 text-center text-sm text-stone-500">
                    {cases.length === 0
                      ? 'No cases have been filed yet.'
                      : `No cases matched "${caseSearch}".`}
                  </div>
                ) : (
                  <div className="divide-y divide-stone-100">
                    {filteredRegistryCases.map((c) => {
                      const active = selectedCase?.id === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCaseId(c.id)}
                          className={`w-full text-left p-4 transition-colors ${
                            active ? 'bg-[#F5EFE2]' : 'hover:bg-stone-50'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs text-stone-500 mb-1">
                            <span className="font-mono font-semibold text-[#132B5B] tabular-nums">
                              {c.docketNumber}
                            </span>
                            <span>{formatCaseStage(c.stage)}</span>
                          </div>
                          <p className="text-sm font-semibold text-stone-900">{c.title}</p>
                          <p className="text-xs text-stone-600 mt-1">
                            Accused: {c.respondent} · Filed by {c.cidgOfficerName}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Selected Case Detail */}
              <div className="lg:col-span-6 border border-stone-200 rounded-lg bg-white p-6 space-y-5">
                {!selectedCase ? (
                  <p className="text-sm text-stone-500">Select a case record to inspect details.</p>
                ) : (
                  <>
                    <div className="border-b border-stone-200 pb-4">
                      <div className="flex items-center justify-between gap-2 text-xs text-stone-500 mb-1">
                        <span className="font-mono font-semibold text-[#132B5B]">
                          {selectedCase.docketNumber}
                        </span>
                        <span>{formatCaseStage(selectedCase.stage)}</span>
                      </div>
                      <h3 className="font-serif text-xl font-semibold text-stone-900">
                        {selectedCase.title}
                      </h3>
                      <p className="text-xs text-stone-600 mt-1">
                        Versus: {selectedCase.complainant || 'People of the Republic of PRRP'} · Accused:{' '}
                        {selectedCase.respondent} · Incident Date:{' '}
                        <span className="tabular-nums">{selectedCase.incidentDate}</span>
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-3">
                        <button
                          type="button"
                          onClick={() => downloadCaseRecordJpeg(selectedCase)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download Case Record (JPEG)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => downloadCaseRecordText(selectedCase)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Download (.txt)</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 text-xs">
                      <p className="font-semibold text-stone-800">
                        CIDG Filing: {selectedCase.cidgPaperTitle}
                      </p>
                      <p className="text-stone-600 leading-relaxed">
                        {selectedCase.cidgReportBody}
                      </p>
                      {selectedCase.citedSections.length > 0 && (
                        <p className="text-stone-500">
                          Cited PRRP Criminal Code: {selectedCase.citedSections.join(', ')}
                        </p>
                      )}
                    </div>

                    {/* DOJ Prosecutor Endorsement Action when SUBMITTED_TO_DOJ */}
                    {selectedCase.stage === 'SUBMITTED_TO_DOJ' &&
                      (user.role === 'DOJ' || user.role === 'ADMIN') && (
                        <div className="p-4 rounded-lg border border-stone-200 bg-[#FAF6EE] space-y-3">
                          <p className="text-xs font-semibold text-[#132B5B]">
                            DOJ Prosecutorial Review (Section 55)
                          </p>
                          <textarea
                            rows={3}
                            value={endorsementNotes}
                            onChange={(e) => setEndorsementNotes(e.target.value)}
                            placeholder="Enter DOJ Information / Endorsement notes for the Regional Trial Court..."
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg bg-white"
                          />
                          <button
                            type="button"
                            disabled={endorseBusy}
                            onClick={() => handleDojEndorse(selectedCase.id)}
                            className="px-4 py-2 text-xs font-medium bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-lg"
                          >
                            {endorseBusy ? 'Endorsing...' : 'Endorse Case to Regional Trial Court'}
                          </button>
                        </div>
                      )}

                    {selectedCase.rtcPaperTitle && (
                      <div className="p-4 rounded-lg border border-stone-200 bg-[#FDFBF7] space-y-1 text-xs">
                        <p className="font-semibold text-stone-900">
                          Regional Trial Court Paper: {selectedCase.rtcPaperTitle}
                        </p>
                        <p className="text-stone-600">{selectedCase.rtcResolutionNotes}</p>
                      </div>
                    )}

                    {selectedCase.scRulingTitle && (
                      <div className="p-4 rounded-lg border border-stone-200 bg-[#FAF6EE] space-y-1 text-xs">
                        <p className="font-semibold text-[#132B5B]">
                          Supreme Court Ruling: {selectedCase.scRulingTitle}
                        </p>
                        <p className="text-stone-700">{selectedCase.scRulingBody}</p>
                      </div>
                    )}

                    {/* Timeline */}
                    <div className="border-t border-stone-200 pt-4">
                      <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-3">
                        Chain of Custody & Routing Log
                      </p>
                      <div className="space-y-3">
                        {selectedCase.timeline.map((entry) => (
                          <div key={entry.id} className="text-xs border-b border-stone-100 pb-2.5">
                            <div className="flex items-center justify-between text-stone-500">
                              <span className="font-semibold text-stone-800">{entry.agency}</span>
                              <span className="tabular-nums">{formatTimestamp(entry.timestamp)}</span>
                            </div>
                            <p className="font-medium text-[#132B5B] mt-0.5">{entry.action}</p>
                            <p className="text-stone-600 mt-0.5">{entry.notes}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>
        )}

        {activePage === 'settings' && (
          <section className="max-w-5xl mx-auto px-6 py-10 space-y-8">
            <div className="border-b border-stone-200 pb-5">
              <p className="text-xs uppercase tracking-widest text-stone-500 mb-1">
                Account & Clearance Preferences
              </p>
              <h2 className="font-serif text-3xl font-semibold text-stone-900">
                Workstation Settings
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Account Summary */}
              <div className="p-6 rounded-lg border border-stone-200 bg-white space-y-3">
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  Personnel Profile
                </h3>
                <dl className="divide-y divide-stone-100 text-xs">
                  <div className="py-2 flex justify-between">
                    <dt className="text-stone-500">Display Name</dt>
                    <dd className="font-medium text-stone-900">{user.displayName}</dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-stone-500">Username</dt>
                    <dd className="font-mono text-stone-900">{user.username}</dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-stone-500">Assigned Role</dt>
                    <dd className="font-semibold text-[#132B5B]">{formatRoleLabel(user.role)}</dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-stone-500">Badge / ID</dt>
                    <dd className="font-mono text-stone-900">{user.badgeId}</dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-stone-500">Department</dt>
                    <dd className="text-stone-800 text-right max-w-[60%]">{user.department}</dd>
                  </div>
                </dl>
              </div>

              {/* Password Update */}
              <div className="p-6 rounded-lg border border-stone-200 bg-white space-y-4">
                <h3 className="font-serif text-lg font-semibold text-stone-900">
                  Update Password
                </h3>
                {passwordFeedback && (
                  <div className="p-2.5 rounded border border-stone-200 bg-[#FAF6EE] text-xs text-stone-800">
                    {passwordFeedback}
                  </div>
                )}
                <form onSubmit={handleChangePassword} className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      Current Password
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-700 mb-1">
                      New Password (min. 6 characters)
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-medium bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-lg"
                  >
                    Save New Password
                  </button>
                </form>
              </div>
            </div>

            {/* Admin Personnel & Role Management */}
            {user.role === 'ADMIN' ? (
              <div className="p-6 rounded-lg border border-stone-200 bg-white space-y-6">
                <div className="flex items-center justify-between gap-4 border-b border-stone-200 pb-4">
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-stone-900 flex items-center gap-2">
                      <Users className="w-5 h-5 text-[#132B5B]" />
                      <span>Personnel Role & Agency Clearance Control</span>
                    </h3>
                    <p className="text-xs text-stone-600 mt-0.5">
                      Assign CIDG, Regional Trial Court, Supreme Court, or DOJ roles to authorized
                      personnel.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={loadAdminUsers}
                    className="px-3 py-1.5 text-xs font-medium border border-stone-300 rounded-md hover:bg-stone-50"
                  >
                    Refresh Roster
                  </button>
                </div>

                {adminMessage && (
                  <div className="p-3 rounded-lg border border-stone-200 bg-[#FAF6EE] text-xs text-stone-800">
                    {adminMessage}
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-stone-200 text-stone-500">
                        <th className="py-2 pr-4 font-semibold">Personnel</th>
                        <th className="py-2 pr-4 font-semibold">Username</th>
                        <th className="py-2 pr-4 font-semibold">Badge</th>
                        <th className="py-2 font-semibold">Assigned Agency Role</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {adminUsers.map((u) => (
                        <tr key={u.id}>
                          <td className="py-2.5 pr-4 font-medium text-stone-900">{u.displayName}</td>
                          <td className="py-2.5 pr-4 font-mono text-stone-600">{u.username}</td>
                          <td className="py-2.5 pr-4 font-mono text-stone-600">{u.badgeId}</td>
                          <td className="py-2.5">
                            <select
                              value={u.role}
                              onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                              className="px-2.5 py-1 text-xs border border-stone-300 rounded bg-white"
                            >
                              <option value="CITIZEN">Citizen / Visitor</option>
                              <option value="CIDG">CIDG Personnel</option>
                              <option value="DOJ">DOJ Prosecutor</option>
                              <option value="RTC">Regional Trial Court</option>
                              <option value="SUPREME_COURT">Supreme Court</option>
                              <option value="ADMIN">System Administrator</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <form
                  onSubmit={handleCreateAgencyUser}
                  className="pt-4 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
                >
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={newAcctName}
                      onChange={(e) => setNewAcctName(e.target.value)}
                      placeholder="Agent P. Cruz"
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      required
                      value={newAcctUsername}
                      onChange={(e) => setNewAcctUsername(e.target.value)}
                      placeholder="agent.cruz"
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-stone-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newAcctPassword}
                      onChange={(e) => setNewAcctPassword(e.target.value)}
                      placeholder="Min 6 chars"
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Role
                    </label>
                    <select
                      value={newAcctRole}
                      onChange={(e) => setNewAcctRole(e.target.value as UserRole)}
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded bg-white"
                    >
                      <option value="CIDG">CIDG Personnel</option>
                      <option value="RTC">Regional Trial Court</option>
                      <option value="SUPREME_COURT">Supreme Court</option>
                      <option value="DOJ">DOJ Prosecutor</option>
                      <option value="CITIZEN">Citizen / Visitor</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium bg-[#132B5B] hover:bg-[#0E2147] text-white rounded whitespace-nowrap"
                  >
                    Add Personnel
                  </button>
                </form>
              </div>
            ) : (
              <div className="p-5 rounded-lg border border-stone-200 bg-[#FAF6EE] flex items-center gap-3 text-xs text-stone-700">
                <Lock className="w-4 h-4 text-stone-500 shrink-0" />
                <span>
                  Agency clearances (such as CIDG, Regional Trial Court, or Supreme Court access) are
                  managed by the Workstation Administrator.
                </span>
              </div>
            )}
            {/* Anti-Hack, Anti-Raid & Device-Ban Security Shield (gemsonmangaba831@gmail.com) */}
            {(user.role === 'ADMIN' || user.username === 'doj#prrp') && (
              <SecurityShieldPanel user={user} token={token} />
            )}
          </section>
        )}
      </main>

      {/* Clean Institutional Footer */}
      <footer className="border-t border-stone-200 bg-[#F7F2E7] px-6 py-5 text-xs text-stone-600">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>
            Philippine Republic Roleplay · Department of Justice (Kagawaran ng Katarungan)
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleOpenPage('chain_of_command')}
              className="hover:text-[#132B5B]"
            >
              Chain of Command
            </button>
            <button
              type="button"
              onClick={() => handleOpenPage('constitution')}
              className="hover:text-[#132B5B]"
            >
              Criminal Code
            </button>
            <button
              type="button"
              onClick={() => handleOpenPage('about')}
              className="hover:text-[#132B5B]"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handleOpenPage('contact')}
              className="hover:text-[#132B5B]"
            >
              Contact
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
