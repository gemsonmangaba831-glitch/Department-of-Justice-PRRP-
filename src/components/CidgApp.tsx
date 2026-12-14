import React, { useMemo, useState } from 'react';
import { ShieldAlert, FileCheck2, Lock, RotateCcw, Eye, Download, Search } from 'lucide-react';
import type { CaseRecord, PublicUser } from '../types.ts';
import { apiFetch, formatCaseStage, formatTimestamp } from '../utils/api.ts';
import { downloadCaseRecordJpeg, downloadCaseRecordText } from '../utils/caseExport.ts';
import { filterCasesByQuery } from '../utils/legalAnalyzer.ts';
import { NewCaseForm } from './NewCaseForm.tsx';

interface CidgAppProps {
  user: PublicUser;
  token: string;
  cases: CaseRecord[];
  onRefreshCases: () => Promise<void>;
}

export const CidgApp: React.FC<CidgAppProps> = ({
  user,
  token,
  cases,
  onRefreshCases,
}) => {
  const canFileReport = ['CIDG', 'ADMIN'].includes(user.role);
  const canInspect = ['CIDG', 'ADMIN'].includes(user.role);

  const [tab, setTab] = useState<'file' | 'dockets'>(canFileReport ? 'file' : 'dockets');
  const [docketQuery, setDocketQuery] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredDockets = useMemo(
    () => filterCasesByQuery(cases, docketQuery),
    [cases, docketQuery]
  );

  // Remand resubmission state
  const [remandId, setRemandId] = useState<string | null>(null);
  const [remandBody, setRemandBody] = useState('');
  const [remandDest, setRemandDest] = useState<'RTC' | 'DOJ'>('RTC');

  if (!canInspect) {
    return (
      <div className="h-full flex items-center justify-center bg-stone-50 p-8">
        <div className="max-w-md w-full p-8 rounded-lg border border-red-200 bg-white text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="font-serif text-xl font-semibold text-stone-900">
            Access Restricted — Authorized Justice Personnel Only
          </h3>
          <p className="text-xs text-stone-600 leading-relaxed">
            Your current role ({user.role}) is not cleared to open the CIDG Case Portal.
          </p>
        </div>
      </div>
    );
  }

  const handleResubmitRemand = async (caseId: string) => {
    setFeedback(null);
    setSubmitting(true);
    try {
      await apiFetch(`/api/cases/${caseId}/cidg-resubmit`, {
        method: 'POST',
        token,
        body: {
          cidgReportBody: remandBody,
          destination: remandDest,
        },
      });
      setRemandId(null);
      setRemandBody('');
      setFeedback({
        type: 'ok',
        text: 'Supplemental investigative paper resubmitted.',
      });
      await onRefreshCases();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to resubmit case.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-full bg-[#F8F7F4] text-stone-900 flex flex-col">
      {/* App Header */}
      <div className="bg-[#142238] text-white px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
        <div>
          <p className="text-[11px] uppercase tracking-widest text-amber-300 font-medium">
            Criminal Investigation &amp; Detection Group · PRRP
          </p>
          <h2 className="font-serif text-lg sm:text-xl font-semibold">
            CIDG Case Reporting &amp; Investigative Terminal
          </h2>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-900/60 rounded-lg max-w-full overflow-x-auto">
          {canFileReport && (
            <button
              type="button"
              onClick={() => setTab('file')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                tab === 'file' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
              }`}
            >
              Submit Case Report
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('dockets')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              tab === 'dockets' ? 'bg-white text-slate-900' : 'text-slate-300 hover:text-white'
            }`}
          >
            Filed & Remanded Dockets ({cases.length})
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-6 max-w-6xl w-full mx-auto space-y-6">
        {!canFileReport ? (
          <div className="p-4 rounded-lg border border-stone-300 bg-white flex items-start gap-3 text-xs text-stone-700">
            <Eye className="w-4 h-4 text-[#132B5B] shrink-0 mt-0.5" />
            <div>
              <strong className="text-stone-900">Judicial / Prosecutorial Inspection Mode:</strong>{' '}
              Viewing CIDG investigative filings and evidence logs as{' '}
              <strong>{user.displayName}</strong>.
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-lg border border-stone-300 bg-white flex items-start gap-3 text-xs text-stone-700">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong className="text-stone-900">Mandatory Case Routing:</strong> Authorized{' '}
              <strong>CIDG, RTC, and DOJ</strong> personnel may submit investigative papers or case
              filings to the <strong>Regional Trial Court (RTC)</strong> or the{' '}
              <strong>Department of Justice (DOJ)</strong>. Direct transmission to the Supreme Court
              is disabled.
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

        {tab === 'file' && canFileReport ? (
          <NewCaseForm
            user={user}
            token={token}
            defaultDestination="RTC"
            heading="Draft Formal Investigative Report / Case Paper"
            onSubmitted={async (created) => {
              setFeedback({
                type: 'ok',
                text: `Case ${created.docketNumber} submitted to ${
                  created.initialDestination === 'RTC'
                    ? 'Regional Trial Court'
                    : 'Department of Justice Prosecution'
                }.`,
              });
              await onRefreshCases();
              setTab('dockets');
            }}
          />
        ) : (
          <div className="space-y-4">
            <div className="relative max-w-lg">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={docketQuery}
                onChange={(e) => setDocketQuery(e.target.value)}
                placeholder="Search case by one word (e.g. namaril, nagnakaw, pumatay, accused, case no.)..."
                className="w-full pl-9 pr-14 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
              />
              {docketQuery && (
                <button
                  type="button"
                  onClick={() => setDocketQuery('')}
                  className="absolute right-2.5 top-1.5 text-[11px] font-medium text-stone-500 hover:text-stone-900"
                >
                  Clear
                </button>
              )}
            </div>
            {filteredDockets.length === 0 ? (
              <div className="p-8 rounded-lg border border-stone-200 bg-white text-center text-xs text-stone-500">
                No cases matched “{docketQuery}”.
              </div>
            ) : (
              filteredDockets.map((c) => (
              <div
                key={c.id}
                className="p-5 rounded-lg border border-stone-200 bg-white space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                  <span className="font-mono font-semibold text-[#132B5B] tabular-nums">
                    {c.docketNumber}
                  </span>
                  <span>
                    {formatCaseStage(c.stage)} · Updated {formatTimestamp(c.updatedAt)}
                  </span>
                </div>
                <div>
                  <h4 className="font-serif text-lg font-semibold text-stone-900">{c.title}</h4>
                  <p className="text-xs text-stone-600 mt-0.5">
                    {c.cidgPaperTitle} · Respondent: {c.respondent} · Filing Officer:{' '}
                    {c.cidgOfficerName}
                  </p>
                </div>
                <p className="text-xs text-stone-700 leading-relaxed bg-[#FAF6EE] p-3 rounded border border-stone-200">
                  {c.cidgReportBody}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <p className="text-xs text-stone-600">
                    <strong>Evidence:</strong> {c.evidenceSummary}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadCaseRecordJpeg(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download (JPEG)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadCaseRecordText(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-white hover:bg-stone-50 text-stone-700 border border-stone-300 rounded transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-3 h-3" />
                      <span>.txt</span>
                    </button>
                  </div>
                </div>

                {canFileReport && c.stage === 'RTC_REMANDED_TO_CIDG' && (
                  <div className="p-4 rounded-lg border border-amber-200 bg-amber-50/70 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-amber-900">
                      <RotateCcw className="w-4 h-4" />
                      <span>Remanded by Regional Trial Court: {c.rtcResolutionNotes}</span>
                    </div>
                    {remandId === c.id ? (
                      <div className="space-y-2">
                        <textarea
                          rows={3}
                          value={remandBody}
                          onChange={(e) => setRemandBody(e.target.value)}
                          placeholder="Enter supplemental investigative findings..."
                          className="w-full px-3 py-2 text-xs border border-stone-300 rounded bg-white"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={remandDest}
                            onChange={(e) => setRemandDest(e.target.value as 'RTC' | 'DOJ')}
                            className="px-2.5 py-1.5 text-xs border border-stone-300 rounded bg-white"
                          >
                            <option value="RTC">Send back to Regional Trial Court</option>
                            <option value="DOJ">Send to DOJ Prosecution</option>
                          </select>
                          <button
                            type="button"
                            disabled={submitting || !remandBody.trim()}
                            onClick={() => handleResubmitRemand(c.id)}
                            className="px-3.5 py-1.5 text-xs font-medium bg-[#132B5B] text-white rounded"
                          >
                            Transmit Supplemental Paper
                          </button>
                          <button
                            type="button"
                            onClick={() => setRemandId(null)}
                            className="px-3 py-1.5 text-xs text-stone-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRemandId(c.id);
                          setRemandBody(c.cidgReportBody);
                        }}
                        className="px-3.5 py-1.5 text-xs font-medium bg-amber-800 text-white rounded"
                      >
                        Prepare Supplemental Filing
                      </button>
                    )}
                  </div>
                )}

                {c.stage === 'ELEVATED_TO_SUPREME_COURT' && (
                  <div className="flex items-center gap-2 text-xs text-emerald-800">
                    <FileCheck2 className="w-4 h-4" />
                    <span>
                      Formally elevated to the Supreme Court by the Regional Trial Court.
                    </span>
                  </div>
                )}
              </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
};
