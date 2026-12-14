import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Download,
  FileCheck2,
  FilePlus2,
  FileText,
  Gavel,
  ImageDown,
  Lock,
  PenTool,
  Plus,
  RotateCw,
  Save,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CaseRecord,
  CourtCalendarRow,
  PublicUser,
  RtcOrderDocument,
  RtcOrderType,
} from '../types.ts';
import { apiFetch, formatTimestamp } from '../utils/api.ts';
import {
  buildRtcOrderParagraphs,
  downloadRtcOrderJpeg,
  downloadRtcOrderText,
  formatOrderTypeHeading,
} from '../utils/rtcOrderExport.ts';

interface RtcOrderAppProps {
  user: PublicUser;
  token: string;
  cases: CaseRecord[];
  rtcOrders: RtcOrderDocument[];
  onRefreshOrders: () => Promise<void>;
}

const ORDER_TEMPLATE_TABS: Array<{
  type: RtcOrderType;
  label: string;
  shortLabel: string;
}> = [
  { type: 'INFORMATION', label: 'Information', shortLabel: 'Information' },
  { type: 'WARRANT_OF_ARREST', label: 'Warrant of Arrest', shortLabel: 'Warrant of Arrest' },
  { type: 'SEARCH_WARRANT', label: 'Search Warrant', shortLabel: 'Search Warrant' },
  { type: 'COURT_CALENDAR', label: 'Court Calendar', shortLabel: 'Court Calendar' },
];

function buildNewOrderDraft(orderType: RtcOrderType, user: PublicUser): RtcOrderDocument {
  const now = new Date().toISOString();
  const todayReadable = new Date().toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const base: RtcOrderDocument = {
    id: `draft-${Date.now()}`,
    orderType,
    documentTitle:
      orderType === 'COURT_CALENDAR'
        ? `Court Calendar — ${todayReadable}`
        : `${formatOrderTypeHeading(orderType)} — 26-0000-0`,
    countryLine: 'Philippine Republic Roleplay',
    departmentLine: 'Department of Justice',
    regionLine: 'National Capital Judicial Region',
    caseNumber: orderType === 'SEARCH_WARRANT' ? '26-00000' : '26-0000-0',
    plaintiff: 'People of the Republic of PRRP',
    accusedOrRespondent: orderType === 'SEARCH_WARRANT' ? 'Respondent Name' : 'Accused Name',
    violationFor: 'Violation of PRRP Penal Code',
    signed: false,
    signatureRotation: 0,
    signerName:
      orderType === 'COURT_CALENDAR'
        ? 'HON. GEMS DEFENSOR'
        : user.displayName || 'PJ Gems Defensor',
    signerTitle:
      orderType === 'INFORMATION'
        ? 'Prosecutor / Position'
        : orderType === 'COURT_CALENDAR'
        ? 'Presiding Judge'
        : 'Judge',
    createdBy: user.displayName,
    createdAt: now,
    updatedAt: now,
  };

  if (orderType === 'INFORMATION') {
    base.undersignedPosition = 'City Prosecutor';
    base.incidentDate = todayReadable;
    base.incidentAddress = 'National Capital Region, PRRP';
    base.crimeDetails = 'willfully and unlawfully committed the offense charged';
    base.issuanceDate = todayReadable;
    base.bailRecommended = '50,000.00';
  } else if (orderType === 'WARRANT_OF_ARREST') {
    base.arrestName = 'ACCUSED NAME';
    base.arrestAddress = 'Metro Manila, PRRP';
    base.crimesList = 'Violation of PRRP Penal Code';
    base.bailStatus = 'NO BAIL';
    base.issuanceDate = todayReadable;
  } else if (orderType === 'SEARCH_WARRANT') {
    base.applicantName = 'CIDG Applicant Officer';
    base.witnessName = 'Corroborating Witness';
    base.violationStatute = 'Illegal Possession / Contraband Statute';
    base.possessionItems = 'firearms, documents, and contraband items';
    base.searchLocation = 'Premises / Residence / Belongings at Metro Manila';
  } else if (orderType === 'COURT_CALENDAR') {
    base.presidingJudgeHeader = 'HON. GEMS DEFENSOR';
    base.presidingJudgeSubtitle = 'Presiding Judge';
    base.calendarDateTime = `${todayReadable}, 8:00 PM`;
    base.calendarRows = [
      {
        id: `cal-${Date.now()}`,
        rowNumber: '1',
        criminalCaseNo: 'Criminal Case No.: 26-0002-1',
        caseTitle: 'PP vs. DON PABLO',
        forCharge: 'Violation of PRRP Penal Code',
        prosecutorName: 'Atty. Azrael Mondragon',
        prosecutorRole: 'Prosecutor',
        defenseName: 'N/A',
        defenseRole: 'For the accused',
        proceedingsType: 'Pre-Trial',
        scheduleText: `${todayReadable} — 8:00 PM`,
      },
    ];
  }

  return base;
}

export const RtcOrderApp: React.FC<RtcOrderAppProps> = ({
  user,
  token,
  cases,
  rtcOrders,
  onRefreshOrders,
}) => {
  const canEditOrders = user.role === 'RTC' || user.role === 'ADMIN';
  const isCidgUser = user.role === 'CIDG';

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [draft, setDraft] = useState<RtcOrderDocument | null>(null);
  const [isNewDraft, setIsNewDraft] = useState(false);
  const [showEditorPanel, setShowEditorPanel] = useState<boolean>(canEditOrders);
  const [filterType, setFilterType] = useState<'ALL' | RtcOrderType>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rtcOrders.filter((ord) => {
      if (filterType !== 'ALL' && ord.orderType !== filterType) return false;
      if (!q) return true;
      return (
        ord.documentTitle.toLowerCase().includes(q) ||
        ord.caseNumber.toLowerCase().includes(q) ||
        ord.accusedOrRespondent.toLowerCase().includes(q) ||
        ord.plaintiff.toLowerCase().includes(q) ||
        ord.signerName.toLowerCase().includes(q)
      );
    });
  }, [rtcOrders, filterType, searchQuery]);

  // Select initial saved order automatically when list loads
  useEffect(() => {
    if (isNewDraft) return;
    if (rtcOrders.length === 0) {
      if (!draft) {
        if (canEditOrders) {
          setDraft(buildNewOrderDraft('INFORMATION', user));
          setIsNewDraft(true);
        }
      }
      return;
    }

    const active = selectedOrderId
      ? rtcOrders.find((o) => o.id === selectedOrderId)
      : rtcOrders[0];

    if (active) {
      setSelectedOrderId(active.id);
      setDraft(JSON.parse(JSON.stringify(active)) as RtcOrderDocument);
    } else {
      setSelectedOrderId(rtcOrders[0].id);
      setDraft(JSON.parse(JSON.stringify(rtcOrders[0])) as RtcOrderDocument);
    }
  }, [rtcOrders, selectedOrderId, isNewDraft, canEditOrders, user]);

  const handleSelectSavedOrder = (order: RtcOrderDocument) => {
    setIsNewDraft(false);
    setSelectedOrderId(order.id);
    setDraft(JSON.parse(JSON.stringify(order)) as RtcOrderDocument);
    setFeedback(null);
  };

  const handleCreateTemplate = (orderType: RtcOrderType) => {
    if (!canEditOrders) return;
    setIsNewDraft(true);
    setSelectedOrderId(null);
    setDraft(buildNewOrderDraft(orderType, user));
    setShowEditorPanel(true);
    setFeedback(null);
  };

  const updateDraft = <K extends keyof RtcOrderDocument>(
    key: K,
    value: RtcOrderDocument[K]
  ) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleApplyCaseAutofill = (caseId: string) => {
    if (!draft || !caseId) return;
    const found = cases.find((c) => c.id === caseId);
    if (!found) return;

    const violationText =
      found.citedSections.length > 0
        ? found.citedSections.join(', ')
        : found.title;

    setDraft((prev) => {
      if (!prev) return prev;
      const next: RtcOrderDocument = {
        ...prev,
        caseNumber: found.docketNumber,
        plaintiff: found.complainant || 'People of the Republic of PRRP',
        accusedOrRespondent: found.respondent,
        violationFor: violationText,
        incidentDate: found.incidentDate,
        incidentAddress: found.incidentLocation,
        crimeDetails: found.cidgReportBody.slice(0, 500),
        arrestName: found.respondent.toUpperCase(),
        arrestAddress: found.incidentLocation,
        crimesList: violationText,
        applicantName: found.cidgOfficerName,
        violationStatute: violationText,
        possessionItems: found.evidenceSummary.slice(0, 400),
        searchLocation: found.incidentLocation,
        documentTitle: `${formatOrderTypeHeading(prev.orderType)} — ${found.docketNumber}`,
      };

      if (prev.orderType === 'COURT_CALENDAR') {
        const existingRows = prev.calendarRows || [];
        const newRow: CourtCalendarRow = {
          id: `cal-${Date.now()}`,
          rowNumber: String(existingRows.length + 1),
          criminalCaseNo: `Criminal Case No.: ${found.docketNumber}`,
          caseTitle: `PP vs. ${found.respondent.toUpperCase()}`,
          forCharge: violationText,
          prosecutorName: found.dojProsecutorName || 'Atty. Azrael Mondragon',
          prosecutorRole: 'Prosecutor',
          defenseName: 'N/A',
          defenseRole: 'For the accused',
          proceedingsType: 'Pre-Trial',
          scheduleText: `${found.incidentDate} — 8:00 PM`,
        };
        next.calendarRows = [...existingRows, newRow];
      }

      return next;
    });
    setFeedback({
      type: 'ok',
      text: `Auto-filled fields from docket ${found.docketNumber}.`,
    });
  };

  const handleAddCalendarRow = () => {
    if (!draft) return;
    const current = draft.calendarRows || [];
    const nextRow: CourtCalendarRow = {
      id: `cal-${Date.now()}`,
      rowNumber: String(current.length + 1),
      criminalCaseNo: 'Criminal Case No.: 26-0000-0',
      caseTitle: 'PP vs. ACCUSED',
      forCharge: 'Violation of PRRP Penal Code',
      prosecutorName: 'Prosecutor Name',
      prosecutorRole: 'Prosecutor',
      defenseName: 'N/A',
      defenseRole: 'For the accused',
      proceedingsType: 'Pre-Trial',
      scheduleText: 'December 2026 — 8:00 PM',
    };
    updateDraft('calendarRows', [...current, nextRow]);
  };

  const handleUpdateCalendarRow = (
    rowId: string,
    field: keyof CourtCalendarRow,
    val: string
  ) => {
    if (!draft) return;
    const rows = (draft.calendarRows || []).map((r) =>
      r.id === rowId ? { ...r, [field]: val } : r
    );
    updateDraft('calendarRows', rows);
  };

  const handleRemoveCalendarRow = (rowId: string) => {
    if (!draft) return;
    const rows = (draft.calendarRows || [])
      .filter((r) => r.id !== rowId)
      .map((r, idx) => ({ ...r, rowNumber: String(idx + 1) }));
    updateDraft('calendarRows', rows);
  };

  const persistOrder = async (override?: Partial<RtcOrderDocument>) => {
    if (!draft || !canEditOrders) return;
    setSaving(true);
    setFeedback(null);
    const payload = { ...draft, ...override };

    try {
      if (isNewDraft || draft.id.startsWith('draft-')) {
        const res = await apiFetch<{ order: RtcOrderDocument }>('/api/rtc-orders', {
          method: 'POST',
          token,
          body: payload,
        });
        setIsNewDraft(false);
        setSelectedOrderId(res.order.id);
        setDraft(JSON.parse(JSON.stringify(res.order)) as RtcOrderDocument);
        await onRefreshOrders();
        setFeedback({ type: 'ok', text: 'Document saved and published for download.' });
      } else {
        const res = await apiFetch<{ order: RtcOrderDocument }>(
          `/api/rtc-orders/${draft.id}`,
          {
            method: 'PATCH',
            token,
            body: payload,
          }
        );
        setDraft(JSON.parse(JSON.stringify(res.order)) as RtcOrderDocument);
        await onRefreshOrders();
        setFeedback({ type: 'ok', text: 'Document changes and signature saved.' });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save RTC Order.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSignOrder = async () => {
    if (!draft || !canEditOrders) return;
    const nextSigned = true;
    const effectiveSigner = draft.signerName.trim() || user.displayName;
    setDraft((prev) =>
      prev ? { ...prev, signed: nextSigned, signerName: effectiveSigner } : prev
    );
    if (!isNewDraft && !draft.id.startsWith('draft-')) {
      await persistOrder({ signed: nextSigned, signerName: effectiveSigner });
    }
  };

  const handleClearSignature = async () => {
    if (!draft || !canEditOrders) return;
    setDraft((prev) => (prev ? { ...prev, signed: false } : prev));
    if (!isNewDraft && !draft.id.startsWith('draft-')) {
      await persistOrder({ signed: false });
    }
  };

  const handleCycleSignatureRotation = () => {
    if (!draft || !canEditOrders) return;
    const cycle = [0, 90, 180, -90];
    const current = draft.signatureRotation ?? 0;
    const idx = cycle.indexOf(current);
    const nextRot = cycle[(idx + 1) % cycle.length];
    updateDraft('signatureRotation', nextRot);
  };

  const handleDeleteOrder = async () => {
    if (!draft || !canEditOrders || isNewDraft || draft.id.startsWith('draft-')) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await apiFetch<{ ok: boolean }>(`/api/rtc-orders/${draft.id}`, {
        method: 'DELETE',
        token,
      });
      setSelectedOrderId(null);
      setDraft(null);
      await onRefreshOrders();
      setFeedback({ type: 'ok', text: 'RTC Order removed.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to delete RTC Order.',
      });
    } finally {
      setDeleting(false);
    }
  };

  const paragraphs = draft ? buildRtcOrderParagraphs(draft) : [];

  return (
    <div className="min-h-full bg-[#FAF6EE] text-stone-900">
      {/* Top Institutional Header */}
      <div className="bg-gradient-to-r from-[#132B5B] via-[#1B3A75] to-[#132B5B] text-white px-5 py-4 border-b border-amber-500/30">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-lg bg-white p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="/assets/aistudio/image_67f3e6a9.png"
                alt="PRRP RTC Order Logo"
                className="w-full h-full object-cover object-[47%_46%] scale-[1.06]"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.2em] text-amber-300 font-semibold">
                Regional Trial Court · Document Issuance &amp; Warrants
              </p>
              <h1 className="font-serif text-lg sm:text-xl font-bold truncate">
                RTC ORDER
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canEditOrders ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500/20 border border-emerald-300/40 text-emerald-100 text-xs font-semibold whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>RTC Editor &amp; Signatory</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-400/20 border border-amber-300/40 text-amber-100 text-xs font-semibold whitespace-nowrap shrink-0">
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {isCidgUser ? 'CIDG Download-Only Access' : 'View & Download Only'}
                </span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Role Notice Bar for CIDG / non-RTC */}
      {!canEditOrders && (
        <div className="bg-amber-50 border-b border-amber-200 px-5 py-2.5 flex items-center gap-2.5 text-xs text-amber-950">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
          <p>
            <strong>
              {isCidgUser ? 'CIDG Access Policy:' : 'Read-Only Access:'}
            </strong>{' '}
            Select any issued Information, Warrant of Arrest, Search Warrant, or Court Calendar
            from the docket list below to preview and download the official document (JPEG or TXT).
            Only the <strong>RTC</strong> role can fill out, edit, or sign orders.
          </p>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[620px]">
        {/* Left Sidebar: Create New Template (RTC only) + Saved Documents List */}
        <aside className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-stone-300/80 bg-[#F4EFE4] p-4 space-y-4">
          {canEditOrders && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                <FilePlus2 className="w-3.5 h-3.5 text-[#132B5B]" />
                <span>Create Official Order</span>
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {ORDER_TEMPLATE_TABS.map((tab) => (
                  <button
                    key={tab.type}
                    type="button"
                    onClick={() => handleCreateTemplate(tab.type)}
                    className={`min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-semibold text-left border transition-colors ${
                      isNewDraft && draft?.orderType === tab.type
                        ? 'bg-[#132B5B] text-white border-[#132B5B] shadow-xs'
                        : 'bg-white hover:bg-stone-50 text-stone-800 border-stone-300'
                    }`}
                  >
                    + {tab.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Filter & Search */}
          <div className="space-y-2 pt-1 border-t border-stone-300/70">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search case no., name, order..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setFilterType('ALL')}
                className={`px-2 py-1 text-[11px] font-medium rounded border whitespace-nowrap shrink-0 ${
                  filterType === 'ALL'
                    ? 'bg-[#132B5B] text-white border-[#132B5B]'
                    : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                }`}
              >
                All ({rtcOrders.length})
              </button>
              {ORDER_TEMPLATE_TABS.map((tab) => (
                <button
                  key={tab.type}
                  type="button"
                  onClick={() => setFilterType(tab.type)}
                  className={`px-2 py-1 text-[11px] font-medium rounded border whitespace-nowrap shrink-0 ${
                    filterType === tab.type
                      ? 'bg-[#132B5B] text-white border-[#132B5B]'
                      : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-50'
                  }`}
                >
                  {tab.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Saved Orders List */}
          <div className="space-y-2 max-h-[420px] lg:max-h-[540px] overflow-y-auto pr-1">
            {filteredOrders.length === 0 ? (
              <div className="p-4 rounded-lg bg-white/80 border border-stone-200 text-xs text-stone-500 text-center">
                No matching RTC Orders found.
              </div>
            ) : (
              filteredOrders.map((ord) => {
                const isSelected = !isNewDraft && draft?.id === ord.id;
                return (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => handleSelectSavedOrder(ord)}
                    className={`w-full text-left p-3 rounded-xl border transition-all space-y-1 ${
                      isSelected
                        ? 'bg-white border-[#132B5B] ring-1 ring-[#132B5B]/30 shadow-sm'
                        : 'bg-white/85 hover:bg-white border-stone-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#132B5B]/10 text-[#132B5B]">
                        {formatOrderTypeHeading(ord.orderType)}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          ord.signed
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {ord.signed ? 'Signed' : 'Unsigned'}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-stone-900 line-clamp-1">
                      {ord.documentTitle}
                    </p>
                    <p className="text-[11px] text-stone-600 line-clamp-1">
                      {ord.orderType === 'COURT_CALENDAR'
                        ? ord.calendarDateTime || 'Court Schedule'
                        : `${ord.caseNumber} · ${ord.accusedOrRespondent}`}
                    </p>
                    <p className="text-[10px] text-stone-400">
                      Updated {formatTimestamp(ord.updatedAt)}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Main Document Area */}
        <section className="lg:col-span-8 xl:col-span-9 p-4 sm:p-6 space-y-5 overflow-y-auto">
          {!draft ? (
            <div className="max-w-xl mx-auto mt-12 p-8 rounded-2xl bg-white border border-stone-200 text-center space-y-3">
              <Gavel className="w-10 h-10 text-[#132B5B] mx-auto" />
              <h2 className="font-serif text-lg font-bold text-stone-900">
                Select an Official RTC Order
              </h2>
              <p className="text-xs text-stone-600">
                Choose a document from the left list to view or download, or create a new
                Information, Warrant of Arrest, Search Warrant, or Court Calendar if authorized.
              </p>
            </div>
          ) : (
            <>
              {/* Action Toolbar (Save / Download / Edit Toggle) */}
              <div className="bg-white border border-stone-300 rounded-xl p-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {canEditOrders && (
                    <>
                      <button
                        type="button"
                        onClick={() => setShowEditorPanel((v) => !v)}
                        className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                          showEditorPanel
                            ? 'bg-[#132B5B] text-white border-[#132B5B]'
                            : 'bg-[#FAF6EE] text-[#132B5B] border-stone-300 hover:bg-stone-100'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{showEditorPanel ? 'Hide Form Fields' : 'Fill / Edit Order'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => persistOrder()}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>{saving ? 'Saving...' : isNewDraft ? 'Publish Order' : 'Save Order'}</span>
                      </button>

                      {!isNewDraft && !draft.id.startsWith('draft-') && (
                        <button
                          type="button"
                          disabled={deleting}
                          onClick={handleDeleteOrder}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white hover:bg-red-50 text-red-700 border border-stone-300 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{deleting ? 'Removing...' : 'Delete'}</span>
                        </button>
                      )}
                    </>
                  )}
                </div>

                {/* Download Buttons — Always Accessible to CIDG & RTC */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void downloadRtcOrderJpeg(draft)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white shadow-xs transition-colors whitespace-nowrap shrink-0"
                  >
                    <ImageDown className="w-4 h-4" />
                    <span>Download Paper (JPEG)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadRtcOrderText(draft)}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download (.txt)</span>
                  </button>
                </div>
              </div>

              {feedback && (
                <div
                  className={`px-4 py-2.5 rounded-lg border text-xs font-medium flex items-center justify-between gap-2 ${
                    feedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-800'
                  }`}
                >
                  <span>{feedback.text}</span>
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    className="p-0.5 hover:opacity-70"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* RTC Fill-In Form Panel (Hidden from CIDG) */}
              {canEditOrders && showEditorPanel && (
                <div className="bg-white border border-stone-300 rounded-xl p-4 sm:p-5 shadow-2xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-3">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#132B5B]">
                        {formatOrderTypeHeading(draft.orderType)} — Template Fields
                      </p>
                      <p className="text-xs text-stone-500">
                        Fill in the court fields below or auto-fill directly from a filed docket case.
                      </p>
                    </div>

                    {cases.length > 0 && (
                      <select
                        defaultValue=""
                        onChange={(e) => {
                          if (e.target.value) handleApplyCaseAutofill(e.target.value);
                          e.target.value = '';
                        }}
                        aria-label="Auto-fill from Docket Case"
                        className="min-h-[38px] px-3 py-1.5 text-xs bg-[#FAF6EE] border border-stone-300 rounded-lg text-stone-800 focus:outline-none focus:border-[#132B5B]"
                      >
                        <option value="">Auto-Fill from Case Docket...</option>
                        {cases.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.docketNumber} — {c.respondent}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Common Metadata & Official Header */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                        Document List Title
                      </label>
                      <input
                        type="text"
                        value={draft.documentTitle}
                        onChange={(e) => updateDraft('documentTitle', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                        Header Line 1 (Republic)
                      </label>
                      <input
                        type="text"
                        value={draft.countryLine}
                        onChange={(e) => updateDraft('countryLine', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                        Header Line 2 (Department)
                      </label>
                      <input
                        type="text"
                        value={draft.departmentLine}
                        onChange={(e) => updateDraft('departmentLine', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                        Header Line 3 (Judicial Region)
                      </label>
                      <input
                        type="text"
                        value={draft.regionLine}
                        onChange={(e) => updateDraft('regionLine', e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                      />
                    </div>

                    {draft.orderType !== 'COURT_CALENDAR' && (
                      <>
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                            {draft.orderType === 'SEARCH_WARRANT'
                              ? 'Search Warrant No.'
                              : 'Criminal Case No.'}
                          </label>
                          <input
                            type="text"
                            value={draft.caseNumber}
                            onChange={(e) => updateDraft('caseNumber', e.target.value)}
                            placeholder="26-0000-0"
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                            Plaintiff
                          </label>
                          <input
                            type="text"
                            value={draft.plaintiff}
                            onChange={(e) => updateDraft('plaintiff', e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                            {draft.orderType === 'SEARCH_WARRANT' ? 'Respondent' : 'Accused'}
                          </label>
                          <input
                            type="text"
                            value={draft.accusedOrRespondent}
                            onChange={(e) => updateDraft('accusedOrRespondent', e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                            FOR: Violation Of
                          </label>
                          <input
                            type="text"
                            value={draft.violationFor}
                            onChange={(e) => updateDraft('violationFor', e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  {/* INFORMATION SPECIFIC */}
                  {draft.orderType === 'INFORMATION' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-stone-200">
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Undersigned Official / Title
                        </label>
                        <input
                          type="text"
                          value={draft.undersignedPosition || ''}
                          onChange={(e) => updateDraft('undersignedPosition', e.target.value)}
                          placeholder="City Prosecutor"
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Incident Date
                        </label>
                        <input
                          type="text"
                          value={draft.incidentDate || ''}
                          onChange={(e) => updateDraft('incidentDate', e.target.value)}
                          placeholder="December 05, 2026"
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Incident Address
                        </label>
                        <input
                          type="text"
                          value={draft.incidentAddress || ''}
                          onChange={(e) => updateDraft('incidentAddress', e.target.value)}
                          placeholder="Manila, National Capital Region"
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Crime Details (&ldquo;...did then and there, (Crime)&rdquo;)
                        </label>
                        <textarea
                          rows={2}
                          value={draft.crimeDetails || ''}
                          onChange={(e) => updateDraft('crimeDetails', e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                            Issuance Date
                          </label>
                          <input
                            type="text"
                            value={draft.issuanceDate || ''}
                            onChange={(e) => updateDraft('issuanceDate', e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                            Bail Recommended (₱)
                          </label>
                          <input
                            type="text"
                            value={draft.bailRecommended || ''}
                            onChange={(e) => updateDraft('bailRecommended', e.target.value)}
                            placeholder="50,000.00 or NO BAIL"
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* WARRANT OF ARREST SPECIFIC */}
                  {draft.orderType === 'WARRANT_OF_ARREST' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-stone-200">
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Name to Arrest
                        </label>
                        <input
                          type="text"
                          value={draft.arrestName || ''}
                          onChange={(e) => updateDraft('arrestName', e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Address / Whereabouts
                        </label>
                        <input
                          type="text"
                          value={draft.arrestAddress || ''}
                          onChange={(e) => updateDraft('arrestAddress', e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Bail / No Bail Status
                        </label>
                        <input
                          type="text"
                          value={draft.bailStatus || ''}
                          onChange={(e) => updateDraft('bailStatus', e.target.value)}
                          placeholder="NO BAIL or BAIL OF ₱50,000.00"
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Crimes Charged
                        </label>
                        <textarea
                          rows={2}
                          value={draft.crimesList || ''}
                          onChange={(e) => updateDraft('crimesList', e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Warrant Issuance Date
                        </label>
                        <input
                          type="text"
                          value={draft.issuanceDate || ''}
                          onChange={(e) => updateDraft('issuanceDate', e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                    </div>
                  )}

                  {/* SEARCH WARRANT SPECIFIC */}
                  {draft.orderType === 'SEARCH_WARRANT' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-stone-200">
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Applicant Name
                        </label>
                        <input
                          type="text"
                          value={draft.applicantName || ''}
                          onChange={(e) => updateDraft('applicantName', e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Witness(es)
                        </label>
                        <input
                          type="text"
                          value={draft.witnessName || ''}
                          onChange={(e) => updateDraft('witnessName', e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Violation Statute
                        </label>
                        <input
                          type="text"
                          value={draft.violationStatute || ''}
                          onChange={(e) => updateDraft('violationStatute', e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Items in Possession / Control
                        </label>
                        <textarea
                          rows={2}
                          value={draft.possessionItems || ''}
                          onChange={(e) => updateDraft('possessionItems', e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                          Address / Belonging to Search
                        </label>
                        <textarea
                          rows={2}
                          value={draft.searchLocation || ''}
                          onChange={(e) => updateDraft('searchLocation', e.target.value)}
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                        />
                      </div>
                    </div>
                  )}

                  {/* COURT CALENDAR SPECIFIC */}
                  {draft.orderType === 'COURT_CALENDAR' && (
                    <div className="space-y-4 pt-2 border-t border-stone-200">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                            Presiding Judge Heading
                          </label>
                          <input
                            type="text"
                            value={draft.presidingJudgeHeader || ''}
                            onChange={(e) => updateDraft('presidingJudgeHeader', e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                            Judge Subtitle
                          </label>
                          <input
                            type="text"
                            value={draft.presidingJudgeSubtitle || ''}
                            onChange={(e) => updateDraft('presidingJudgeSubtitle', e.target.value)}
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                            Calendar Date &amp; Time
                          </label>
                          <input
                            type="text"
                            value={draft.calendarDateTime || ''}
                            onChange={(e) => updateDraft('calendarDateTime', e.target.value)}
                            placeholder="05 December 2026, Sunday, 10:30 PM"
                            className="w-full px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-[#132B5B]"
                          />
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                            <CalendarDays className="w-4 h-4 text-[#132B5B]" />
                            <span>Calendar Case Rows</span>
                          </p>
                          <button
                            type="button"
                            onClick={handleAddCalendarRow}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#132B5B] hover:bg-[#0E2147] text-white text-xs font-semibold"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Case Row</span>
                          </button>
                        </div>

                        {(draft.calendarRows || []).map((row, idx) => (
                          <div
                            key={row.id}
                            className="p-3 rounded-lg bg-[#FAF6EE] border border-stone-300 space-y-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-[#132B5B]">
                                Entry #{idx + 1}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveCalendarRow(row.id)}
                                className="text-xs text-red-700 hover:underline inline-flex items-center gap-1"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Remove</span>
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                              <input
                                type="text"
                                value={row.criminalCaseNo}
                                onChange={(e) =>
                                  handleUpdateCalendarRow(row.id, 'criminalCaseNo', e.target.value)
                                }
                                placeholder="Criminal Case No.: 26-0002-1"
                                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                              />
                              <input
                                type="text"
                                value={row.caseTitle}
                                onChange={(e) =>
                                  handleUpdateCalendarRow(row.id, 'caseTitle', e.target.value)
                                }
                                placeholder="PP vs. DON PABLO"
                                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                              />
                              <input
                                type="text"
                                value={row.proceedingsType}
                                onChange={(e) =>
                                  handleUpdateCalendarRow(row.id, 'proceedingsType', e.target.value)
                                }
                                placeholder="Pre-Trial / Arraignment"
                                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                              />
                              <input
                                type="text"
                                value={row.forCharge}
                                onChange={(e) =>
                                  handleUpdateCalendarRow(row.id, 'forCharge', e.target.value)
                                }
                                placeholder="For: Charge details..."
                                className="sm:col-span-2 lg:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                              />
                              <input
                                type="text"
                                value={row.prosecutorName}
                                onChange={(e) =>
                                  handleUpdateCalendarRow(row.id, 'prosecutorName', e.target.value)
                                }
                                placeholder="Prosecutor Name"
                                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                              />
                              <input
                                type="text"
                                value={row.defenseName}
                                onChange={(e) =>
                                  handleUpdateCalendarRow(row.id, 'defenseName', e.target.value)
                                }
                                placeholder="Defense Counsel (or N/A)"
                                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                              />
                              <input
                                type="text"
                                value={row.scheduleText}
                                onChange={(e) =>
                                  handleUpdateCalendarRow(row.id, 'scheduleText', e.target.value)
                                }
                                placeholder="December 06, 2026 — 8:00 PM"
                                className="px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* LIVE OFFICIAL DOCUMENT PAPER (Exact DoJ Format with Header — no logo on format; transparent watermark appears only when downloaded) */}
              <div className="bg-white border border-stone-300 rounded-xl shadow-sm p-6 sm:p-10 font-serif text-stone-950">
                <div className="space-y-6">
                {/* Official 3-Line Header with Logo (Centered on all documents) */}
                <div className="flex flex-col items-center text-center pb-3 border-b border-stone-200">
                  <div className="w-16 h-16 mb-2 flex items-center justify-center overflow-hidden">
                    <img
                      src="/assets/aistudio/image_67f3e6a9.png"
                      alt="Philippine Republic Roleplay Seal"
                      className="w-full h-full object-cover object-[47%_46%] scale-[1.06] mix-blend-multiply select-none pointer-events-none"
                    />
                  </div>
                  <div className="space-y-0.5 text-xs sm:text-sm">
                    <p className="font-semibold">{draft.countryLine || 'Philippine Republic Roleplay'}</p>
                    <p className="font-bold">{draft.departmentLine || 'Department of Justice'}</p>
                    <p>{draft.regionLine || 'National Capital Judicial Region'}</p>
                  </div>
                </div>

                {draft.orderType === 'COURT_CALENDAR' ? (
                  <>
                    {/* Court Calendar Header */}
                    <div className="text-center space-y-1 pb-4">
                      <p className="text-sm font-bold uppercase">
                        {draft.presidingJudgeHeader || 'HON. GEMS DEFENSOR'}
                      </p>
                      <p className="text-xs text-stone-700">
                        {draft.presidingJudgeSubtitle || 'Presiding Judge'}
                      </p>
                      <h2 className="text-base sm:text-lg font-bold pt-4">
                        COURT CALENDAR
                      </h2>
                      <p className="text-xs sm:text-sm text-stone-900">
                        {draft.calendarDateTime}
                      </p>
                    </div>

                    {/* 3-Column Court Calendar Table (CASE NO. | TITLE | PROCEEDINGS) */}
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse border border-stone-900 text-xs sm:text-sm">
                        <thead>
                          <tr>
                            <th className="border border-stone-900 px-3 py-2.5 text-center font-bold w-[14%]">
                              CASE NO.
                            </th>
                            <th className="border border-stone-900 px-3 py-2.5 text-center font-bold w-[58%]">
                              TITLE
                            </th>
                            <th className="border border-stone-900 px-3 py-2.5 text-center font-bold w-[28%]">
                              PROCEEDINGS
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {(draft.calendarRows || []).map((row, idx) => (
                            <tr key={row.id} className="align-top">
                              <td className="border border-stone-900 p-3 text-center">
                                {row.rowNumber || idx + 1}
                              </td>
                              <td className="border border-stone-900 p-3 space-y-3">
                                <div>
                                  <p className="font-semibold">{row.criminalCaseNo}</p>
                                  <p className="font-bold uppercase">{row.caseTitle}</p>
                                </div>
                                <p className="text-xs leading-relaxed">
                                  For: {row.forCharge}
                                </p>
                                <div className="text-xs">
                                  <p>{row.prosecutorName}</p>
                                  <p className="text-stone-700">
                                    {row.prosecutorRole || 'Prosecutor'}
                                  </p>
                                </div>
                                <div className="text-xs">
                                  <p>{row.defenseName || 'N/A'}</p>
                                  <p className="text-stone-700">
                                    {row.defenseRole || 'For the accused'}
                                  </p>
                                </div>
                              </td>
                              <td className="border border-stone-900 p-3 space-y-8">
                                <p className="font-semibold">{row.proceedingsType}</p>
                                <p className="text-xs">{row.scheduleText}</p>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Case / Warrant No. Line for Warrants */}
                    {draft.orderType !== 'INFORMATION' && (
                      <div className="text-left pb-1">
                        <p className="text-xs sm:text-sm font-bold">
                          {draft.orderType === 'SEARCH_WARRANT'
                            ? `SEARCH WARRANT NO. ${draft.caseNumber}`
                            : `CRIMINAL CASE NO. ${draft.caseNumber}`}
                        </p>
                      </div>
                    )}

                    {/* Two-Column Case Caption */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start text-xs sm:text-sm">
                      <div className="sm:col-span-6 space-y-3">
                        <div>
                          <p>{draft.plaintiff},</p>
                          <p className="text-right pr-6">
                            {draft.orderType === 'INFORMATION' ? 'Plaintiff' : 'Plaintiff,'}
                          </p>
                        </div>
                        <p className="text-center">-versus-</p>
                        <div>
                          <p>{draft.accusedOrRespondent},</p>
                          <p className="text-right pr-6">
                            {draft.orderType === 'SEARCH_WARRANT'
                              ? 'Respondent,'
                              : draft.orderType === 'INFORMATION'
                              ? 'Accused'
                              : 'Accused,'}
                          </p>
                        </div>
                      </div>

                      <div className="sm:col-span-6 space-y-6">
                        <p className="font-bold">
                          {draft.orderType === 'INFORMATION'
                            ? `CRIMINAL CASE NO. ${draft.caseNumber}`
                            : formatOrderTypeHeading(draft.orderType)}
                        </p>
                        {draft.orderType === 'INFORMATION' && draft.violationFor && (
                          <p>FOR: Violation of {draft.violationFor}</p>
                        )}
                      </div>
                    </div>

                    {/* Centered Heading for INFORMATION */}
                    {draft.orderType === 'INFORMATION' && (
                      <div className="text-center py-2">
                        <h2 className="text-base sm:text-lg font-bold">INFORMATION</h2>
                      </div>
                    )}

                    {/* Legal Body Paragraphs */}
                    <div className="space-y-4 text-sm leading-relaxed text-justify">
                      {paragraphs.map((para, idx) => {
                        const isCommandHeader =
                          para === 'TO ANY OFFICER OF THE LAW:' ||
                          para.startsWith('BAIL RECOMMENDED:');
                        return (
                          <p
                            key={idx}
                            className={
                              isCommandHeader ? 'font-bold tracking-wide' : 'indent-8'
                            }
                          >
                            {para}
                          </p>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* Signature & Name Block — Exact bottom right layout (Name / Position) */}
                <div className="pt-6 flex justify-end text-xs">
                  <div className="text-center w-64">

                    <div className="border-b border-stone-400 min-h-14 pt-2 pb-1 flex flex-col items-center justify-end relative">
                      {draft.signed ? (
                        <div className="relative flex flex-col items-center justify-center w-full">
                          <div className="h-14 w-48 flex items-center justify-center overflow-visible">
                            <img
                              src="/assets/aistudio/image_f8a26b18.png"
                              alt="Official Judicial Signature"
                              className={
                                Math.abs((draft.signatureRotation ?? 0) % 180) === 90
                                  ? 'w-14 h-40 object-contain mix-blend-multiply select-none pointer-events-none'
                                  : 'h-14 w-auto max-w-[190px] object-contain mix-blend-multiply select-none pointer-events-none'
                              }
                              style={{ transform: `rotate(${draft.signatureRotation ?? 0}deg)` }}
                            />
                          </div>

                          {canEditOrders && (
                            <div className="flex items-center gap-1.5 mt-1 font-sans">
                              <button
                                type="button"
                                onClick={handleCycleSignatureRotation}
                                className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium bg-stone-100 hover:bg-stone-200 text-stone-700 rounded border border-stone-300 transition-colors"
                                title="Rotate signature orientation"
                              >
                                <RotateCw className="w-2.5 h-2.5" />
                                <span>Rotate</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleClearSignature()}
                                className="inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-medium bg-white hover:bg-red-50 text-red-700 rounded border border-stone-300 transition-colors"
                                title="Clear signature"
                              >
                                <X className="w-2.5 h-2.5" />
                                <span>Clear</span>
                              </button>
                            </div>
                          )}
                        </div>
                      ) : canEditOrders ? (
                        <button
                          type="button"
                          onClick={() => void handleSignOrder()}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 mb-1 font-sans text-xs font-bold tracking-wider bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-md shadow-xs transition-colors"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          <span>SIGN</span>
                        </button>
                      ) : (
                        <span className="text-[11px] italic text-stone-400 pb-1">
                          Pending Official Signature
                        </span>
                      )}
                    </div>

                    {/* Editable Name (RTC/ADMIN) or Read-Only Name (CIDG) */}
                    <div className="font-semibold mt-1.5">
                      {canEditOrders ? (
                        <input
                          type="text"
                          value={draft.signerName}
                          onChange={(e) => updateDraft('signerName', e.target.value)}
                          aria-label="Signer Name"
                          placeholder="Enter Judge / Prosecutor Name"
                          className="w-full text-center font-semibold font-serif text-xs text-stone-950 bg-transparent border-b border-dashed border-stone-300 hover:border-[#132B5B] focus:border-[#132B5B] focus:outline-none py-0.5 transition-colors"
                        />
                      ) : (
                        <p>{draft.signerName}</p>
                      )}
                    </div>

                    {/* Editable Position / Title */}
                    <div className="text-stone-600 mt-0.5">
                      {canEditOrders ? (
                        <input
                          type="text"
                          value={draft.signerTitle}
                          onChange={(e) => updateDraft('signerTitle', e.target.value)}
                          aria-label="Signer Position or Title"
                          placeholder={
                            draft.orderType === 'INFORMATION' ? 'Position' : 'Judge'
                          }
                          className="w-full text-center font-serif text-xs text-stone-600 bg-transparent border-b border-dashed border-transparent hover:border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5 transition-colors"
                        />
                      ) : (
                        <p>{draft.signerTitle}</p>
                      )}
                    </div>

                    {canEditOrders && (
                      <div className="mt-2 flex items-center justify-center gap-1.5 font-sans">
                        {!draft.signed && (
                          <button
                            type="button"
                            onClick={() => void handleSignOrder()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold tracking-wide bg-[#132B5B] hover:bg-[#0E2147] text-white rounded transition-colors"
                          >
                            <PenTool className="w-3 h-3" />
                            <span>SIGN</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void persistOrder()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#FAF6EE] hover:bg-stone-200/70 text-[#132B5B] border border-stone-300 rounded transition-colors disabled:opacity-50"
                        >
                          <FileCheck2 className="w-3 h-3" />
                          <span>{saving ? 'Saving...' : 'Save'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
