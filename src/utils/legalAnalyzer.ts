import { ALL_CRIMINAL_CODE_SECTIONS } from '../data/criminalCode.ts';
import type { CaseRecord } from '../types.ts';

export type CriminalCodeSectionWithMeta = (typeof ALL_CRIMINAL_CODE_SECTIONS)[number];

export interface SuggestedCodeMatch {
  sectionNumber: number;
  title: string;
  classification?: string;
  penalty?: string;
  reason: string;
}

export interface HighlightAnalysisResult {
  sentence: string;
  questions: string[];
  possibleCodes: SuggestedCodeMatch[];
}

export interface CriminalCodeMatchDetail {
  section: CriminalCodeSectionWithMeta;
  matchedTerms: string[];
  reasons: string[];
  score: number;
}

export interface CriminalCodeSearchResult {
  query: string;
  matches: CriminalCodeMatchDetail[];
  semanticMatched: boolean;
}

interface RulePattern {
  sectionNumber: number;
  keywords: string[];
  reason: string;
  question: string;
  weight?: number;
}

const LEGAL_PATTERNS: RulePattern[] = [
  {
    sectionNumber: 32,
    weight: 4,
    keywords: [
      'assault',
      'struck',
      'punched',
      'attacked',
      'unlawful force',
      'violence',
      'physical harm',
      'gunshot',
      'shooting',
      'stab',
      'stabbed',
      'namaril',
      'bumaril',
      'binaril',
      'pinaputukan',
      'barilan',
      'baril',
      'pumatay',
      'pinatay',
      'pagpatay',
      'pumaslang',
      'murder',
      'homicide',
      'killed',
      'sinuntok',
      'suntok',
      'binugbog',
      'bugbog',
      'sinaktan',
      'pananakit',
      'pinalo',
      'nanaksak',
      'sinaksak',
      'saksak',
    ],
    reason:
      'Matches unlawful physical force, shooting, stabbing, battery, or fatal violence against a person.',
    question:
      'What medical, ballistic, video, or eyewitness proof establishes the unlawful use of force and absence of lawful justification?',
  },
  {
    sectionNumber: 35,
    weight: 4,
    keywords: [
      'theft',
      'stole',
      'stolen',
      'robbery',
      'robbed',
      'larceny',
      'appropriated',
      'misappropriated',
      'nagnakaw',
      'ninakaw',
      'magnanakaw',
      'pagnanakaw',
      'nakaw',
      'snatch',
      'snatched',
      'kinuha nang walang paalam',
      'ninakawan',
      'nanloob',
      'loob',
      'holdap',
      'hinoldap',
    ],
    reason: 'Matches unlawful taking or theft of another person’s recognized property or assets.',
    question:
      'Can rightful ownership of the property and intent to permanently deprive the holder be established?',
  },
  {
    sectionNumber: 9,
    weight: 2,
    keywords: [
      'pumatay',
      'pinatay',
      'pagpatay',
      'pumaslang',
      'murder',
      'homicide',
      'killed',
      'namaril',
      'binaril',
      'grave',
      'malubha',
      'severe harm',
    ],
    reason:
      'Classifies offenses involving severe harm, loss of life, or major institutional threats as Grave Offenses.',
    question:
      'Does the severity of harm establish a Minor, Serious, or Grave classification under Section 9?',
  },
  {
    sectionNumber: 23,
    weight: 4,
    keywords: [
      'bribe',
      'bribery',
      'kickback',
      'payoff',
      'consideration',
      'exchange for',
      'improper benefit',
      'solicitation',
      'solicit',
      'suhol',
      'nanuhol',
      'sinuhulan',
      'lagay',
      'naglagay',
      'korapsyon',
      'corruption',
      'binayaran ang opisyal',
    ],
    reason: 'References bribery, payoff, or improper benefit in exchange for an official act.',
    question:
      'What direct or circumstantial evidence proves the official requested or accepted an improper benefit in exchange for an official act?',
  },
  {
    sectionNumber: 24,
    weight: 4,
    keywords: [
      'extort',
      'extortion',
      'demand money',
      'blackmail',
      'coerced payment',
      'kotong',
      'nangotong',
      'kinotongan',
      'holdap',
      'hinoldap',
      'sapilitang kinuha',
      'pangingikil',
      'nangikil',
    ],
    reason:
      'Indicates extortion or unlawful demand for money or property through threats, force, or misuse of authority.',
    question:
      'Did the respondent use threats, intimidation, or official authority to compel an unlawful transfer of property or privilege?',
  },
  {
    sectionNumber: 25,
    weight: 3,
    keywords: [
      'falsif',
      'forged',
      'false record',
      'fabricated document',
      'altered log',
      'alteration',
      'discrepancy',
      'peke',
      'pineke',
      'namemeke',
      'dinaya',
      'pekeng dokumento',
      'pekeng papel',
    ],
    reason: 'Points to creation, alteration, or submission of materially false official records.',
    question:
      'Which specific official record was altered or falsified, and does the audit log prove intent to deceive?',
  },
  {
    sectionNumber: 44,
    weight: 3,
    keywords: [
      'digital',
      'audit trail',
      'manipulat',
      'registry',
      'binago ang log',
      'binura ang record',
      'dinaya ang system',
      'case file',
    ],
    reason: 'Involves manipulation of digital case files, official logs, or government records.',
    question:
      'Have certified digital audit trails and system access logs been preserved to verify unauthorized record manipulation?',
  },
  {
    sectionNumber: 37,
    weight: 4,
    keywords: [
      'unauthorized access',
      'revoked credentials',
      'intrusion',
      'hacked',
      'hack',
      'hinack',
      'breach',
      'restricted system',
      'pumasok nang walang paalam',
      'pumasok sa system',
    ],
    reason: 'Matches unauthorized access to restricted government accounts, records, or systems.',
    question:
      'Were the respondent’s credentials formally revoked prior to the access timestamp, and who controlled the terminal?',
  },
  {
    sectionNumber: 42,
    weight: 3,
    keywords: [
      'official account',
      'credentials',
      'login',
      'password',
      'ginamit ang account',
      'nanghiram ng account',
    ],
    reason: 'Addresses unauthorized use of an official PRRP account or identity.',
    question:
      'Can system logs confirm whether the account was used personally by the respondent without authorization?',
  },
  {
    sectionNumber: 43,
    weight: 4,
    keywords: [
      'impersonat',
      'pretend',
      'posed as',
      'false badge',
      'fake official',
      'nagpanggap',
      'nagkunwari',
      'peke na pulis',
      'fake police',
      'nagpanggap na opisyal',
    ],
    reason:
      'Relates to impersonation of a government official or agency for deception or improper advantage.',
    question:
      'Did the accused knowingly represent themselves as an authorized government official to gain access or advantage?',
  },
  {
    sectionNumber: 19,
    weight: 3,
    keywords: [
      'abuse of authority',
      'retaliat',
      'personal purpose',
      'improper purpose',
      'misused power',
      'power trip',
      'powertrip',
      'nag-abuso',
      'abuso sa posisyon',
      'abusado',
    ],
    reason:
      'Indicates use of official powers for an unauthorized, retaliatory, or improper purpose.',
    question:
      'How did the official’s conduct exceed their lawful mandate, and what improper or retaliatory purpose is shown?',
  },
  {
    sectionNumber: 20,
    weight: 3,
    keywords: [
      'neglect',
      'refused',
      'failed to perform',
      'omission',
      'abandoned duty',
      'dereliction',
      'pabaya',
      'pinabayaan',
      'hindi ginawa ang tungkulin',
    ],
    reason: 'Relates to willful and unjustifiable refusal or failure to perform a material official duty.',
    question:
      'Was there a clear statutory duty imposed on the official, and was the failure to act willful rather than accidental?',
  },
  {
    sectionNumber: 21,
    weight: 3,
    keywords: [
      'unauthorized exercise',
      'without appointment',
      'walang authority',
      'walang karapatan',
      'nag-utos kahit hindi opisyal',
    ],
    reason: 'Covers exercising governmental powers or acting as an official without lawful authority.',
    question:
      'Did the individual hold a valid appointment or written delegation for the governmental power exercised?',
  },
  {
    sectionNumber: 22,
    weight: 3,
    keywords: [
      'misuse',
      'government resource',
      'government property',
      'vehicle',
      'equipment',
      'ginamit ang gamit ng gobyerno',
      'nagnakaw ng pondo',
      'pondo',
    ],
    reason: 'Concerns unauthorized personal or improper use of government property or resources.',
    question:
      'What government property or communication resource was used, and was written authorization ever granted?',
  },
  {
    sectionNumber: 26,
    weight: 3,
    keywords: [
      'disclos',
      'leak',
      'nag-leak',
      'nagkalat',
      'ipinalabas',
      'confidential',
      'classified',
      'protected information',
    ],
    reason: 'Points to unauthorized disclosure of protected government or case information.',
    question:
      'Was the disclosed information protected by law or a confidentiality order, and what operational harm resulted?',
  },
  {
    sectionNumber: 45,
    weight: 3,
    keywords: ['case information', 'confidentiality order', 'leaked case', 'sealed', 'nag-leak ng kaso'],
    reason: 'Specifically addresses unauthorized disclosure of protected case information.',
    question: 'Was a valid confidentiality order in effect at the time the case information was shared?',
  },
  {
    sectionNumber: 27,
    weight: 3,
    keywords: [
      'obstruct',
      'interfered',
      'impeded',
      'blocked investigation',
      'hinder',
      'pinigilan ang imbestigasyon',
      'hinadlangan',
      'nakialam',
    ],
    reason: 'Suggests knowing interference with a lawful investigation, prosecution, or judicial proceeding.',
    question:
      'In what concrete manner did the respondent’s action obstruct or delay the lawful investigation or court proceeding?',
  },
  {
    sectionNumber: 28,
    weight: 4,
    keywords: [
      'tamper',
      'destroyed evidence',
      'conceal',
      'hid evidence',
      'planted',
      'sinira ang ebidensya',
      'tinago ang ebidensya',
      'nagtanim ng ebidensya',
    ],
    reason: 'Matches altering, destroying, concealing, or fabricating evidence.',
    question:
      'Is there a documented chain-of-custody comparison proving the evidence was altered, concealed, or destroyed?',
  },
  {
    sectionNumber: 29,
    weight: 4,
    keywords: [
      'witness',
      'intimidat',
      'silenced',
      'threatened witness',
      'coerced witness',
      'withhold testimony',
      'tinakot ang testigo',
      'testigo',
    ],
    reason: 'Addresses threatening, coercing, or improperly influencing a witness.',
    question:
      'Has the witness executed a sworn statement detailing the threat or coercion attempted against them?',
  },
  {
    sectionNumber: 30,
    weight: 3,
    keywords: [
      'false testimony',
      'perjury',
      'lied under oath',
      'false statement',
      'nagsinungaling sa korte',
      'sinungaling',
    ],
    reason: 'Involves knowingly providing materially false testimony during a formal judicial proceeding.',
    question:
      'Was the allegedly false statement material to the proceeding and made during a formal judicial hearing?',
  },
  {
    sectionNumber: 33,
    weight: 4,
    keywords: [
      'detain',
      'confined',
      'locked',
      'restrained',
      'held against will',
      'unlawful restraint',
      'kidnap',
      'kinidnap',
      'ikinulong',
      'kinulong',
      'bihag',
      'binihag',
    ],
    reason: 'Relates to kidnapping, unlawful detention, or restricting movement without lawful authority.',
    question:
      'What legal authority, if any, did the actor invoke to detain or restrict the complainant’s movement?',
  },
  {
    sectionNumber: 36,
    weight: 4,
    keywords: [
      'fraud',
      'deception',
      'scam',
      'misrepresent',
      'deceived',
      'swindled',
      'nanloko',
      'niloko',
      'panloloko',
      'manloloko',
      'estafa',
      'budol',
      'nabudol',
    ],
    reason: 'Indicates fraud, estafa, or deception used to obtain an unauthorized benefit or cause loss.',
    question:
      'What specific false representation was relied upon by the victim, and what measurable loss occurred?',
  },
  {
    sectionNumber: 38,
    weight: 4,
    keywords: [
      'unlawful arrest',
      'arrest without',
      'no warrant',
      'illegal arrest',
      'false arrest',
      'walang warrant',
      'hinuli nang walang',
      'maling huli',
    ],
    reason: 'Addresses law enforcement arrest conducted without lawful grounds or authority.',
    question:
      'Did probable cause or a valid warrant exist at the exact moment the arresting officer effected the arrest?',
  },
  {
    sectionNumber: 39,
    weight: 3,
    keywords: [
      'excessive force',
      'brutality',
      'disproportionate force',
      'unnecessary force',
      'namaril',
      'binaril',
      'police brutality',
      'sobrang dahas',
    ],
    reason: 'Covers law enforcement use of force (including firearms) beyond what is authorized and necessary.',
    question:
      'Was the level of force proportionate to any active resistance or lethal threat posed by the subject?',
  },
  {
    sectionNumber: 40,
    weight: 4,
    keywords: [
      'custody',
      'custodial',
      'prisoner',
      'detainee',
      'mistreat',
      'torture',
      'tinorture',
      'sinaktan sa kulungan',
      'binugbog sa presinto',
    ],
    reason: 'Addresses mistreatment, torture, coercion, or unlawful punishment of a person in custody.',
    question:
      'Who was the custodial officer on duty, and what safeguards or logs exist for the detainee’s treatment?',
  },
  {
    sectionNumber: 41,
    weight: 3,
    keywords: ['evidence', 'preserve', 'lost exhibit', 'unlogged', 'chain of custody', 'nawala ang ebidensya'],
    reason: 'Relates to negligent or reckless handling or documentation of material evidence.',
    question:
      'Did any gap in evidence preservation cause substantial prejudice to either the prosecution or the defense?',
  },
  {
    sectionNumber: 15,
    weight: 2,
    keywords: [
      'disorderly',
      'disruptive',
      'disturbance',
      'chaos',
      'nanggulo',
      'gulo',
      'nagwala',
      'eskandalo',
    ],
    reason: 'Covers disruptive conduct interfering with public order or lawful government operations.',
    question: 'Did the conduct substantially interfere with public order or normal government operations?',
  },
  {
    sectionNumber: 16,
    weight: 3,
    keywords: [
      'harass',
      'harassment',
      'abusive',
      'stalk',
      'nang-harass',
      'panggigipit',
      'pinagtripan',
      'binully',
    ],
    reason: 'Addresses repeated targeted intimidation, threats, or abusive conduct.',
    question: 'Does the record show repeated, targeted conduct rather than an isolated disagreement?',
  },
  {
    sectionNumber: 17,
    weight: 3,
    keywords: [
      'threat',
      'threatened',
      'warned',
      'banta',
      'binantaan',
      'pinagbantaan',
      'pananakot',
      'tinakot',
      'papatayin',
      'babarilin',
    ],
    reason: 'Relates to knowingly communicating a credible threat of unlawful harm or death.',
    question:
      'Was the communicated threat credible and specific enough to place a reasonable person in fear of unlawful harm?',
  },
  {
    sectionNumber: 18,
    weight: 3,
    keywords: [
      'obstructed operation',
      'disrupted operation',
      'interference',
      'nagambala',
      'sinira ang operasyon',
    ],
    reason: 'Concerns intentional disruption or obstruction of a lawful government operation.',
    question: 'Which lawful government operation was disrupted, and did the actor lack authorization?',
  },
  {
    sectionNumber: 10,
    weight: 2,
    keywords: ['attempt', 'attempted', 'nagtangka', 'sinubukan', 'muntik'],
    reason: 'Addresses attempted offenses where substantial steps were taken toward committing a crime.',
    question: 'Did the accused take substantial, intentional steps toward completing the offense?',
  },
  {
    sectionNumber: 11,
    weight: 2,
    keywords: ['conspiracy', 'conspired', 'kuntsaba', 'sabwatan', 'nagsabwatan'],
    reason: 'Addresses conspiracy or agreement between two or more persons to commit an offense.',
    question: 'Is there proof of a mutual agreement between two or more persons to commit the offense?',
  },
  {
    sectionNumber: 12,
    weight: 2,
    keywords: ['participat', 'kasabwat', 'tumulong', 'accomplice', 'tinulungan'],
    reason: 'Addresses knowing assistance, direction, or participation in an offense.',
    question: 'What was each participant’s individual degree of assistance or direction in the offense?',
  },
  {
    sectionNumber: 47,
    weight: 2,
    keywords: ['accomplice', 'kasabwat', 'tumulong'],
    reason: 'Governs liability of an accomplice who knowingly and intentionally assists an offense.',
    question: 'Did the accomplice know of the principal offender’s unlawful purpose when rendering aid?',
  },
];

function findMatchedTerms(lowerQuery: string, keywords: string[]): string[] {
  const hits: string[] = [];
  for (const kw of keywords) {
    if (lowerQuery.includes(kw)) {
      hits.push(kw);
    }
  }
  return hits;
}

export function searchCriminalCode(rawQuery: string): CriminalCodeSearchResult {
  const query = rawQuery.trim();
  if (!query) {
    return {
      query: '',
      matches: ALL_CRIMINAL_CODE_SECTIONS.map((section) => ({
        section,
        matchedTerms: [],
        reasons: [],
        score: 0,
      })),
      semanticMatched: false,
    };
  }

  const lower = query.toLowerCase();
  const scoreMap = new Map<
    number,
    {
      section: CriminalCodeSectionWithMeta;
      matchedTerms: Set<string>;
      reasons: Set<string>;
      score: number;
    }
  >();

  const ensureEntry = (section: CriminalCodeSectionWithMeta) => {
    let entry = scoreMap.get(section.sectionNumber);
    if (!entry) {
      entry = {
        section,
        matchedTerms: new Set<string>(),
        reasons: new Set<string>(),
        score: 0,
      };
      scoreMap.set(section.sectionNumber, entry);
    }
    return entry;
  };

  let semanticMatched = false;

  // 1. Direct section/article number match (e.g., "35", "sec 35", "section 32", "article 23")
  const numMatches = lower.match(/\b(?:sec(?:tion)?|art(?:icle)?|#)?\s*(\d{1,2})\b/g);
  if (numMatches) {
    for (const token of numMatches) {
      const digits = token.match(/\d{1,2}/)?.[0];
      if (!digits) continue;
      const num = Number(digits);
      const sec = ALL_CRIMINAL_CODE_SECTIONS.find((s) => s.sectionNumber === num);
      if (sec) {
        const entry = ensureEntry(sec);
        entry.matchedTerms.add(`Section ${sec.sectionNumber}`);
        entry.reasons.add(`Direct match for Section ${sec.sectionNumber} (${sec.title}).`);
        entry.score += 10;
      }
    }
  }

  // 2. Semantic Tagalog / Taglish / English crime pattern matching
  for (const rule of LEGAL_PATTERNS) {
    const hits = findMatchedTerms(lower, rule.keywords);
    if (hits.length > 0) {
      const sec = ALL_CRIMINAL_CODE_SECTIONS.find(
        (s) => s.sectionNumber === rule.sectionNumber
      );
      if (sec) {
        semanticMatched = true;
        const entry = ensureEntry(sec);
        hits.forEach((h) => entry.matchedTerms.add(h));
        entry.reasons.add(rule.reason);
        entry.score += (rule.weight ?? 2) + hits.length;
      }
    }
  }

  // 3. Direct English text search on title, body, penalty, and book/title names
  const words = lower
    .split(/[\s,.;:!?/]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3);

  for (const sec of ALL_CRIMINAL_CODE_SECTIONS) {
    const haystack = [
      `section ${sec.sectionNumber}`,
      sec.title,
      sec.bookNumber,
      sec.bookName,
      sec.titleName,
      ...sec.body,
      sec.penalty || '',
    ]
      .join(' ')
      .toLowerCase();

    if (haystack.includes(lower)) {
      const entry = ensureEntry(sec);
      entry.matchedTerms.add(query);
      entry.reasons.add('Exact phrase found in statutory text.');
      entry.score += 6;
    } else if (words.length > 1) {
      const matchedWords = words.filter((w) => haystack.includes(w));
      if (matchedWords.length > 0) {
        const entry = ensureEntry(sec);
        matchedWords.forEach((w) => entry.matchedTerms.add(w));
        entry.reasons.add(`Matched statutory terms: ${matchedWords.join(', ')}.`);
        entry.score += matchedWords.length;
      }
    }
  }

  const matches: CriminalCodeMatchDetail[] = Array.from(scoreMap.values())
    .map((entry) => ({
      section: entry.section,
      matchedTerms: Array.from(entry.matchedTerms),
      reasons: Array.from(entry.reasons),
      score: entry.score,
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.section.sectionNumber - b.section.sectionNumber;
    });

  return {
    query,
    matches,
    semanticMatched,
  };
}

export function filterCasesByQuery(cases: CaseRecord[], rawQuery: string): CaseRecord[] {
  const query = rawQuery.trim();
  if (!query) return cases;

  const lower = query.toLowerCase();
  const words = lower.split(/[\s,.;:!?/]+/).filter((w) => w.length > 0);
  const codeMatches = searchCriminalCode(query).matches;
  const matchedSectionLabels = new Set(
    codeMatches.map((m) => `section ${m.section.sectionNumber}`)
  );

  return cases.filter((c) => {
    const searchable = [
      c.docketNumber,
      c.title,
      c.complainant || '',
      c.respondent,
      c.cidgOfficerName,
      c.cidgOfficerId,
      c.cidgPaperTitle,
      c.cidgReportBody,
      c.evidenceSummary,
      c.incidentLocation,
      c.incidentDate,
      c.stage,
      c.rtcPaperTitle || '',
      c.rtcResolutionNotes || '',
      c.scRulingTitle || '',
      c.scRulingBody || '',
      ...c.citedSections,
    ]
      .join(' ')
      .toLowerCase();

    if (searchable.includes(lower)) return true;
    if (words.length > 0 && words.every((w) => searchable.includes(w))) return true;

    // Also match cases whose cited Criminal Code sections or narrative match semantic crime words (e.g. namaril, nagnakaw, pumatay)
    if (
      matchedSectionLabels.size > 0 &&
      c.citedSections.some((sec) => matchedSectionLabels.has(sec.toLowerCase()))
    ) {
      return true;
    }

    return false;
  });
}

export function generateCaseReviewQuestions(caseRecord: CaseRecord): string[] {
  const questions: string[] = [
    `Under Section 5 (Presumption of Innocence) and Section 53 (No Automatic Guilt), does "${caseRecord.cidgPaperTitle}" establish factual proof beyond mere accusation?`,
    `Are all elements of the cited provisions (${
      caseRecord.citedSections.length > 0 ? caseRecord.citedSections.join(', ') : 'General Offenses'
    }) supported by the preserved evidence: "${caseRecord.evidenceSummary}"?`,
    `Under Section 6 (Individual Criminal Responsibility), does the record isolate ${caseRecord.respondent}'s personal participation and intent (or negligence)?`,
    `Do any Aggravating Circumstances under Section 13 (such as abuse of public office or obstruction) or Mitigating Circumstances under Section 14 apply before determining disposition or elevation?`,
  ];

  if (caseRecord.dojEndorsementNotes) {
    questions.push(
      `Does the DOJ Prosecutorial Endorsement sufficiently address probable cause and jurisdiction for trial before the Regional Trial Court?`
    );
  } else {
    questions.push(
      `Should this matter proceed to trial judgment at the Regional Trial Court, be remanded to CIDG for supplemental evidence, or be elevated to the Supreme Court?`
    );
  }

  return questions;
}

export function analyzeHighlightedSentence(
  rawSentence: string,
  caseRecord: CaseRecord
): HighlightAnalysisResult {
  const sentence = rawSentence.trim();
  const lower = sentence.toLowerCase();

  const matchedCodes: SuggestedCodeMatch[] = [];
  const matchedQuestions: string[] = [];

  for (const rule of LEGAL_PATTERNS) {
    const hit = rule.keywords.some((kw) => lower.includes(kw));
    if (hit) {
      const sec = ALL_CRIMINAL_CODE_SECTIONS.find(
        (s) => s.sectionNumber === rule.sectionNumber
      );
      if (sec && !matchedCodes.some((m) => m.sectionNumber === sec.sectionNumber)) {
        matchedCodes.push({
          sectionNumber: sec.sectionNumber,
          title: sec.title,
          classification: sec.classification,
          penalty: sec.penalty,
          reason: rule.reason,
        });
        matchedQuestions.push(rule.question);
      }
    }
  }

  // Also cross-reference any cited sections already attached to the case if relevant or as fallback
  if (matchedCodes.length === 0) {
    for (const cited of caseRecord.citedSections) {
      const numMatch = cited.match(/\d+/);
      if (numMatch) {
        const secNum = Number(numMatch[0]);
        const sec = ALL_CRIMINAL_CODE_SECTIONS.find((s) => s.sectionNumber === secNum);
        if (sec) {
          matchedCodes.push({
            sectionNumber: sec.sectionNumber,
            title: sec.title,
            classification: sec.classification,
            penalty: sec.penalty,
            reason: 'Cited in the CIDG filing and potentially implicated by this factual allegation.',
          });
        }
      }
    }
  }

  // Fallback to foundational evidentiary & liability sections if text is general
  if (matchedCodes.length === 0) {
    const sec6 = ALL_CRIMINAL_CODE_SECTIONS.find((s) => s.sectionNumber === 6);
    const sec53 = ALL_CRIMINAL_CODE_SECTIONS.find((s) => s.sectionNumber === 53);
    if (sec6) {
      matchedCodes.push({
        sectionNumber: sec6.sectionNumber,
        title: sec6.title,
        reason: 'Establishes individual criminal responsibility and required intent or negligence.',
      });
    }
    if (sec53) {
      matchedCodes.push({
        sectionNumber: sec53.sectionNumber,
        title: sec53.title,
        reason: 'Clarifies that investigative statements alone do not automatically establish guilt.',
      });
    }
  }

  // Always ensure at least 3 sharp judicial questions tailored to the highlighted sentence
  const snippet = sentence.length > 90 ? `${sentence.slice(0, 87)}...` : sentence;
  const fallbackQuestions = [
    `What corroborating exhibit or sworn witness testimony independently verifies the allegation: "${snippet}"?`,
    `Does this statement establish intentional conduct, accomplice participation (Sec. 47), or absence of criminal intent (Sec. 49)?`,
    `Are there any due-process or evidentiary admissibility issues under the PRRP Rules of Evidence regarding this fact?`,
  ];

  const uniqueQuestions = Array.from(new Set([...matchedQuestions, ...fallbackQuestions])).slice(0, 4);

  return {
    sentence,
    questions: uniqueQuestions,
    possibleCodes: matchedCodes.slice(0, 5),
  };
}
