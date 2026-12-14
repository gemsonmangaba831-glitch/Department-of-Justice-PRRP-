import React, { useMemo, useState } from 'react';
import { Scale, CheckCircle2, RotateCcw, Lock, Eye, Download } from 'lucide-react';
import type { CaseRecord, PublicUser } from '../types.ts';
import { apiFetch, formatCaseStage, formatTimestamp } from '../utils/api.ts';
import { downloadCaseRecordJpeg, downloadCaseRecordText } from '../utils/caseExport.ts';

interface SupremeCourtAppProps {
  user: PublicUser;
  token: string;
  cases: CaseRecord[];
  onRefreshCases: () => Promise<void>;
}

export const SupremeCourtApp: React.FC<SupremeCourtAppProps> = ({
  user,
  token,
  cases,
  onRefreshCases,
}) => {
  // Supreme Court ONLY sees cases formally elevated by Regional Trial Court
  const scDockets = useMemo(
    () =>
      cases.filter(
        (c) => c.stage === 'ELEVATED_TO_SUPREME_COURT' || c.stage === 'SC_FINAL_RULING'
      ),
    [cases]
  );

  const [selectedId, setSelectedId] = useState<string | null>(scDockets[0]?.id ?? null);
  const [scRulingTitle, setScRulingTitle] = useState('');
  const [scRulingBody, setScRulingBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const canOpen = ['SUPREME_COURT', 'DOJ', 'ADMIN'].includes(user.role);
  const canAdjudicate =
    user.role === 'SUPREME_COURT' ||
    user.role === 'ADMIN' ||
    (user.role === 'DOJ' && user.username === 'doj#prrp');

  if (!canOpen) {
    return (
      <div className="h-full flex items-center justify-center bg-stone-50 p-8">
        <div className="max-w-md w-full p-8 rounded-lg border border-stone-200 bg-white text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-stone-100 text-stone-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="font-serif text-xl font-semibold text-stone-900">
            Supreme Court Appellate Chamber
          </h3>
          <p className="text-xs text-stone-600 leading-relaxed">
            Access to the Supreme Court Receiving Desk is restricted to Supreme Court Justices and
            Department of Justice officials. Cases arrive solely via Regional Trial Court elevation.
          </p>
        </div>
      </div>
    );
  }

  const selectedCase = scDockets.find((c) => c.id === selectedId) || scDockets[0] || null;

  const handleScAction = async (action: 'ISSUE_FINAL_RULING' | 'REMAND_TO_RTC') => {
    if (!selectedCase) return;
    setFeedback(null);
    setBusy(true);
    try {
      await apiFetch(`/api/cases/${selectedCase.id}/sc-action`, {
        method: 'POST',
        token,
        body: {
          action,
          scRulingTitle,
          scRulingBody,
        },
      });
      setScRulingTitle('');
      setScRulingBody('');
      setFeedback({
        type: 'ok',
        text:
          action === 'ISSUE_FINAL_RULING'
            ? `Final Supreme Court Ruling promulgated for ${selectedCase.docketNumber}.`
            : `Case ${selectedCase.docketNumber} remanded back to Regional Trial Court.`,
      });
      await onRefreshCases();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to record Supreme Court action.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-full bg-[#FBF9F4] text-stone-900 flex flex-col">
      {/* Supreme Court Header */}
      <div className="bg-[#1B1410] text-white px-6 py-4 flex flex-wrap items-center justify-between gap-4 border-b border-stone-800">
        <div>
          <p className="text-[11px] uppercase tracking-widest text-amber-300 font-medium">
            Highest Tribunal · Republic of PRRP
          </p>
          <h2 className="font-serif text-xl font-semibold">
            Supreme Court — Appellate Case Receiving & En Banc Chamber
          </h2>
        </div>
        <div className="text-xs text-stone-300 tabular-nums">
          Elevated Dockets Received from RTC:{' '}
          <strong className="text-white">{scDockets.length}</strong>
        </div>
      </div>

      <div className="p-6 max-w-7xl w-full mx-auto space-y-5">
        {!canAdjudicate ? (
          <div className="p-4 rounded-lg border border-stone-300 bg-white text-xs text-stone-700 flex items-start gap-3">
            <Eye className="w-4 h-4 text-[#132B5B] shrink-0 mt-0.5" />
            <div>
              <strong className="text-stone-900">DOJ Appellate Inspection View:</strong> Viewing
              cases elevated by the Regional Trial Court to the Supreme Court. Final rulings are
              promulgated exclusively by Supreme Court Justices.
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-lg border border-stone-300 bg-white text-xs text-stone-700 flex items-start gap-3">
            <Scale className="w-4 h-4 text-[#78350F] shrink-0 mt-0.5" />
            <div>
              <strong className="text-stone-900">Verified RTC-to-Supreme-Court Intake:</strong>{' '}
              This chamber receives cases exclusively after formal review and elevation by the{' '}
              <strong>Regional Trial Court</strong>.
            </div>
          </div>
        )}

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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Elevated Dockets List */}
          <div className="lg:col-span-5 border border-stone-200 rounded-lg bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-stone-200 bg-[#F4EFE4] text-xs font-semibold text-stone-800">
              Cases Received from Regional Trial Court ({scDockets.length})
            </div>
            {scDockets.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500">
                No cases have been elevated by the Regional Trial Court yet.
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {scDockets.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedId(c.id)}
                    className={`w-full text-left p-4 transition-colors ${
                      selectedCase?.id === c.id ? 'bg-[#F3ECE0]' : 'hover:bg-stone-50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
                      <span className="font-mono font-semibold text-[#78350F]">
                        {c.docketNumber}
                      </span>
                      <span>{formatCaseStage(c.stage)}</span>
                    </div>
                    <p className="text-sm font-semibold text-stone-900">{c.title}</p>
                    <p className="text-xs text-stone-600 mt-0.5 truncate">
                      Elevated by: {c.rtcJudgeName || 'Regional Trial Court'}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Supreme Court Record & Final Decision */}
          <div className="lg:col-span-7 border border-stone-200 rounded-lg bg-white p-6 space-y-5">
            {!selectedCase ? (
              <div className="py-12 text-center text-sm text-stone-500">
                Select an elevated case docket to review the Regional Trial Court transmittal.
              </div>
            ) : (
              <>
                <div className="border-b border-stone-200 pb-4">
                  <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
                    <span className="font-mono font-semibold text-[#78350F]">
                      {selectedCase.docketNumber}
                    </span>
                    <span>{formatCaseStage(selectedCase.stage)}</span>
                  </div>
                  <h3 className="font-serif text-2xl font-semibold text-stone-900">
                    {selectedCase.title}
                  </h3>
                  <p className="text-xs text-stone-600 mt-1">
                    Accused: {selectedCase.respondent} · Cited Code:{' '}
                    {selectedCase.citedSections.join(', ') || 'General Provisions'}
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

                {/* Regional Trial Court Elevation Record */}
                <div className="p-4 rounded-lg border border-stone-200 bg-[#FAF6EE] space-y-1.5 text-xs">
                  <p className="font-semibold text-stone-900">
                    Regional Trial Court Transmittal: {selectedCase.rtcPaperTitle}
                  </p>
                  <p className="text-stone-700 leading-relaxed">
                    {selectedCase.rtcResolutionNotes}
                  </p>
                  <p className="text-stone-500">
                    Certified by: {selectedCase.rtcJudgeName || 'Regional Trial Court Judge'}
                  </p>
                </div>

                {/* Original CIDG Record */}
                <div className="p-4 rounded-lg border border-stone-200 bg-white space-y-1.5 text-xs">
                  <p className="font-semibold text-stone-800">
                    Underlying CIDG Report: {selectedCase.cidgPaperTitle}
                  </p>
                  <p className="text-stone-600 leading-relaxed">{selectedCase.cidgReportBody}</p>
                </div>

                {selectedCase.stage === 'ELEVATED_TO_SUPREME_COURT' && canAdjudicate ? (
                  <div className="p-5 rounded-lg border border-stone-300 bg-[#FAF6EE] space-y-4">
                    <h4 className="font-serif text-lg font-semibold text-stone-900">
                      Promulgate Supreme Court Decision
                    </h4>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Supreme Court Decision / Resolution Title
                      </label>
                      <input
                        type="text"
                        value={scRulingTitle}
                        onChange={(e) => setScRulingTitle(e.target.value)}
                        placeholder="e.g. G.R. No. PRRP-2026-104 En Banc Decision"
                        className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-stone-700 mb-1">
                        Ruling & Authorized Penalty (Per Sections 50–52 & 56)
                      </label>
                      <textarea
                        rows={4}
                        value={scRulingBody}
                        onChange={(e) => setScRulingBody(e.target.value)}
                        placeholder="State findings, constitutional basis, and final disposition..."
                        className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg bg-white"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={busy || !scRulingTitle.trim() || !scRulingBody.trim()}
                        onClick={() => handleScAction('ISSUE_FINAL_RULING')}
                        className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-lg disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Promulgate Final Ruling</span>
                      </button>

                      <button
                        type="button"
                        disabled={busy || !scRulingTitle.trim() || !scRulingBody.trim()}
                        onClick={() => handleScAction('REMAND_TO_RTC')}
                        className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-white hover:bg-stone-50 text-stone-800 border border-stone-300 rounded-lg disabled:opacity-50"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>Remand to Regional Trial Court</span>
                      </button>
                    </div>
                  </div>
                ) : selectedCase.scRulingTitle ? (
                  <div className="p-4 rounded-lg border border-emerald-200 bg-emerald-50/70 space-y-1 text-xs">
                    <p className="font-semibold text-emerald-950">
                      Final Supreme Court Ruling: {selectedCase.scRulingTitle}
                    </p>
                    <p className="text-emerald-900">{selectedCase.scRulingBody}</p>
                    <p className="text-emerald-800">
                      Promulgated by: {selectedCase.scJusticeName}
                    </p>
                  </div>
                ) : null}

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-stone-500 mb-2">
                    Verified Chain of Custody
                  </p>
                  <div className="space-y-2">
                    {selectedCase.timeline.map((t) => (
                      <div key={t.id} className="text-xs border-b border-stone-100 pb-2">
                        <div className="flex justify-between text-stone-500">
                          <span className="font-semibold text-stone-800">{t.agency}</span>
                          <span className="tabular-nums">{formatTimestamp(t.timestamp)}</span>
                        </div>
                        <p className="text-[#78350F] font-medium">{t.action}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
