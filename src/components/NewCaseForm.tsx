import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Send, Search, Plus, X, Sparkles, Trash2 } from 'lucide-react';
import type { CaseRecord, EvidenceItem, PublicUser } from '../types.ts';
import { ALL_CRIMINAL_CODE_SECTIONS } from '../data/criminalCode.ts';
import { apiFetch } from '../utils/api.ts';
import { searchCriminalCode } from '../utils/legalAnalyzer.ts';

interface NewCaseFormProps {
  user: PublicUser;
  token: string;
  defaultDestination?: 'RTC' | 'DOJ';
  heading?: string;
  onSubmitted: (created: CaseRecord) => Promise<void> | void;
  onCancel?: () => void;
}

export const NewCaseForm: React.FC<NewCaseFormProps> = ({
  user,
  token,
  defaultDestination = 'RTC',
  heading = 'Draft Formal Investigative Report / Case Filing',
  onSubmitted,
  onCancel,
}) => {
  const [criminalCaseNo, setCriminalCaseNo] = useState('');
  const [title, setTitle] = useState('');
  const [complainant, setComplainant] = useState('People of the Republic of PRRP');
  const [respondent, setRespondent] = useState('');
  const [incidentDate, setIncidentDate] = useState(new Date().toISOString().slice(0, 10));
  const [incidentLocation, setIncidentLocation] = useState('');
  const [cidgPaperTitle, setCidgPaperTitle] = useState('');
  const [cidgReportBody, setCidgReportBody] = useState('');
  const [evidenceSummary, setEvidenceSummary] = useState('');
  const [evidenceItems, setEvidenceItems] = useState<EvidenceItem[]>([
    { id: 'ev-init-1', exhibit: '1', description: '', purpose: '' },
  ]);
  const [exhibitScheme, setExhibitScheme] = useState<'numeric' | 'alpha' | 'sub'>('numeric');
  const [citedSections, setCitedSections] = useState<string[]>([]);
  const [codeQuery, setCodeQuery] = useState('');
  const [customCaseInput, setCustomCaseInput] = useState('');
  const [sectionsViewMode, setSectionsViewMode] = useState<'all' | 'selected'>('all');
  const [caseListingOnly, setCaseListingOnly] = useState(false);
  const [destination, setDestination] = useState<'RTC' | 'DOJ'>(defaultDestination);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [autoMatchedLabels, setAutoMatchedLabels] = useState<string[]>([]);

  const autoConnectedRef = useRef<Set<string>>(new Set());
  const manuallyRemovedRef = useRef<Set<string>>(new Set());

  // Automatically connect matching Criminal Code sections based on Title of Issue / Case Title
  useEffect(() => {
    const issueText = `${cidgPaperTitle} ${title}`.trim();
    const nextMatches =
      issueText.length >= 3
        ? searchCriminalCode(issueText)
            .matches.filter((m) => m.score >= 3 && m.section.sectionNumber >= 15)
            .slice(0, 3)
            .map((m) => `Section ${m.section.sectionNumber}`)
        : [];

    setAutoMatchedLabels(nextMatches);

    setCitedSections((prev) => {
      const nextMatchSet = new Set(nextMatches);
      // Remove previously auto-connected items that no longer match the updated title
      let updated = prev.filter(
        (label) => !autoConnectedRef.current.has(label) || nextMatchSet.has(label)
      );

      // Update tracked auto-connected items
      for (const existingAuto of Array.from(autoConnectedRef.current)) {
        if (!nextMatchSet.has(existingAuto)) {
          autoConnectedRef.current.delete(existingAuto);
        }
      }

      // Add newly matched sections unless manually unchecked by user
      for (const label of nextMatches) {
        if (!manuallyRemovedRef.current.has(label) && !updated.includes(label)) {
          updated = [...updated, label];
          autoConnectedRef.current.add(label);
        }
      }

      return updated;
    });
  }, [cidgPaperTitle, title]);

  const toggleSection = (label: string) => {
    setCitedSections((prev) => {
      if (prev.includes(label)) {
        autoConnectedRef.current.delete(label);
        manuallyRemovedRef.current.add(label);
        return prev.filter((s) => s !== label);
      }
      manuallyRemovedRef.current.delete(label);
      autoConnectedRef.current.delete(label);
      return [...prev, label];
    });
  };

  const addCustomCase = (rawLabel?: string) => {
    const clean = (rawLabel ?? customCaseInput).trim();
    if (!clean) return;
    setCitedSections((prev) =>
      prev.some((s) => s.toLowerCase() === clean.toLowerCase()) ? prev : [...prev, clean]
    );
    if (!rawLabel) {
      setCustomCaseInput('');
    }
  };

  const getNextExhibitLabel = (
    items: EvidenceItem[],
    scheme: 'numeric' | 'alpha' | 'sub'
  ): string => {
    const idx = items.length;
    if (scheme === 'alpha') {
      return String.fromCharCode(65 + (idx % 26));
    }
    if (scheme === 'sub') {
      return `1/${String.fromCharCode(65 + (idx % 26))}`;
    }
    return String(idx + 1);
  };

  const handleAddEvidence = (preferredScheme?: 'numeric' | 'alpha' | 'sub') => {
    const activeScheme = preferredScheme ?? exhibitScheme;
    if (preferredScheme) {
      setExhibitScheme(preferredScheme);
    }
    setEvidenceItems((prev) => [
      ...prev,
      {
        id: `ev-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        exhibit: getNextExhibitLabel(prev, activeScheme),
        description: '',
        purpose: '',
      },
    ]);
  };

  const handleUpdateEvidence = (
    id: string,
    field: 'exhibit' | 'description' | 'purpose',
    value: string
  ) => {
    setEvidenceItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveEvidence = (id: string) => {
    setEvidenceItems((prev) => {
      if (prev.length <= 1) {
        return [{ id: 'ev-init-1', exhibit: '1', description: '', purpose: '' }];
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    setSubmitting(true);
    const pendingCustom = customCaseInput.trim();
    const finalCitedSections =
      pendingCustom &&
      !citedSections.some((s) => s.toLowerCase() === pendingCustom.toLowerCase())
        ? [...citedSections, pendingCustom]
        : citedSections;
    const filledEvidence = evidenceItems
      .map((item, idx) => ({
        id: item.id,
        exhibit: item.exhibit.trim() || String(idx + 1),
        description: item.description.trim(),
        purpose: item.purpose.trim(),
      }))
      .filter((item) => item.description.length > 0 || item.purpose.length > 0);
    try {
      const res = await apiFetch<{ caseRecord: CaseRecord }>('/api/cases', {
        method: 'POST',
        token,
        body: {
          criminalCaseNo,
          title,
          complainant,
          respondent,
          incidentDate,
          incidentLocation,
          citedSections: finalCitedSections,
          cidgPaperTitle,
          cidgReportBody,
          evidenceSummary,
          evidenceItems: filledEvidence,
          destination,
          caseListingOnly,
        },
      });
      setCriminalCaseNo('');
      setTitle('');
      setComplainant('People of the Republic of PRRP');
      setRespondent('');
      setIncidentLocation('');
      setCidgPaperTitle('');
      setCidgReportBody('');
      setEvidenceSummary('');
      setEvidenceItems([{ id: 'ev-init-1', exhibit: '1', description: '', purpose: '' }]);
      setCitedSections([]);
      setCustomCaseInput('');
      autoConnectedRef.current.clear();
      manuallyRemovedRef.current.clear();
      await onSubmitted(res.caseRecord);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Unable to submit case filing.');
    } finally {
      setSubmitting(false);
    }
  };

  const chargeableSections = useMemo(
    () =>
      ALL_CRIMINAL_CODE_SECTIONS.filter(
        (s) => s.sectionNumber >= 15 && s.sectionNumber <= 45
      ),
    []
  );

  const knownSectionLabels = useMemo(
    () => new Set(ALL_CRIMINAL_CODE_SECTIONS.map((s) => `Section ${s.sectionNumber}`)),
    []
  );

  const customCases = useMemo(
    () => citedSections.filter((item) => !knownSectionLabels.has(item)),
    [citedSections, knownSectionLabels]
  );

  const displayedSections = useMemo(() => {
    const q = codeQuery.trim();
    const base = !q
      ? chargeableSections.map((sec) => ({
          sec,
          reason: undefined as string | undefined,
        }))
      : searchCriminalCode(q).matches.map((m) => ({
          sec: m.section,
          reason: m.reasons[0],
        }));

    if (sectionsViewMode === 'selected') {
      return ALL_CRIMINAL_CODE_SECTIONS.filter((sec) =>
        citedSections.includes(`Section ${sec.sectionNumber}`)
      ).map((sec) => ({
        sec,
        reason: undefined as string | undefined,
      }));
    }

    return base;
  }, [chargeableSections, citedSections, codeQuery, sectionsViewMode]);

  return (
    <form
      onSubmit={handleSubmit}
      className="p-6 rounded-lg border border-stone-200 bg-white space-y-5"
    >
      <div className="border-b border-stone-200 pb-3 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="font-serif text-lg font-semibold text-stone-900">{heading}</h3>
          <p className="text-xs text-stone-500 mt-0.5">
            Filing Official: {user.displayName} ({user.badgeId} · {user.role})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-lg">
            <button
              type="button"
              onClick={() => setCaseListingOnly(false)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                !caseListingOnly
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Full Report
            </button>
            <button
              type="button"
              onClick={() => setCaseListingOnly(true)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                caseListingOnly
                  ? 'bg-white text-[#132B5B] font-semibold shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              List Only Case
            </button>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="text-xs font-medium text-stone-600 hover:text-stone-950 px-2.5 py-1 rounded border border-stone-300"
            >
              Cancel
            </button>
          )}
        </div>
      </div>

      {errorText && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-900">
          {errorText}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Criminal Case No.
          </label>
          <input
            type="text"
            value={criminalCaseNo}
            onChange={(e) => setCriminalCaseNo(e.target.value)}
            placeholder="e.g. Crim. Case No. 2026-0115 (or leave blank to auto-assign)"
            className="w-full px-3 py-2 text-sm font-mono border border-stone-300 rounded-lg tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">Case Title</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="People of PRRP vs. ..."
            className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Name of Versus (Complainant / Petitioner)
          </label>
          <input
            type="text"
            required
            value={complainant}
            onChange={(e) => setComplainant(e.target.value)}
            placeholder="e.g. People of the Republic of PRRP"
            className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Name of Accused
          </label>
          <input
            type="text"
            required
            value={respondent}
            onChange={(e) => setRespondent(e.target.value)}
            placeholder="Full name of accused and role"
            className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">Incident Date</label>
          <input
            type="date"
            required
            value={incidentDate}
            onChange={(e) => setIncidentDate(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-stone-700 mb-1">
            Incident Location
          </label>
          <input
            type="text"
            required
            value={incidentLocation}
            onChange={(e) => setIncidentLocation(e.target.value)}
            placeholder="e.g. Quezon Civic District, PRRP"
            className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
          />
        </div>
      </div>

      {!caseListingOnly && (
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
            <label className="block text-xs font-medium text-stone-700">
              Filing / Investigative Paper Title (Issue Title)
            </label>
            {autoMatchedLabels.length > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-800">
                <Sparkles className="w-3 h-3" />
                <span>Auto-connected: {autoMatchedLabels.join(', ')}</span>
              </span>
            )}
          </div>
          <input
            type="text"
            required
            value={cidgPaperTitle}
            onChange={(e) => setCidgPaperTitle(e.target.value)}
            placeholder="e.g. Illegal Firearms Case, Namaril / Assault Report, or Theft Filing (auto-connects offenses)"
            className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
          />
          <p className="text-[11px] text-stone-500 mt-1">
            Matching PRRP Criminal Code articles connect automatically below as you type, or add a custom case like “Firearms Case”.
          </p>
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <label className="block text-xs font-medium text-stone-700">
            Cited PRRP Criminal Code Sections (Search by word, e.g. namaril, nagnakaw, pumatay)
          </label>
          {citedSections.length > 0 && (
            <span className="text-[11px] font-semibold text-[#132B5B]">
              Selected: {citedSections.join(', ')}
            </span>
          )}
        </div>
        <div className="p-3 border border-stone-200 rounded-lg bg-[#FDFBF7] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={codeQuery}
                onChange={(e) => {
                  setCodeQuery(e.target.value);
                  if (sectionsViewMode === 'selected') setSectionsViewMode('all');
                }}
                placeholder="Type one word (e.g. namaril, nagnakaw, pumatay, suhol, 35)..."
                className="w-full pl-8 pr-14 py-1.5 text-xs bg-white border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
              />
              {codeQuery && (
                <button
                  type="button"
                  onClick={() => setCodeQuery('')}
                  className="absolute right-1.5 top-1 px-1.5 py-0.5 text-[11px] text-stone-500 hover:text-stone-900"
                >
                  Clear
                </button>
              )}
            </div>
            <div className="flex items-center gap-1 p-0.5 bg-stone-200/70 rounded-md">
              <button
                type="button"
                onClick={() => setSectionsViewMode('all')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  sectionsViewMode === 'all'
                    ? 'bg-white text-stone-900 shadow-2xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                All Offenses
              </button>
              <button
                type="button"
                onClick={() => setSectionsViewMode('selected')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  sectionsViewMode === 'selected'
                    ? 'bg-[#132B5B] text-white shadow-2xs'
                    : 'text-stone-700 hover:text-stone-900'
                }`}
              >
                List Case Only ({citedSections.length})
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1">
              {['namaril', 'nagnakaw', 'pumatay', 'suhol', 'kotong'].map((word) => (
                <button
                  key={word}
                  type="button"
                  onClick={() => {
                    setSectionsViewMode('all');
                    setCodeQuery((prev) => (prev === word ? '' : word));
                  }}
                  className={`px-2 py-1 text-[11px] rounded border transition-colors ${
                    codeQuery.trim().toLowerCase() === word
                      ? 'bg-[#132B5B] text-white border-[#132B5B]'
                      : 'bg-white text-stone-700 border-stone-300 hover:border-[#132B5B]'
                  }`}
                >
                  {word}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-stone-200">
            <input
              type="text"
              value={customCaseInput}
              onChange={(e) => setCustomCaseInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addCustomCase();
                }
              }}
              placeholder='Type custom case if not in Code (e.g. "Firearms Case")...'
              className="flex-1 min-w-[200px] px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#132B5B]"
            />
            <button
              type="button"
              disabled={!customCaseInput.trim()}
              onClick={() => addCustomCase()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-md disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Case</span>
            </button>
            {cidgPaperTitle.trim().length >= 3 &&
              autoMatchedLabels.length === 0 &&
              !citedSections.some(
                (s) => s.toLowerCase() === cidgPaperTitle.trim().toLowerCase()
              ) && (
                <button
                  type="button"
                  onClick={() => addCustomCase(cidgPaperTitle.trim())}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-md whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>Use “{cidgPaperTitle.trim()}”</span>
                </button>
              )}
            {codeQuery.trim().length >= 3 &&
              displayedSections.length === 0 &&
              !citedSections.some(
                (s) => s.toLowerCase() === codeQuery.trim().toLowerCase()
              ) && (
                <button
                  type="button"
                  onClick={() => addCustomCase(codeQuery.trim())}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-md whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add “{codeQuery.trim()}” as Case</span>
                </button>
              )}
          </div>

          {customCases.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[11px] font-medium text-stone-600">Custom Case(s):</span>
              {customCases.map((customLabel) => (
                <span
                  key={customLabel}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-white border border-[#132B5B] text-[#132B5B] rounded-md"
                >
                  <span>{customLabel}</span>
                  <button
                    type="button"
                    onClick={() => toggleSection(customLabel)}
                    className="text-stone-400 hover:text-red-700"
                    aria-label={`Remove ${customLabel}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div
            className={`max-h-48 overflow-y-auto pt-1 ${
              sectionsViewMode === 'selected'
                ? 'space-y-1.5'
                : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5'
            }`}
          >
            {displayedSections.length === 0 &&
            (sectionsViewMode !== 'selected' || customCases.length === 0) ? (
              <p className="col-span-full text-xs text-stone-500 py-2">
                {sectionsViewMode === 'selected'
                  ? 'No charges listed for this case yet. Search, select sections, or type a custom case above.'
                  : `No matching Criminal Code sections found for “${codeQuery}”. You can add “${codeQuery}” using the custom case box above.`}
              </p>
            ) : (
              displayedSections.map(({ sec, reason }) => {
                const key = `Section ${sec.sectionNumber}`;
                const checked = citedSections.includes(key);
                const isAuto = checked && autoMatchedLabels.includes(key);
                return (
                  <label
                    key={key}
                    className={`flex items-start gap-2 text-xs cursor-pointer p-1.5 rounded border transition-colors ${
                      checked
                        ? 'bg-white border-[#132B5B] text-stone-950'
                        : 'border-transparent text-stone-700 hover:bg-white hover:text-stone-950'
                    }`}
                    title={reason || sec.body[0]}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSection(key)}
                      className="rounded border-stone-300 mt-0.5"
                    />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">
                        Sec. {sec.sectionNumber}: {sec.title}
                      </span>
                      {isAuto ? (
                        <span className="block text-[10px] text-emerald-700 truncate">
                          Auto-connected from issue title
                        </span>
                      ) : reason ? (
                        <span className="block text-[10px] text-amber-800 truncate">
                          {reason}
                        </span>
                      ) : null}
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      </div>

      {!caseListingOnly && (
        <>
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              Investigative Findings & Narrative
            </label>
            <textarea
              required
              rows={4}
              value={cidgReportBody}
              onChange={(e) => setCidgReportBody(e.target.value)}
              placeholder="Detail the factual findings, statements, and basis for filing..."
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-lg"
            />
          </div>

          <div className="space-y-3 p-4 rounded-lg border border-stone-200 bg-[#FDFBF7]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-semibold text-stone-800">
                  Evidence Fill-Up (Formal Offer of Evidence · Section 41)
                </label>
                <p className="text-[11px] text-stone-500">
                  Add Exhibit 1, A, 1/A, or other documentary/physical exhibits and their legal purpose. Automatically formatted as Formal Offer of Evidence at RTC.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleAddEvidence('numeric')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#132B5B] hover:bg-[#0E2147] text-white rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Evidence (1)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddEvidence('alpha')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-stone-100 text-[#132B5B] border border-stone-300 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Evidence A</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAddEvidence('sub')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white hover:bg-stone-100 text-[#132B5B] border border-stone-300 rounded-md transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>1/A · Other</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {evidenceItems.map((item, idx) => (
                <div
                  key={item.id}
                  className="p-3 rounded-lg border border-stone-200 bg-white grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start"
                >
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Exhibit #{idx + 1}
                    </label>
                    <input
                      type="text"
                      value={item.exhibit}
                      onChange={(e) => handleUpdateEvidence(item.id, 'exhibit', e.target.value)}
                      placeholder="1 / A / 1-A"
                      className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold text-center border border-stone-300 rounded-md"
                    />
                  </div>
                  <div className="md:col-span-5">
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Description / Document
                    </label>
                    <textarea
                      rows={2}
                      value={item.description}
                      onChange={(e) =>
                        handleUpdateEvidence(item.id, 'description', e.target.value)
                      }
                      placeholder="e.g. Judicial Affidavit / Seized Firearm / CCTV Footage dated..."
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded-md"
                    />
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-[11px] font-medium text-stone-600 mb-1">
                      Purpose
                    </label>
                    <textarea
                      rows={2}
                      value={item.purpose}
                      onChange={(e) => handleUpdateEvidence(item.id, 'purpose', e.target.value)}
                      placeholder="e.g. To prove the material allegations and identity of the accused..."
                      className="w-full px-2.5 py-1.5 text-xs border border-stone-300 rounded-md"
                    />
                  </div>
                  <div className="md:col-span-1 flex md:justify-end md:pt-5">
                    <button
                      type="button"
                      onClick={() => handleRemoveEvidence(item.id)}
                      className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] text-stone-500 hover:text-red-700 hover:bg-red-50 rounded border border-stone-200 transition-colors"
                      title="Remove or clear exhibit"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                Additional Preserved Evidence Notes (Optional)
              </label>
              <input
                type="text"
                value={evidenceSummary}
                onChange={(e) => setEvidenceSummary(e.target.value)}
                placeholder="Optional general chain-of-custody notes..."
                className="w-full px-3 py-1.5 text-xs bg-white border border-stone-300 rounded-md"
              />
            </div>
          </div>
        </>
      )}

      <div className="p-4 rounded-lg border border-stone-200 bg-[#FAF6EE] space-y-3">
        <p className="text-xs font-semibold text-stone-900">Select Authorized Receiving Office</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setDestination('RTC')}
            className={`p-3 rounded-lg border text-left transition-colors ${
              destination === 'RTC'
                ? 'border-[#132B5B] bg-white ring-1 ring-[#132B5B]'
                : 'border-stone-300 bg-white/60 hover:bg-white'
            }`}
          >
            <p className="text-xs font-semibold text-[#132B5B]">
              File at Regional Trial Court (RTC)
            </p>
            <p className="text-[11px] text-stone-600 mt-0.5">
              Places the case directly on the RTC docket for judicial review & Order.
            </p>
          </button>
          <button
            type="button"
            onClick={() => setDestination('DOJ')}
            className={`p-3 rounded-lg border text-left transition-colors ${
              destination === 'DOJ'
                ? 'border-[#132B5B] bg-white ring-1 ring-[#132B5B]'
                : 'border-stone-300 bg-white/60 hover:bg-white'
            }`}
          >
            <p className="text-xs font-semibold text-[#132B5B]">
              Submit to Department of Justice (DOJ)
            </p>
            <p className="text-[11px] text-stone-600 mt-0.5">
              Routes to DOJ Prosecutors for probable-cause endorsement to RTC.
            </p>
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="flex items-center gap-2 px-5 py-2.5 bg-[#132B5B] hover:bg-[#0E2147] text-white text-sm font-medium rounded-lg transition-colors disabled:opacity-60"
      >
        <Send className="w-4 h-4" />
        <span>
          {submitting
            ? 'Submitting...'
            : destination === 'RTC'
            ? 'Submit Case to Regional Trial Court'
            : 'Submit Case to Department of Justice'}
        </span>
      </button>
    </form>
  );
};
