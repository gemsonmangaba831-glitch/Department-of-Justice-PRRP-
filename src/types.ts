export type UserRole =
  | 'ADMIN'
  | 'CIDG'
  | 'RTC'
  | 'SUPREME_COURT'
  | 'DOJ'
  | 'CITIZEN';

export type CaseStage =
  | 'SUBMITTED_TO_DOJ'
  | 'FILED_AT_RTC'
  | 'RTC_REMANDED_TO_CIDG'
  | 'ELEVATED_TO_SUPREME_COURT'
  | 'SC_FINAL_RULING'
  | 'RTC_CLOSED';

export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
  badgeId: string;
  role: UserRole;
  department: string;
  discordHandle: string;
  email?: string;
  createdAt: string;
}

export type SecurityIncidentCategory =
  | 'HACK_ATTEMPT'
  | 'RAID_FLOOD'
  | 'SPAM_ABUSE'
  | 'BRUTE_FORCE'
  | 'MANUAL_BAN';

export interface BannedDeviceRecord {
  id: string;
  deviceId: string;
  deviceFingerprint: string;
  ipAddress: string;
  reason: string;
  category: SecurityIncidentCategory;
  lastAttemptedUsername?: string;
  userAgent?: string;
  bannedAt: string;
  active: boolean;
  emailedToOwner: boolean;
}

export interface SecurityIncidentRecord {
  id: string;
  category: SecurityIncidentCategory;
  severity: 'HIGH' | 'CRITICAL';
  summary: string;
  route: string;
  deviceId: string;
  deviceFingerprint: string;
  ipAddress: string;
  attemptedUsername?: string;
  autoBanned: boolean;
  emailedToOwner: boolean;
  createdAt: string;
}

export interface SecurityOverviewResponse {
  ownerEmail: string;
  bannedDevices: BannedDeviceRecord[];
  incidents: SecurityIncidentRecord[];
  pendingAlertCount: number;
}

export interface CaseTimelineEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: UserRole;
  agency: string;
  action: string;
  paperTitle: string;
  notes: string;
}

export interface EvidenceItem {
  id: string;
  exhibit: string;
  description: string;
  purpose: string;
}

export interface RtcOrderFormat {
  countryLine?: string;
  regionLine?: string;
  courtNameLine?: string;
  circuitLine?: string;
  branchLine?: string;
  contactLine?: string;
  representedByLine?: string;
  documentHeading?: string;
  introParagraph?: string;
  forChargeText?: string;
}

export interface CaseRecord {
  id: string;
  docketNumber: string;
  title: string;
  complainant?: string;
  respondent: string;
  incidentDate: string;
  incidentLocation: string;
  citedSections: string[];
  cidgOfficerName: string;
  cidgOfficerId: string;
  cidgPaperTitle: string;
  cidgReportBody: string;
  evidenceSummary: string;
  evidenceItems?: EvidenceItem[];
  initialDestination: 'RTC' | 'DOJ';
  stage: CaseStage;
  dojEndorsementNotes?: string;
  dojProsecutorName?: string;
  rtcJudgeName?: string;
  rtcJudgeTitle?: string;
  rtcPaperTitle?: string;
  rtcResolutionNotes?: string;
  rtcSigned?: boolean;
  rtcSignatureRotation?: number;
  rtcOrderFormat?: RtcOrderFormat;
  scJusticeName?: string;
  scRulingTitle?: string;
  scRulingBody?: string;
  createdAt: string;
  updatedAt: string;
  timeline: CaseTimelineEntry[];
}

export interface DiscordInquiry {
  id: string;
  senderUsername: string;
  senderDisplayName: string;
  senderDiscord: string;
  recipientOfficialId: string;
  recipientName: string;
  subject: string;
  message: string;
  createdAt: string;
}

export type RtcOrderType =
  | 'INFORMATION'
  | 'WARRANT_OF_ARREST'
  | 'SEARCH_WARRANT'
  | 'COURT_CALENDAR';

export interface CourtCalendarRow {
  id: string;
  rowNumber: string;
  criminalCaseNo: string;
  caseTitle: string;
  forCharge: string;
  prosecutorName: string;
  prosecutorRole: string;
  defenseName: string;
  defenseRole: string;
  proceedingsType: string;
  scheduleText: string;
}

export interface RtcOrderDocument {
  id: string;
  orderType: RtcOrderType;
  documentTitle: string;
  countryLine: string;
  departmentLine: string;
  regionLine: string;
  caseNumber: string;
  plaintiff: string;
  accusedOrRespondent: string;
  violationFor: string;
  // INFORMATION specific fields
  undersignedPosition?: string;
  incidentDate?: string;
  incidentAddress?: string;
  crimeDetails?: string;
  bailRecommended?: string;
  // WARRANT OF ARREST specific fields
  arrestName?: string;
  arrestAddress?: string;
  crimesList?: string;
  bailStatus?: string;
  // Shared issuance date (Information & Warrant of Arrest)
  issuanceDate?: string;
  // SEARCH WARRANT specific fields
  applicantName?: string;
  witnessName?: string;
  violationStatute?: string;
  possessionItems?: string;
  searchLocation?: string;
  // COURT CALENDAR specific fields
  presidingJudgeHeader?: string;
  presidingJudgeSubtitle?: string;
  calendarDateTime?: string;
  calendarRows?: CourtCalendarRow[];
  // Signature block (editable by RTC / ADMIN)
  signed: boolean;
  signatureRotation: number;
  signerName: string;
  signerTitle: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type DesktopAppId =
  | 'doj'
  | 'cidg'
  | 'rtc'
  | 'rtc_order'
  | 'supreme_court';

export type DojPage =
  | 'home'
  | 'chain_of_command'
  | 'constitution'
  | 'about'
  | 'contact'
  | 'case_record'
  | 'account_manager'
  | 'settings';
