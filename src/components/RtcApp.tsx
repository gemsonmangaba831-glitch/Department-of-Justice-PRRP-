import React, { useEffect, useMemo, useState } from 'react';
import {
  Gavel,
  ArrowUpRight,
  RotateCcw,
  RotateCw,
  CheckCircle2,
  Lock,
  HelpCircle,
  BookOpen,
  Plus,
  Highlighter,
  Search,
  Download,
  PenTool,
  X,
  Save,
  Pencil,
  Check,
  Trash2,
} from 'lucide-react';
import type { CaseRecord, EvidenceItem, PublicUser } from '../types.ts';
import { apiFetch, formatCaseStage, formatTimestamp } from '../utils/api.ts';
import {
  analyzeHighlightedSentence,
  filterCasesByQuery,
  generateCaseReviewQuestions,
  type HighlightAnalysisResult,
} from '../utils/legalAnalyzer.ts';
import { downloadCaseRecordJpeg, downloadCaseRecordText } from '../utils/caseExport.ts';
import { DojSeal } from './DojSeal.tsx';
import { NewCaseForm } from './NewCaseForm.tsx';

interface RtcAppProps {
  user: PublicUser;
  token: string;
  cases: CaseRecord[];
  onRefreshCases: () => Promise<void>;
}

export const RtcApp: React.FC<RtcAppProps> = ({
  user,
  token,
  cases,
  onRefreshCases,
}) => {
  const canSeeReviewTab = ['RTC', 'DOJ', 'ADMIN'].includes(user.role);
  const canEditOrderFormat = ['RTC', 'DOJ', 'ADMIN'].includes(user.role);
  const canSubmitOrder = user.role === 'RTC' || user.role === 'ADMIN';
  const canViewApp = ['RTC', 'CIDG', 'DOJ', 'SUPREME_COURT', 'ADMIN'].includes(user.role);

  // CIDG can ONLY view the CASE STATUS tab inside RTC
  const [activeTab, setActiveTab] = useState<'case_status' | 'judicial_review' | 'file_case'>(
    user.role === 'CIDG' || user.role === 'SUPREME_COURT' ? 'case_status' : 'judicial_review'
  );

  const [statusSearch, setStatusSearch] = useState('');
  const activeRtcCases = useMemo(
    () => cases.filter((c) => c.stage === 'FILED_AT_RTC'),
    [cases]
  );

  const [selectedId, setSelectedId] = useState<string | null>(
    activeRtcCases[0]?.id ?? cases[0]?.id ?? null
  );
  const [rtcPaperTitle, setRtcPaperTitle] = useState('');
  const [rtcResolutionNotes, setRtcResolutionNotes] = useState('');
  const [addedCitations, setAddedCitations] = useState<string[]>([]);
  const [highlightAnalysis, setHighlightAnalysis] = useState<HighlightAnalysisResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [savingSignature, setSavingSignature] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const selectedCase =
    cases.find((c) => c.id === selectedId) || activeRtcCases[0] || cases[0] || null;

  const [judgeNameDraft, setJudgeNameDraft] = useState(
    selectedCase?.rtcJudgeName || user.displayName
  );
  const [judgeTitleDraft, setJudgeTitleDraft] = useState(
    selectedCase?.rtcJudgeTitle || 'Presiding Judge, RTC Branch 152'
  );
  const [isSigned, setIsSigned] = useState(Boolean(selectedCase?.rtcSigned));
  const [signatureRotation, setSignatureRotation] = useState<number>(0);

  // Full Order document format editing state (available to DOJ, RTC, ADMIN)
  const [isEditingFormat, setIsEditingFormat] = useState(false);
  const [countryLineDraft, setCountryLineDraft] = useState('Republic of Philippine Roleplay');
  const [regionLineDraft, setRegionLineDraft] = useState('National Capital Judicial Region');
  const [courtNameLineDraft, setCourtNameLineDraft] = useState('Regional Trial Court');
  const [circuitLineDraft, setCircuitLineDraft] = useState('PRRP Judicial Circuit');
  const [branchLineDraft, setBranchLineDraft] = useState('Branch 152');
  const [contactLineDraft, setContactLineDraft] = useState(
    'Official Court Desk · Email: rtc.branch152@prrp.gov'
  );
  const [complainantDraft, setComplainantDraft] = useState('');
  const [representedByDraft, setRepresentedByDraft] = useState('');
  const [respondentDraft, setRespondentDraft] = useState('');
  const [docketNumberDraft, setDocketNumberDraft] = useState('');
  const [forChargeDraft, setForChargeDraft] = useState('');
  const [caseTitleDraft, setCaseTitleDraft] = useState('');
  const [documentHeadingDraft, setDocumentHeadingDraft] = useState('Order');
  const [introParagraphDraft, setIntroParagraphDraft] = useState('');
  const [bodyOrderDraft, setBodyOrderDraft] = useState('');
  const [docViewFormat, setDocViewFormat] = useState<'evidence' | 'order'>(
    selectedCase?.evidenceItems && selectedCase.evidenceItems.length > 0 ? 'evidence' : 'order'
  );
  const [evidenceItemsDraft, setEvidenceItemsDraft] = useState<EvidenceItem[]>(
    selectedCase?.evidenceItems || []
  );

  useEffect(() => {
    if (!selectedCase) return;
    const fmt = selectedCase.rtcOrderFormat || {};
    const citedDefault =
      selectedCase.citedSections.length > 0
        ? selectedCase.citedSections.join(', ')
        : 'PRRP Criminal Code Review';
    const defaultIntro = `For resolution of this court is the investigative filing "${selectedCase.cidgPaperTitle}" concerning the incident reported on ${selectedCase.incidentDate} at ${selectedCase.incidentLocation}, charging accused ${selectedCase.respondent} under ${
      selectedCase.citedSections.length > 0
        ? selectedCase.citedSections.join(', ')
        : 'applicable provisions of the PRRP Criminal Code'
    }.`;

    setJudgeNameDraft(selectedCase.rtcJudgeName || user.displayName);
    setJudgeTitleDraft(selectedCase.rtcJudgeTitle || 'Presiding Judge, RTC Branch 152');
    setIsSigned(Boolean(selectedCase.rtcSigned));
    setSignatureRotation(selectedCase.rtcSignatureRotation ?? 0);

    setCountryLineDraft(fmt.countryLine || 'Republic of Philippine Roleplay');
    setRegionLineDraft(fmt.regionLine || 'National Capital Judicial Region');
    setCourtNameLineDraft(fmt.courtNameLine || 'Regional Trial Court');
    setCircuitLineDraft(fmt.circuitLine || 'PRRP Judicial Circuit');
    setBranchLineDraft(fmt.branchLine || 'Branch 152');
    setContactLineDraft(
      fmt.contactLine || 'Official Court Desk · Email: rtc.branch152@prrp.gov'
    );
    setComplainantDraft(selectedCase.complainant || 'People of the Republic of PRRP');
    setRepresentedByDraft(
      fmt.representedByLine ||
        `represented by ${selectedCase.cidgOfficerName} (${selectedCase.cidgOfficerId}),`
    );
    setRespondentDraft(selectedCase.respondent);
    setDocketNumberDraft(selectedCase.docketNumber);
    setForChargeDraft(fmt.forChargeText || citedDefault);
    setCaseTitleDraft(selectedCase.title);
    setDocumentHeadingDraft(fmt.documentHeading || 'Order');
    setIntroParagraphDraft(fmt.introParagraph || defaultIntro);
    setBodyOrderDraft(selectedCase.rtcResolutionNotes || '');
    setEvidenceItemsDraft(selectedCase.evidenceItems || []);
    setDocViewFormat(
      selectedCase.evidenceItems && selectedCase.evidenceItems.length > 0 ? 'evidence' : 'order'
    );
  }, [
    selectedCase?.id,
    selectedCase?.rtcJudgeName,
    selectedCase?.rtcJudgeTitle,
    selectedCase?.rtcSigned,
    selectedCase?.rtcSignatureRotation,
    selectedCase?.rtcOrderFormat,
    selectedCase?.rtcResolutionNotes,
    selectedCase?.complainant,
    selectedCase?.cidgOfficerName,
    selectedCase?.cidgOfficerId,
    selectedCase?.respondent,
    selectedCase?.docketNumber,
    selectedCase?.title,
    selectedCase?.evidenceItems,
    user.displayName,
  ]);

  const filteredStatusCases = useMemo(
    () => filterCasesByQuery(cases, statusSearch),
    [cases, statusSearch]
  );

  const autoQuestions = useMemo(
    () => (selectedCase ? generateCaseReviewQuestions(selectedCase) : []),
    [selectedCase]
  );

  const narrativeSentences = useMemo(() => {
    if (!selectedCase) return [];
    const combined = `${selectedCase.cidgReportBody} ${selectedCase.evidenceSummary}`;
    return combined
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 4);
  }, [selectedCase]);

  const combinedCitedForOrder = useMemo(() => {
    if (!selectedCase) return [];
    return Array.from(new Set([...selectedCase.citedSections, ...addedCitations]));
  }, [selectedCase, addedCitations]);

  const exportPreviewRecord = useMemo(() => {
    if (!selectedCase) return null;
    return {
      ...selectedCase,
      docketNumber: docketNumberDraft.trim() || selectedCase.docketNumber,
      title: caseTitleDraft.trim() || selectedCase.title,
      complainant: complainantDraft.trim() || selectedCase.complainant,
      respondent: respondentDraft.trim() || selectedCase.respondent,
      rtcJudgeName: judgeNameDraft.trim() || selectedCase.rtcJudgeName || user.displayName,
      rtcJudgeTitle: judgeTitleDraft.trim() || 'Presiding Judge, RTC Branch 152',
      rtcSigned: isSigned,
      rtcSignatureRotation: signatureRotation,
      rtcPaperTitle: rtcPaperTitle.trim() || selectedCase.rtcPaperTitle,
      rtcResolutionNotes:
        rtcResolutionNotes.trim() || bodyOrderDraft.trim() || selectedCase.rtcResolutionNotes,
      rtcOrderFormat: {
        countryLine: countryLineDraft.trim(),
        regionLine: regionLineDraft.trim(),
        courtNameLine: courtNameLineDraft.trim(),
        circuitLine: circuitLineDraft.trim(),
        branchLine: branchLineDraft.trim(),
        contactLine: contactLineDraft.trim(),
        representedByLine: representedByDraft.trim(),
        documentHeading: documentHeadingDraft.trim(),
        introParagraph: introParagraphDraft.trim(),
        forChargeText:
          addedCitations.length > 0
            ? Array.from(
                new Set([
                  ...forChargeDraft
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                  ...addedCitations,
                ])
              ).join(', ')
            : forChargeDraft.trim(),
      },
      evidenceItems: evidenceItemsDraft,
    };
  }, [
    selectedCase,
    docketNumberDraft,
    caseTitleDraft,
    complainantDraft,
    representedByDraft,
    respondentDraft,
    judgeNameDraft,
    judgeTitleDraft,
    isSigned,
    signatureRotation,
    rtcPaperTitle,
    rtcResolutionNotes,
    bodyOrderDraft,
    countryLineDraft,
    regionLineDraft,
    courtNameLineDraft,
    circuitLineDraft,
    branchLineDraft,
    contactLineDraft,
    documentHeadingDraft,
    introParagraphDraft,
    forChargeDraft,
    addedCitations,
    evidenceItemsDraft,
    user.displayName,
  ]);

  if (!canViewApp) {
    return (
      <div className="h-full flex items-center justify-center bg-stone-50 p-8">
        <div className="max-w-md w-full p-8 rounded-lg border border-stone-200 bg-white text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-stone-100 text-stone-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="font-serif text-xl font-semibold text-stone-900">
            Regional Trial Court Judicial Terminal
          </h3>
          <p className="text-xs text-stone-600 leading-relaxed">
            This judicial workspace is reserved for authorized justice personnel.
          </p>
        </div>
      </div>
    );
  }

  const handleSelectCase = (id: string) => {
    setSelectedId(id);
    setHighlightAnalysis(null);
    setAddedCitations([]);
    setFeedback(null);
  };

  // Detect highlighted text inside the CIDG narrative / evidence reading pane
  const handleTextHighlight = () => {
    if (!selectedCase) return;
    const sel = window.getSelection()?.toString().trim() || '';
    if (sel.length >= 6) {
      const analysis = analyzeHighlightedSentence(sel, selectedCase);
      setHighlightAnalysis(analysis);
    }
  };

  const handleAnalyzeSentenceClick = (sentence: string) => {
    if (!selectedCase || !sentence.trim()) return;
    setHighlightAnalysis(analyzeHighlightedSentence(sentence, selectedCase));
  };

  const appendNoteText = (addition: string) => {
    setRtcResolutionNotes((prev) => (prev.trim() ? `${prev.trim()}\n\n${addition}` : addition));
    setBodyOrderDraft((prev) => (prev.trim() ? `${prev.trim()}\n\n${addition}` : addition));
  };

  const addCitation = (secLabel: string) => {
    setAddedCitations((prev) => (prev.includes(secLabel) ? prev : [...prev, secLabel]));
  };

  const handleCycleSignatureRotation = () => {
    const order = [0, 90, 180, -90];
    const currentIndex = order.indexOf(signatureRotation);
    const nextAngle = order[(currentIndex + 1) % order.length];
    setSignatureRotation(nextAngle);
  };

  const handleAutoSign = () => {
    setIsSigned(true);
    setSignatureRotation(0);
  };

  const handleSaveSignatureDetails = async (overrides?: {
    rtcSigned?: boolean;
    rtcSignatureRotation?: number;
  }) => {
    if (!selectedCase) return;
    setFeedback(null);
    setSavingSignature(true);
    const nextSigned = overrides?.rtcSigned ?? isSigned;
    const nextRotation = overrides?.rtcSignatureRotation ?? signatureRotation;
    try {
      await apiFetch(`/api/cases/${selectedCase.id}/rtc-signature`, {
        method: 'PATCH',
        token,
        body: {
          rtcJudgeName: judgeNameDraft.trim() || user.displayName,
          rtcJudgeTitle: judgeTitleDraft.trim() || 'Presiding Judge, RTC Branch 152',
          rtcSigned: nextSigned,
          rtcSignatureRotation: nextRotation,
          rtcResolutionNotes: (rtcResolutionNotes.trim() || bodyOrderDraft.trim()),
          docketNumber: docketNumberDraft.trim() || selectedCase.docketNumber,
          title: caseTitleDraft.trim() || selectedCase.title,
          complainant: complainantDraft.trim() || selectedCase.complainant,
          respondent: respondentDraft.trim() || selectedCase.respondent,
          rtcOrderFormat: {
            countryLine: countryLineDraft.trim(),
            regionLine: regionLineDraft.trim(),
            courtNameLine: courtNameLineDraft.trim(),
            circuitLine: circuitLineDraft.trim(),
            branchLine: branchLineDraft.trim(),
            contactLine: contactLineDraft.trim(),
            representedByLine: representedByDraft.trim(),
            documentHeading: documentHeadingDraft.trim(),
            introParagraph: introParagraphDraft.trim(),
            forChargeText: forChargeDraft.trim(),
          },
          evidenceItems: evidenceItemsDraft,
        },
      });
      await onRefreshCases();
      setIsEditingFormat(false);
      setFeedback({
        type: 'ok',
        text: `Saved official court format, name, and signature on ${docketNumberDraft.trim() || selectedCase.docketNumber}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save court document format.',
      });
    } finally {
      setSavingSignature(false);
    }
  };

  const handleRtcAction = async (
    action: 'ELEVATE_TO_SUPREME_COURT' | 'REMAND_TO_CIDG' | 'RESOLVE_AT_RTC'
  ) => {
    if (!selectedCase) return;
    setFeedback(null);
    setBusy(true);
    const effectiveTitle =
      rtcPaperTitle.trim() || `RTC Order — ${selectedCase.docketNumber} (Branch 152)`;
    try {
      await apiFetch(`/api/cases/${selectedCase.id}/rtc-action`, {
        method: 'POST',
        token,
        body: {
          action,
          rtcPaperTitle: effectiveTitle,
          rtcResolutionNotes:
            addedCitations.length > 0
              ? `${rtcResolutionNotes.trim()}\n\n[Additional Cited Provisions: ${addedCitations.join(', ')}]`
              : rtcResolutionNotes.trim(),
          rtcJudgeName: judgeNameDraft.trim() || user.displayName,
          rtcJudgeTitle: judgeTitleDraft.trim() || 'Presiding Judge, RTC Branch 152',
          rtcSigned: isSigned,
          rtcSignatureRotation: signatureRotation,
        },
      });
      setRtcPaperTitle('');
      setRtcResolutionNotes('');
      setAddedCitations([]);
      setHighlightAnalysis(null);
      setFeedback({
        type: 'ok',
        text:
          action === 'ELEVATE_TO_SUPREME_COURT'
            ? `Case ${selectedCase.docketNumber} and RTC Order formally sent to the Supreme Court.`
            : action === 'REMAND_TO_CIDG'
            ? `Case ${selectedCase.docketNumber} remanded to CIDG for supplemental findings.`
            : `Final trial judgment entered for ${selectedCase.docketNumber}.`,
      });
      await onRefreshCases();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to process RTC action.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full bg-[#FAF8F3] text-stone-900 flex flex-col">
      {/* RTC Header */}
      <div className="bg-[#23201B] text-white px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-stone-800">
        <div>
          <p className="text-[11px] uppercase tracking-widest text-amber-300 font-medium">
            National Capital Judicial Region · Branch 152 · PRRP
          </p>
          <h2 className="font-serif text-lg sm:text-xl font-semibold">
            Regional Trial Court (RTC)
          </h2>
        </div>

        <div className="flex items-center gap-1 p-1 bg-stone-900/80 rounded-lg max-w-full overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('case_status')}
            className={`px-3 sm:px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'case_status'
                ? 'bg-white text-stone-900'
                : 'text-stone-300 hover:text-white'
            }`}
          >
            CASE STATUS ({cases.length})
          </button>

          {canSeeReviewTab && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('judicial_review')}
                className={`px-3 sm:px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'judicial_review'
                    ? 'bg-white text-stone-900'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                JUDICIAL REVIEW & ORDER ({activeRtcCases.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('file_case')}
                className={`px-3 sm:px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === 'file_case'
                    ? 'bg-white text-stone-900'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                + FILE NEW CASE
              </button>
            </>
          )}
        </div>
      </div>

      <div className="p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-5">
        {feedback && (
          <div
            className={`p-3.5 rounded-lg border text-xs ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* TAB 1: CASE STATUS (Accessible to CIDG, RTC, DOJ, SC, ADMIN) */}
        {activeTab === 'case_status' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-serif text-2xl font-semibold text-stone-900">
                  Regional Trial Court — Case Status Registry
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  {user.role === 'CIDG'
                    ? 'CIDG Personnel View: Track docket progress, remands, and Supreme Court elevation status.'
                    : 'Live status across CIDG filings, RTC trial reviews, and Supreme Court elevations.'}
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={statusSearch}
                  onChange={(e) => setStatusSearch(e.target.value)}
                  placeholder="Search docket, respondent, status..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-stone-300 rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 border border-stone-200 rounded-lg bg-white overflow-hidden">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-stone-200 bg-[#F4EFE4] text-stone-700">
                      <th className="py-2.5 px-4 font-semibold">Case No.</th>
                      <th className="py-2.5 px-4 font-semibold">Case Title & Respondent</th>
                      <th className="py-2.5 px-4 font-semibold">Current Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredStatusCases.map((c) => (
                      <tr
                        key={c.id}
                        onClick={() => handleSelectCase(c.id)}
                        className={`cursor-pointer transition-colors ${
                          selectedCase?.id === c.id ? 'bg-[#F5EFE2]' : 'hover:bg-stone-50'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono font-semibold text-[#132B5B] tabular-nums whitespace-nowrap">
                          {c.docketNumber}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-stone-900">{c.title}</p>
                          <p className="text-[11px] text-stone-500">
                            Respondent: {c.respondent} · Filed by {c.cidgOfficerName}
                          </p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap font-medium text-stone-800">
                          {formatCaseStage(c.stage)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="lg:col-span-5 border border-stone-200 rounded-lg bg-white p-5 space-y-4">
                {!selectedCase ? (
                  <p className="text-xs text-stone-500">Select a case row to inspect status history.</p>
                ) : (
                  <>
                    <div className="border-b border-stone-200 pb-3">
                      <p className="font-mono text-xs font-semibold text-[#132B5B]">
                        {selectedCase.docketNumber}
                      </p>
                      <h4 className="font-serif text-lg font-semibold text-stone-900 mt-0.5">
                        {selectedCase.title}
                      </h4>
                      <p className="text-xs text-stone-600 mt-1">
                        Status: <strong>{formatCaseStage(selectedCase.stage)}</strong>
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

                    {selectedCase.rtcPaperTitle && (
                      <div className="p-3 rounded border border-stone-200 bg-[#FAF6EE] text-xs space-y-1">
                        <p className="font-semibold text-stone-900">
                          RTC Order: {selectedCase.rtcPaperTitle}
                        </p>
                        <p className="text-stone-700">{selectedCase.rtcResolutionNotes}</p>
                      </div>
                    )}

                    <div className="space-y-2.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-stone-500">
                        Status Timeline
                      </p>
                      {selectedCase.timeline.map((t) => (
                        <div key={t.id} className="text-xs border-b border-stone-100 pb-2">
                          <div className="flex justify-between text-stone-500">
                            <span className="font-semibold text-stone-800">{t.agency}</span>
                            <span className="tabular-nums">{formatTimestamp(t.timestamp)}</span>
                          </div>
                          <p className="font-medium text-[#132B5B]">{t.action}</p>
                          <p className="text-stone-600 mt-0.5">{t.notes}</p>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: JUDICIAL REVIEW & AUTO-FORMATTED RTC ORDER (RTC / DOJ / ADMIN only) */}
        {activeTab === 'judicial_review' && canSeeReviewTab && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Docket List + Highlight Analyzer + Automatic Questions */}
            <div className="lg:col-span-5 space-y-5">
              {/* Case Selector */}
              <div className="border border-stone-200 rounded-lg bg-white overflow-hidden">
                <div className="px-4 py-3 border-b border-stone-200 bg-[#F4EFE4] text-xs font-semibold text-stone-800">
                  Select Case to Review ({cases.length})
                </div>
                <div className="divide-y divide-stone-100 max-h-56 overflow-y-auto">
                  {cases.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => handleSelectCase(c.id)}
                      className={`w-full text-left px-4 py-3 transition-colors ${
                        selectedCase?.id === c.id ? 'bg-[#F5EFE2]' : 'hover:bg-stone-50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-stone-500 mb-0.5">
                        <span className="font-mono font-semibold text-[#132B5B]">
                          {c.docketNumber}
                        </span>
                        <span>{formatCaseStage(c.stage)}</span>
                      </div>
                      <p className="text-xs font-semibold text-stone-900 truncate">{c.title}</p>
                    </button>
                  ))}
                </div>
              </div>

              {selectedCase && (
                <>
                  {/* Highlight-Sentence Investigative Narrative Box */}
                  <div className="border border-stone-200 rounded-lg bg-white p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="font-serif text-base font-semibold text-stone-900 flex items-center gap-2">
                        <Highlighter className="w-4 h-4 text-amber-700" />
                        <span>Case Facts (Highlight Any Sentence)</span>
                      </h4>
                      <span className="text-[11px] text-stone-500">Select or click sentence</span>
                    </div>

                    <div
                      onMouseUp={handleTextHighlight}
                      onKeyUp={handleTextHighlight}
                      className="p-3.5 rounded-lg border border-stone-200 bg-[#FDFBF7] text-xs text-stone-800 leading-relaxed select-text cursor-text space-y-2"
                    >
                      <p className="font-semibold text-stone-900">
                        {selectedCase.cidgPaperTitle}
                      </p>
                      <p>{selectedCase.cidgReportBody}</p>
                      <p className="text-stone-600 pt-1 border-t border-stone-200">
                        <strong>Evidence Log:</strong> {selectedCase.evidenceSummary}
                      </p>
                    </div>

                    {narrativeSentences.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-medium text-stone-500">
                          Or click a sentence directly to analyze:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {narrativeSentences.map((sent, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleAnalyzeSentenceClick(sent)}
                              className="text-left text-[11px] px-2.5 py-1 rounded border border-stone-200 bg-[#FAF6EE] hover:border-[#132B5B] text-stone-700 max-w-full truncate"
                              title={sent}
                            >
                              Sentence {idx + 1}: {sent.slice(0, 44)}
                              {sent.length > 44 ? '...' : ''}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Highlighted Sentence Output: Auto Questions + Possible Criminal Code */}
                  {highlightAnalysis && (
                    <div className="border border-amber-300 rounded-lg bg-[#FFFDF7] p-5 space-y-4 shadow-xs">
                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-800">
                          Highlighted Sentence Analysis
                        </p>
                        <p className="text-xs italic text-stone-800 mt-1 p-2.5 rounded bg-amber-100/60 border border-amber-200">
                          “{highlightAnalysis.sentence}”
                        </p>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
                          <HelpCircle className="w-3.5 h-3.5 text-[#132B5B]" />
                          <span>Suggested Judicial Questions</span>
                        </p>
                        <ul className="space-y-2">
                          {highlightAnalysis.questions.map((q, i) => (
                            <li
                              key={i}
                              className="text-xs text-stone-700 p-2.5 rounded border border-stone-200 bg-white flex items-start justify-between gap-2"
                            >
                              <span>{q}</span>
                              {canEditOrderFormat && (
                                <button
                                  type="button"
                                  onClick={() => appendNoteText(`Bench Question: ${q}`)}
                                  className="shrink-0 text-[11px] font-semibold text-[#132B5B] hover:underline flex items-center gap-0.5"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Add</span>
                                </button>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-stone-900 flex items-center gap-1.5">
                          <BookOpen className="w-3.5 h-3.5 text-[#132B5B]" />
                          <span>Possible PRRP Criminal Code Violations</span>
                        </p>
                        <div className="space-y-2">
                          {highlightAnalysis.possibleCodes.map((code) => (
                            <div
                              key={code.sectionNumber}
                              className="p-2.5 rounded border border-stone-200 bg-white text-xs space-y-1"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[#132B5B]">
                                  Section {code.sectionNumber}. {code.title}
                                </span>
                                {canEditOrderFormat && (
                                  <button
                                    type="button"
                                    onClick={() => addCitation(`Section ${code.sectionNumber}`)}
                                    className="text-[11px] font-semibold text-amber-800 hover:underline whitespace-nowrap shrink-0"
                                  >
                                    + Cite in Order
                                  </button>
                                )}
                              </div>
                              <p className="text-stone-600">{code.reason}</p>
                              {code.classification && (
                                <p className="text-[11px] text-stone-500">
                                  {code.classification} Offense · {code.penalty}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Automatic Case Review Questions */}
                  <div className="border border-stone-200 rounded-lg bg-white p-5 space-y-3">
                    <h4 className="font-serif text-base font-semibold text-stone-900 flex items-center gap-2">
                      <HelpCircle className="w-4 h-4 text-[#132B5B]" />
                      <span>Automatic Judicial Review Questions</span>
                    </h4>
                    <div className="space-y-2">
                      {autoQuestions.map((q, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 rounded border border-stone-200 bg-[#FAF6EE] text-xs text-stone-800 flex items-start justify-between gap-2"
                        >
                          <span>
                            <strong className="font-mono text-[#132B5B] mr-1">
                              Q{idx + 1}.
                            </strong>
                            {q}
                          </span>
                          {canEditOrderFormat && (
                            <button
                              type="button"
                              onClick={() => appendNoteText(`Court Inquiry Q${idx + 1}: ${q}`)}
                              className="shrink-0 text-[11px] font-semibold text-[#132B5B] hover:underline"
                            >
                              + Insert
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Right Column: Auto-Formed Official Regional Trial Court ORDER Document */}
            <div className="lg:col-span-7 space-y-5">
              {!selectedCase ? (
                <div className="p-10 rounded-lg border border-stone-200 bg-white text-center text-sm text-stone-500">
                  Select a case from the left docket to review and generate the RTC Order.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-1 bg-stone-200/70 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setDocViewFormat('evidence')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          docViewFormat === 'evidence'
                            ? 'bg-white text-[#132B5B] font-semibold shadow-2xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        Formal Offer of Evidence ({evidenceItemsDraft.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setDocViewFormat('order')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          docViewFormat === 'order'
                            ? 'bg-white text-[#132B5B] font-semibold shadow-2xs'
                            : 'text-stone-600 hover:text-stone-900'
                        }`}
                      >
                        RTC Order
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          downloadCaseRecordJpeg(exportPreviewRecord || selectedCase, {
                            format: docViewFormat,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Case Record (JPEG)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadCaseRecordText(exportPreviewRecord || selectedCase)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 rounded-md transition-colors whitespace-nowrap shrink-0"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download (.txt)</span>
                      </button>
                    </div>
                  </div>
                  {/* Auto-Formed Official Court Document (Modeled after image_abe29a1e.png) */}
                  <div className="rounded-lg border border-stone-300 bg-white shadow-sm p-4 sm:p-10 font-serif text-stone-950 space-y-6">
                    {canEditOrderFormat && (
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-stone-200 font-sans">
                        <span className="text-[11px] font-medium text-stone-500">
                          DOJ &amp; RTC Editable Court Format
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setIsEditingFormat((prev) => !prev)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md border transition-colors ${
                              isEditingFormat
                                ? 'bg-[#132B5B] text-white border-[#132B5B]'
                                : 'bg-[#FAF6EE] hover:bg-stone-200/70 text-[#132B5B] border-stone-300'
                            }`}
                          >
                            {isEditingFormat ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>Preview Format</span>
                              </>
                            ) : (
                              <>
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit Format</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={savingSignature}
                            onClick={() => handleSaveSignatureDetails()}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-md transition-colors disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{savingSignature ? 'Saving...' : 'Save Changes'}</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Court Seal & Centered Header */}
                    <div className="text-center space-y-1">
                      <div className="flex justify-center mb-2">
                        <DojSeal size={54} />
                      </div>
                      {isEditingFormat && canEditOrderFormat ? (
                        <div className="max-w-md mx-auto space-y-1.5 font-serif">
                          <input
                            type="text"
                            value={countryLineDraft}
                            onChange={(e) => setCountryLineDraft(e.target.value)}
                            className="w-full text-center text-xs tracking-wider uppercase border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                          />
                          <input
                            type="text"
                            value={regionLineDraft}
                            onChange={(e) => setRegionLineDraft(e.target.value)}
                            className="w-full text-center text-xs tracking-wider uppercase border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                          />
                          <input
                            type="text"
                            value={courtNameLineDraft}
                            onChange={(e) => setCourtNameLineDraft(e.target.value)}
                            className="w-full text-center text-sm font-bold tracking-wider uppercase border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                          />
                          <input
                            type="text"
                            value={circuitLineDraft}
                            onChange={(e) => setCircuitLineDraft(e.target.value)}
                            className="w-full text-center text-xs uppercase border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                          />
                          <input
                            type="text"
                            value={branchLineDraft}
                            onChange={(e) => setBranchLineDraft(e.target.value)}
                            className="w-full text-center text-xs font-bold uppercase border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                          />
                          <input
                            type="text"
                            value={contactLineDraft}
                            onChange={(e) => setContactLineDraft(e.target.value)}
                            className="w-full text-center text-[11px] font-sans text-stone-600 border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                          />
                        </div>
                      ) : (
                        <>
                          <p className="text-xs tracking-wider uppercase">{countryLineDraft}</p>
                          <p className="text-xs tracking-wider uppercase">{regionLineDraft}</p>
                          <p className="text-sm font-bold tracking-wider uppercase">
                            {courtNameLineDraft}
                          </p>
                          <p className="text-xs uppercase">{circuitLineDraft}</p>
                          <p className="text-xs font-bold uppercase">{branchLineDraft}</p>
                          <p className="text-[11px] font-sans text-stone-600 pt-0.5">
                            {contactLineDraft}
                          </p>
                        </>
                      )}
                    </div>

                    {/* Two-Column Legal Caption */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-3 text-xs leading-relaxed">
                      <div className="sm:col-span-7 space-y-2">
                        {isEditingFormat && canEditOrderFormat ? (
                          <input
                            type="text"
                            value={complainantDraft}
                            onChange={(e) => setComplainantDraft(e.target.value)}
                            aria-label="Complainant or Versus Party"
                            className="w-full uppercase font-semibold border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                          />
                        ) : (
                          <p className="uppercase font-semibold">{complainantDraft},</p>
                        )}
                        <p>
                          {canEditOrderFormat ? (
                            <input
                              type="text"
                              value={representedByDraft}
                              onChange={(e) => setRepresentedByDraft(e.target.value)}
                              aria-label="Represented by official line"
                              placeholder={`represented by ${selectedCase.cidgOfficerName} (${selectedCase.cidgOfficerId}),`}
                              className="w-full font-serif text-xs text-stone-950 bg-transparent border-b border-dashed border-stone-300 hover:border-[#132B5B] focus:border-[#132B5B] focus:outline-none py-0.5 transition-colors"
                            />
                          ) : (
                            representedByDraft
                          )}
                        </p>
                        <p className="text-right pr-6 italic">Petitioners / Complainants,</p>
                        <p className="text-center py-1 font-medium">-versus-</p>
                        {isEditingFormat && canEditOrderFormat ? (
                          <input
                            type="text"
                            value={respondentDraft}
                            onChange={(e) => setRespondentDraft(e.target.value)}
                            aria-label="Accused or Respondent"
                            className="w-full uppercase font-semibold border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                          />
                        ) : (
                          <p className="uppercase font-semibold">{respondentDraft},</p>
                        )}
                        <p className="text-right pr-6 italic">Accused / Respondent.</p>
                        <p className="font-mono text-[11px] tracking-tight pt-1">
                          x-------------------------------------------x
                        </p>
                      </div>

                      <div className="sm:col-span-5 sm:pl-4 flex flex-col justify-center space-y-1.5 text-xs">
                        {isEditingFormat && canEditOrderFormat ? (
                          <div className="space-y-2">
                            <div>
                              <span className="font-semibold block text-[11px] font-sans text-stone-500">
                                Criminal Case No.
                              </span>
                              <input
                                type="text"
                                value={docketNumberDraft}
                                onChange={(e) => setDocketNumberDraft(e.target.value)}
                                className="w-full font-mono font-semibold border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                              />
                            </div>
                            <div>
                              <span className="font-semibold block text-[11px] font-sans text-stone-500">
                                For:
                              </span>
                              <input
                                type="text"
                                value={forChargeDraft}
                                onChange={(e) => setForChargeDraft(e.target.value)}
                                className="w-full border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                              />
                            </div>
                            <div>
                              <span className="font-semibold block text-[11px] font-sans text-stone-500">
                                Case Title:
                              </span>
                              <input
                                type="text"
                                value={caseTitleDraft}
                                onChange={(e) => setCaseTitleDraft(e.target.value)}
                                className="w-full italic border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                              />
                            </div>
                          </div>
                        ) : (
                          <>
                            <p className="font-semibold">
                              Criminal Case No.{' '}
                              <span className="font-mono tabular-nums">{docketNumberDraft}</span>
                            </p>
                            <p>
                              <span className="font-semibold">For:</span>{' '}
                              {addedCitations.length > 0
                                ? Array.from(
                                    new Set([
                                      ...forChargeDraft
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                      ...addedCitations,
                                    ])
                                  ).join(', ')
                                : forChargeDraft}
                            </p>
                            <p className="text-stone-700 italic">{caseTitleDraft}</p>
                          </>
                        )}
                      </div>
                    </div>

                    {docViewFormat === 'evidence' ? (
                      <>
                        {/* Centered FORMAL OFFER OF EVIDENCE Heading */}
                        <div className="text-center pt-2">
                          <h3 className="text-sm font-bold tracking-[0.14em] uppercase underline underline-offset-4">
                            Formal Offer of Evidence
                          </h3>
                        </div>

                        <p className="text-xs sm:text-sm leading-relaxed indent-8">
                          <span className="font-bold">COMES NOW,</span>{' '}
                          <span className="font-semibold">{selectedCase.cidgOfficerName}</span> (
                          {selectedCase.cidgOfficerId}), filing official / counsel, respectfully
                          offers in evidence the following documentary and physical exhibits for the
                          stated purposes:
                        </p>

                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse border border-stone-900 text-xs">
                            <thead>
                              <tr className="border-b border-stone-900 bg-stone-50/80">
                                <th className="border-r border-stone-900 py-2.5 px-3 text-center font-bold uppercase w-24">
                                  Exhibit
                                </th>
                                <th className="border-r border-stone-900 py-2.5 px-3 text-center font-bold uppercase w-[38%]">
                                  Description / Document
                                </th>
                                <th className="py-2.5 px-3 text-center font-bold uppercase">
                                  Purpose
                                </th>
                                {isEditingFormat && canEditOrderFormat && (
                                  <th className="border-l border-stone-900 py-2 px-2 w-10" />
                                )}
                              </tr>
                            </thead>
                            <tbody>
                              {(evidenceItemsDraft.length > 0
                                ? evidenceItemsDraft
                                : [
                                    {
                                      id: 'ev-fallback',
                                      exhibit: '1',
                                      description: selectedCase.cidgPaperTitle,
                                      purpose:
                                        selectedCase.evidenceSummary ||
                                        'To prove the factual allegations set forth in the investigative filing.',
                                    },
                                  ]
                              ).map((ev, idx) => (
                                <tr key={ev.id} className="border-b border-stone-900 align-top">
                                  <td className="border-r border-stone-900 py-3 px-2.5 text-center font-semibold">
                                    {isEditingFormat && canEditOrderFormat ? (
                                      <input
                                        type="text"
                                        value={ev.exhibit}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setEvidenceItemsDraft((prev) => {
                                            const base =
                                              prev.length > 0
                                                ? prev
                                                : [
                                                    {
                                                      id: ev.id,
                                                      exhibit: '1',
                                                      description: selectedCase.cidgPaperTitle,
                                                      purpose: selectedCase.evidenceSummary || '',
                                                    },
                                                  ];
                                            return base.map((row, rIdx) =>
                                              rIdx === idx ? { ...row, exhibit: val } : row
                                            );
                                          });
                                        }}
                                        className="w-full text-center font-semibold border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5"
                                      />
                                    ) : (
                                      ev.exhibit
                                    )}
                                  </td>
                                  <td className="border-r border-stone-900 py-3 px-3 whitespace-pre-line">
                                    {isEditingFormat && canEditOrderFormat ? (
                                      <textarea
                                        rows={3}
                                        value={ev.description}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setEvidenceItemsDraft((prev) => {
                                            const base =
                                              prev.length > 0
                                                ? prev
                                                : [
                                                    {
                                                      id: ev.id,
                                                      exhibit: ev.exhibit,
                                                      description: val,
                                                      purpose: selectedCase.evidenceSummary || '',
                                                    },
                                                  ];
                                            return base.map((row, rIdx) =>
                                              rIdx === idx ? { ...row, description: val } : row
                                            );
                                          });
                                        }}
                                        className="w-full p-1.5 text-xs border border-dashed border-stone-300 rounded focus:border-[#132B5B] focus:outline-none"
                                      />
                                    ) : (
                                      ev.description
                                    )}
                                  </td>
                                  <td className="py-3 px-3 whitespace-pre-line">
                                    {isEditingFormat && canEditOrderFormat ? (
                                      <textarea
                                        rows={3}
                                        value={ev.purpose}
                                        onChange={(e) => {
                                          const val = e.target.value;
                                          setEvidenceItemsDraft((prev) => {
                                            const base =
                                              prev.length > 0
                                                ? prev
                                                : [
                                                    {
                                                      id: ev.id,
                                                      exhibit: ev.exhibit,
                                                      description: selectedCase.cidgPaperTitle,
                                                      purpose: val,
                                                    },
                                                  ];
                                            return base.map((row, rIdx) =>
                                              rIdx === idx ? { ...row, purpose: val } : row
                                            );
                                          });
                                        }}
                                        className="w-full p-1.5 text-xs border border-dashed border-stone-300 rounded focus:border-[#132B5B] focus:outline-none"
                                      />
                                    ) : (
                                      ev.purpose
                                    )}
                                  </td>
                                  {isEditingFormat && canEditOrderFormat && (
                                    <td className="border-l border-stone-900 py-2 px-1.5 text-center">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEvidenceItemsDraft((prev) =>
                                            prev.filter((_, rIdx) => rIdx !== idx)
                                          )
                                        }
                                        className="p-1 text-stone-400 hover:text-red-700"
                                        title="Remove exhibit row"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {isEditingFormat && canEditOrderFormat && (
                            <div className="mt-2 font-sans flex justify-end">
                              <button
                                type="button"
                                onClick={() =>
                                  setEvidenceItemsDraft((prev) => [
                                    ...prev,
                                    {
                                      id: `ev-${Date.now()}`,
                                      exhibit: String(prev.length + 1),
                                      description: '',
                                      purpose: '',
                                    },
                                  ])
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#FAF6EE] hover:bg-stone-200/70 text-[#132B5B] border border-stone-300 rounded"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Exhibit Row</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Centered ORDER Heading */}
                        <div className="text-center pt-2">
                          {isEditingFormat && canEditOrderFormat ? (
                            <input
                              type="text"
                              value={documentHeadingDraft}
                              onChange={(e) => setDocumentHeadingDraft(e.target.value)}
                              aria-label="Document Heading"
                              className="text-center text-sm font-bold tracking-[0.2em] uppercase underline underline-offset-4 border-b border-dashed border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5 w-64"
                            />
                          ) : (
                            <h3 className="text-sm font-bold tracking-[0.2em] uppercase underline underline-offset-4">
                              {documentHeadingDraft || 'Order'}
                            </h3>
                          )}
                        </div>

                        {/* Auto-Populated Judicial Body */}
                        <div className="space-y-3 text-sm leading-relaxed text-justify">
                          {isEditingFormat && canEditOrderFormat ? (
                            <div className="space-y-3">
                              <textarea
                                rows={4}
                                value={introParagraphDraft}
                                onChange={(e) => setIntroParagraphDraft(e.target.value)}
                                aria-label="Opening Order Paragraph"
                                className="w-full p-2.5 text-sm leading-relaxed border border-dashed border-stone-300 rounded bg-[#FDFBF7] focus:border-[#132B5B] focus:outline-none"
                              />
                              <textarea
                                rows={5}
                                value={rtcResolutionNotes || bodyOrderDraft}
                                onChange={(e) => {
                                  setRtcResolutionNotes(e.target.value);
                                  setBodyOrderDraft(e.target.value);
                                }}
                                placeholder="Write judicial findings, resolution, or directives..."
                                aria-label="Order Body Paragraph"
                                className="w-full p-2.5 text-sm leading-relaxed border border-dashed border-stone-300 rounded bg-[#FDFBF7] focus:border-[#132B5B] focus:outline-none"
                              />
                            </div>
                          ) : (
                            <>
                              <p className="indent-8">{introParagraphDraft}</p>
                              {rtcResolutionNotes.trim() ? (
                                <p className="indent-8 whitespace-pre-line">{rtcResolutionNotes}</p>
                              ) : bodyOrderDraft.trim() ? (
                                <p className="indent-8 whitespace-pre-line">{bodyOrderDraft}</p>
                              ) : (
                                <p className="indent-8 text-stone-500 italic">
                                  [Click Edit Format above or enter judicial findings in the RTC Order
                                  form below to complete this Order.]
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      </>
                    )}

                    <div className="pt-4 flex justify-end text-xs">
                      <div className="text-center w-64">
                        <p className="font-semibold">
                          {docViewFormat === 'evidence' ? 'RESPECTFULLY SUBMITTED.' : 'SO ORDERED.'}
                        </p>
                        <div className="border-b border-stone-400 min-h-14 pt-2 pb-1 flex flex-col items-center justify-end relative">
                          {isSigned ? (
                            <div className="relative flex flex-col items-center justify-center w-full">
                              <div
                                className={
                                  Math.abs(signatureRotation % 180) === 90
                                    ? 'h-14 w-48 flex items-center justify-center overflow-visible'
                                    : 'h-14 w-48 flex items-center justify-center overflow-visible'
                                }
                              >
                                <img
                                  src="/assets/aistudio/image_f8a26b18.png"
                                  alt="Official Presiding Signature"
                                  className={
                                    Math.abs(signatureRotation % 180) === 90
                                      ? 'w-14 h-40 object-contain mix-blend-multiply select-none pointer-events-none'
                                      : 'h-14 w-auto max-w-[190px] object-contain mix-blend-multiply select-none pointer-events-none'
                                  }
                                  style={{ transform: `rotate(${signatureRotation}deg)` }}
                                />
                              </div>
                              {canEditOrderFormat && (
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
                                    onClick={() => setIsSigned(false)}
                                    className="inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-medium bg-white hover:bg-red-50 text-red-700 rounded border border-stone-300 transition-colors"
                                    title="Clear signature"
                                  >
                                    <X className="w-2.5 h-2.5" />
                                    <span>Clear</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : canEditOrderFormat ? (
                            <button
                              type="button"
                              onClick={handleAutoSign}
                              className="inline-flex items-center gap-1.5 px-4 py-1.5 mb-1 font-sans text-xs font-bold tracking-wider bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-md shadow-xs transition-colors"
                            >
                              <PenTool className="w-3.5 h-3.5" />
                              <span>SIGN</span>
                            </button>
                          ) : null}
                        </div>
                        <p className="font-semibold mt-1.5">
                          {canEditOrderFormat ? (
                            <input
                              type="text"
                              value={judgeNameDraft}
                              onChange={(e) => setJudgeNameDraft(e.target.value)}
                              aria-label="Presiding Official Name"
                              placeholder="Enter your name"
                              className="w-full text-center font-semibold font-serif text-xs text-stone-950 bg-transparent border-b border-dashed border-stone-300 hover:border-[#132B5B] focus:border-[#132B5B] focus:outline-none py-0.5 transition-colors"
                            />
                          ) : (
                            selectedCase.rtcJudgeName || user.displayName
                          )}
                        </p>
                        <p className="text-stone-600 mt-0.5">
                          {canEditOrderFormat ? (
                            <input
                              type="text"
                              value={judgeTitleDraft}
                              onChange={(e) => setJudgeTitleDraft(e.target.value)}
                              aria-label="Presiding Official Title"
                              placeholder="Presiding Judge, RTC Branch 152"
                              className="w-full text-center font-serif text-xs text-stone-600 bg-transparent border-b border-dashed border-transparent hover:border-stone-300 focus:border-[#132B5B] focus:outline-none py-0.5 transition-colors"
                            />
                          ) : (
                            selectedCase.rtcJudgeTitle || 'Presiding Judge, RTC Branch 152'
                          )}
                        </p>
                        {canEditOrderFormat && (
                          <div className="mt-2 flex items-center justify-center gap-1.5 font-sans">
                            {!isSigned && (
                              <button
                                type="button"
                                onClick={handleAutoSign}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold tracking-wide bg-[#132B5B] hover:bg-[#0E2147] text-white rounded transition-colors"
                              >
                                <PenTool className="w-3 h-3" />
                                <span>SIGN</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={savingSignature}
                              onClick={() => handleSaveSignatureDetails()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-[#FAF6EE] hover:bg-stone-200/70 text-[#132B5B] border border-stone-300 rounded transition-colors disabled:opacity-50"
                            >
                              <Save className="w-3 h-3" />
                              <span>{savingSignature ? 'Saving...' : 'Save'}</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Judicial Action Form (RTC & ADMIN) */}
                  {selectedCase.stage === 'FILED_AT_RTC' && canSubmitOrder ? (
                    <div className="p-5 rounded-lg border border-stone-300 bg-[#FAF6EE] space-y-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Gavel className="w-4 h-4 text-[#132B5B]" />
                          <h4 className="font-serif text-lg font-semibold text-stone-900">
                            Finalize RTC Order & Transmit
                          </h4>
                        </div>
                        {addedCitations.length > 0 && (
                          <span className="text-[11px] font-medium text-[#132B5B]">
                            Cited: {addedCitations.join(', ')}
                          </span>
                        )}
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">
                          RTC Order Title
                        </label>
                        <input
                          type="text"
                          value={rtcPaperTitle}
                          onChange={(e) => setRtcPaperTitle(e.target.value)}
                          placeholder={`RTC Order — ${selectedCase.docketNumber} (Branch 152)`}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-stone-700 mb-1">
                          Judicial Findings & Order Text
                        </label>
                        <textarea
                          rows={5}
                          value={rtcResolutionNotes}
                          onChange={(e) => setRtcResolutionNotes(e.target.value)}
                          placeholder="Write your judicial order, answers to review questions, and transmittal directive..."
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          disabled={busy || !rtcResolutionNotes.trim()}
                          onClick={() => handleRtcAction('ELEVATE_TO_SUPREME_COURT')}
                          className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                          <span>Send & Elevate to Supreme Court</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy || !rtcResolutionNotes.trim()}
                          onClick={() => handleRtcAction('RESOLVE_AT_RTC')}
                          className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Issue Final RTC Judgment</span>
                        </button>

                        <button
                          type="button"
                          disabled={busy || !rtcResolutionNotes.trim()}
                          onClick={() => handleRtcAction('REMAND_TO_CIDG')}
                          className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-white hover:bg-amber-50 text-amber-900 border border-amber-300 rounded-lg disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>Remand to CIDG</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-4 rounded-lg border border-stone-200 bg-white text-xs text-stone-600">
                      Current stage: <strong>{formatCaseStage(selectedCase.stage)}</strong>.{' '}
                      {!canSubmitOrder &&
                        'Orders and elevations are entered by Regional Trial Court Judges.'}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
        {/* TAB 3: FILE NEW CASE (RTC / DOJ / ADMIN) */}
        {activeTab === 'file_case' && canSeeReviewTab && (
          <div className="max-w-4xl mx-auto">
            <NewCaseForm
              user={user}
              token={token}
              defaultDestination="RTC"
              heading="Submit New Case Filing to Docket"
              onSubmitted={async (created) => {
                setSelectedId(created.id);
                setFeedback({
                  type: 'ok',
                  text: `Case ${created.docketNumber} filed and added to the docket.`,
                });
                await onRefreshCases();
                setActiveTab(
                  created.initialDestination === 'RTC' ? 'judicial_review' : 'case_status'
                );
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
