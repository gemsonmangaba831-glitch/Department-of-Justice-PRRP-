import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import type {
  BannedDeviceRecord,
  CaseRecord,
  CaseStage,
  CourtCalendarRow,
  DiscordInquiry,
  PublicUser,
  RtcOrderDocument,
  RtcOrderType,
  SecurityIncidentCategory,
  SecurityIncidentRecord,
  UserRole,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'prrp-db.json');

// Security Owner email bound to the Security Shield console
const SECURITY_OWNER_EMAIL = (
  process.env.SECURITY_OWNER_EMAIL || 'gemsonmangaba831@gmail.com'
)
  .trim()
  .toLowerCase();

// Session signing secret: read from environment or fall back to secure ephemeral secret
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface StoredUser extends PublicUser {
  passwordSalt: string;
  passwordHash: string;
  createdFromDeviceFp?: string;
}

interface SecurityState {
  bannedDevices: BannedDeviceRecord[];
  incidents: SecurityIncidentRecord[];
}

interface DatabaseSchema {
  users: StoredUser[];
  cases: CaseRecord[];
  inquiries: DiscordInquiry[];
  rtcOrders: RtcOrderDocument[];
  security: SecurityState;
}

interface TokenPayload {
  sub: string;
  role: UserRole;
  exp: number;
  ownerVerified?: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: StoredUser;
  authOwnerVerified?: boolean;
}

const VALID_ROLES: UserRole[] = [
  'ADMIN',
  'CIDG',
  'RTC',
  'SUPREME_COURT',
  'DOJ',
  'CITIZEN',
];

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

interface OfficialCredentialSpec {
  username: 'doj#prrp' | 'rtc#prrp' | 'cidg#prrp';
  displayName: string;
  badgeId: string;
  discordHandle: string;
  defaultRole: UserRole;
  allowedRoles: UserRole[];
  envPasswordKey: 'DOJ_SC_PASSWORD' | 'RTC_PASSWORD' | 'CIDG_PASSWORD';
  salt: string;
  hash: string;
}

const OFFICIAL_CREDENTIAL_SPECS: OfficialCredentialSpec[] = [
  {
    username: 'doj#prrp',
    displayName: 'Sec. Isko Moreno',
    badgeId: 'DOJ-SC-001',
    discordHandle: '@isko.moreno.prrp',
    defaultRole: 'DOJ',
    allowedRoles: ['DOJ', 'SUPREME_COURT'],
    envPasswordKey: 'DOJ_SC_PASSWORD',
    salt: '6ae9489c79bfd1d0ae4e57cfa5361601',
    hash: '34b1f8e1c4759462a03191d8b0e5db277142a02c537b9c8f10845ccd3ae84ac191eea92675171b22d33f13062df066fde3d5ccad8add492d1257f04f5e1162f6',
  },
  {
    username: 'rtc#prrp',
    displayName: 'PJ Gems Defensor',
    badgeId: 'RTC-NCR-001',
    discordHandle: '@pj.gems.defensor.prrp',
    defaultRole: 'RTC',
    allowedRoles: ['RTC'],
    envPasswordKey: 'RTC_PASSWORD',
    salt: '500970b1e050cb88f7a12d8eccbdf6f4',
    hash: 'ecfcf308fa02e59607a86009020a1b9698ce522e761ee236b2938632367add21c433bf66ce2d1b2b898d0f22a0a70cba6668bf43f888867ea729d30b03cfe96a',
  },
  {
    username: 'cidg#prrp',
    displayName: 'CIDG Command Officer',
    badgeId: 'CIDG-001',
    discordHandle: '@cidg.prrp',
    defaultRole: 'CIDG',
    allowedRoles: ['CIDG'],
    envPasswordKey: 'CIDG_PASSWORD',
    salt: '3a98a906938c6da90359f8eb5a5ba61e',
    hash: '4a086d6a972881c4fba42dacccc4a79d8cfe57b62dcd68d371767858626a11baa6281d879d7dd6cf544eeabbfedaa2412e31f636a8a52b39d3c85b1f7e2b9ec0',
  },
];

const RESERVED_OFFICIAL_USERNAMES = new Set<string>(
  OFFICIAL_CREDENTIAL_SPECS.map((spec) => spec.username)
);

const DEPRECATED_DEMO_USERNAMES = new Set<string>([
  'doj_#2026',
  'cidg_#143',
  'rtc_#0345',
  'cidg_officer',
  'rtc_judge',
  'sc_justice',
  'doj_prosecutor',
]);

function getOfficialSpec(normalizedUsername: string): OfficialCredentialSpec | undefined {
  return OFFICIAL_CREDENTIAL_SPECS.find((s) => s.username === normalizedUsername);
}

function verifyOfficialPassword(spec: OfficialCredentialSpec, candidatePassword: string): boolean {
  const envOverride = process.env[spec.envPasswordKey]?.trim();
  if (envOverride) {
    const a = Buffer.from(candidatePassword, 'utf8');
    const b = Buffer.from(envOverride, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  return verifyPassword(candidatePassword, spec.salt, spec.hash);
}

function isUsernameAllowedForRole(normalizedUsername: string, role: UserRole): boolean {
  if (role === 'CITIZEN') return !RESERVED_OFFICIAL_USERNAMES.has(normalizedUsername);
  if (role === 'ADMIN') return normalizedUsername === 'admin';
  const spec = getOfficialSpec(normalizedUsername);
  return Boolean(spec && spec.allowedRoles.includes(role));
}

function signToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    badgeId: user.badgeId,
    role: user.role,
    department: user.department,
    discordHandle: user.discordHandle,
    email: user.email,
    createdAt: user.createdAt,
  };
}

function getDepartmentLabel(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return 'DOJ Systems & Executive Administration';
    case 'CIDG':
      return 'Criminal Investigation and Detection Group (CIDG)';
    case 'RTC':
      return 'Regional Trial Court (RTC)';
    case 'SUPREME_COURT':
      return 'Supreme Court of the Republic of PRRP';
    case 'DOJ':
      return 'Department of Justice — National Prosecution Service';
    default:
      return 'Public Citizen Portal';
  }
}

function createInitialCases(): CaseRecord[] {
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 86400000 * 5).toISOString();
  const mid = new Date(Date.now() - 86400000 * 2).toISOString();

  return [
    {
      id: 'case-seed-001',
      docketNumber: 'PRRP-2026-0104',
      title: 'People of PRRP vs. Former Customs Liaison Officer D. Morales',
      respondent: 'D. Morales (Bureau Liaison)',
      incidentDate: '2026-11-18',
      incidentLocation: 'Manila Port District, PRRP',
      citedSections: ['Section 23', 'Section 25', 'Section 44'],
      cidgOfficerName: 'Dir. K. Bautista',
      cidgOfficerId: 'CIDG-001',
      cidgPaperTitle: 'CIDG Final Investigative Report No. 2026-104 (Bribery & Record Manipulation)',
      cidgReportBody:
        'Following a verified audit and sworn witness depositions, CIDG investigators documented unauthorized alteration of clearance logs and solicitation of improper consideration in exchange for expedited cargo release.',
      evidenceSummary:
        'Certified audit trail logs (Exhibits A-1 to A-4), sworn affidavit of two port inspectors, and timestamped registry discrepancy report.',
      initialDestination: 'RTC',
      stage: 'ELEVATED_TO_SUPREME_COURT',
      rtcJudgeName: 'PJ Gems Defensor',
      rtcPaperTitle: 'RTC Order of Elevation & Certified Trial Record (Branch IV)',
      rtcResolutionNotes:
        'Regional Trial Court finds probable cause and questions of constitutional public trust under Book III Title V. Certified trial record elevated to the Supreme Court En Banc for appellate review.',
      createdAt: earlier,
      updatedAt: mid,
      timeline: [
        {
          id: 'tl-1',
          timestamp: earlier,
          actorName: 'Dir. K. Bautista',
          actorRole: 'CIDG',
          agency: 'CIDG',
          action: 'Submitted Investigative Report to Regional Trial Court',
          paperTitle: 'CIDG Final Investigative Report No. 2026-104',
          notes: 'Filed directly at RTC docket per anti-bypassing judicial procedure.',
        },
        {
          id: 'tl-2',
          timestamp: mid,
          actorName: 'PJ Gems Defensor',
          actorRole: 'RTC',
          agency: 'Regional Trial Court',
          action: 'Elevated Case Paper to Supreme Court',
          paperTitle: 'RTC Order of Elevation & Certified Trial Record (Branch IV)',
          notes: 'Elevated after RTC preliminary & trial review for Supreme Court disposition.',
        },
      ],
    },
    {
      id: 'case-seed-002',
      docketNumber: 'PRRP-2026-0112',
      title: 'In Re: Unauthorized Access to Municipal Registry Terminal',
      respondent: 'J. Corpuz (External Contractor)',
      incidentDate: '2026-11-26',
      incidentLocation: 'Quezon Civic Hall, PRRP',
      citedSections: ['Section 37', 'Section 42'],
      cidgOfficerName: 'Agent L. Soriano',
      cidgOfficerId: 'CIDG-014',
      cidgPaperTitle: 'CIDG Case Brief No. 2026-112 (Digital Platform Intrusion)',
      cidgReportBody:
        'Respondent accessed a restricted government terminal using revoked credentials after contract termination. Evidence preserved in accordance with Section 41.',
      evidenceSummary:
        'Terminal access ledger, badge entry timestamps, and IT security verification memo.',
      initialDestination: 'RTC',
      stage: 'FILED_AT_RTC',
      createdAt: mid,
      updatedAt: now,
      timeline: [
        {
          id: 'tl-3',
          timestamp: mid,
          actorName: 'Agent L. Soriano',
          actorRole: 'CIDG',
          agency: 'CIDG',
          action: 'Submitted Investigative Paper to Regional Trial Court',
          paperTitle: 'CIDG Case Brief No. 2026-112 (Digital Platform Intrusion)',
          notes: 'Awaiting Regional Trial Court judicial action or elevation.',
        },
      ],
    },
  ];
}

function createInitialRtcOrders(): RtcOrderDocument[] {
  const now = new Date().toISOString();
  const earlier = new Date(Date.now() - 86400000).toISOString();

  return [
    {
      id: 'order-seed-calendar-001',
      orderType: 'COURT_CALENDAR',
      documentTitle: 'Court Calendar — 05 December 2026',
      countryLine: 'Philippine Republic Roleplay',
      departmentLine: 'Department of Justice',
      regionLine: 'National Capital Judicial Region',
      caseNumber: '26-0002-1',
      plaintiff: 'People of the Republic of PRRP',
      accusedOrRespondent: 'DON PABLO',
      violationFor:
        'Participation in the Planning, Distribution of the Robbed Money, Possession of a Firearm, Prior Knowledge and Participation',
      presidingJudgeHeader: 'HON. GEMS DEFENSOR',
      presidingJudgeSubtitle: 'Presiding Judge',
      calendarDateTime: '05 December 2026, Sunday, 10:30 PM',
      calendarRows: [
        {
          id: 'cal-row-1',
          rowNumber: '1',
          criminalCaseNo: 'Criminal Case No.: 26-0002-1',
          caseTitle: 'PP vs. DON PABLO',
          forCharge:
            'Participation in the Planning, Distribution of the Robbed Money, Possession of a Firearm, Prior Knowledge and Participation',
          prosecutorName: 'Atty. Azrael Mondragon',
          prosecutorRole: 'Prosecutor',
          defenseName: 'N/A',
          defenseRole: 'For the accused',
          proceedingsType: 'Pre-Trial',
          scheduleText: 'December 06, 2026 — 8:00 PM',
        },
      ],
      signed: false,
      signatureRotation: 0,
      signerName: 'HON. GEMS DEFENSOR',
      signerTitle: 'Presiding Judge',
      createdBy: 'PJ Gems Defensor',
      createdAt: earlier,
      updatedAt: now,
    },
    {
      id: 'order-seed-warrant-001',
      orderType: 'WARRANT_OF_ARREST',
      documentTitle: 'Warrant of Arrest — Criminal Case No. 26-0000-0',
      countryLine: 'Philippine Republic Roleplay',
      departmentLine: 'Department of Justice',
      regionLine: 'National Capital Judicial Region',
      caseNumber: '26-0000-0',
      plaintiff: 'People of the Republic of PRRP',
      accusedOrRespondent: 'D. Morales',
      violationFor: 'Bribery & Official Record Manipulation',
      arrestName: 'D. MORALES',
      arrestAddress: 'Manila Port District, Metro Manila',
      crimesList: 'Bribery and Falsification of Official Clearance Logs',
      bailStatus: 'NO BAIL',
      issuanceDate: '05 December 2026',
      signed: true,
      signatureRotation: 0,
      signerName: 'PJ Gems Defensor',
      signerTitle: 'Judge',
      createdBy: 'PJ Gems Defensor',
      createdAt: earlier,
      updatedAt: earlier,
    },
  ];
}

function syncOfficialPolicies(db: DatabaseSchema): boolean {
  let changed = false;
  const now = new Date().toISOString();

  // Remove deprecated demo official accounts so old credentials cannot hold restricted roles
  const filteredUsers = db.users.filter((u) => !DEPRECATED_DEMO_USERNAMES.has(u.username));
  if (filteredUsers.length !== db.users.length) {
    db.users = filteredUsers;
    changed = true;
  }

  // Ensure every non-official, non-admin account cannot hold restricted agency roles
  for (const user of db.users) {
    if (!isUsernameAllowedForRole(user.username, user.role)) {
      user.role = 'CITIZEN';
      user.department = getDepartmentLabel('CITIZEN');
      changed = true;
    }
  }

  // Ensure the 3 authorized official accounts exist with up-to-date salted scrypt hashes
  for (const spec of OFFICIAL_CREDENTIAL_SPECS) {
    const envOverride = process.env[spec.envPasswordKey]?.trim();
    const effectiveCreds = envOverride
      ? hashPassword(envOverride)
      : { salt: spec.salt, hash: spec.hash };

    const existing = db.users.find((u) => u.username === spec.username);
    if (!existing) {
      db.users.push({
        id: `usr-${crypto.randomUUID()}`,
        username: spec.username,
        displayName: spec.displayName,
        badgeId: spec.badgeId,
        role: spec.defaultRole,
        department: getDepartmentLabel(spec.defaultRole),
        discordHandle: spec.discordHandle,
        createdAt: now,
        passwordSalt: effectiveCreds.salt,
        passwordHash: effectiveCreds.hash,
      });
      changed = true;
    } else {
      if (!spec.allowedRoles.includes(existing.role)) {
        existing.role = spec.defaultRole;
        existing.department = getDepartmentLabel(spec.defaultRole);
        changed = true;
      }
      if (
        existing.passwordSalt !== effectiveCreds.salt ||
        existing.passwordHash !== effectiveCreds.hash
      ) {
        existing.passwordSalt = effectiveCreds.salt;
        existing.passwordHash = effectiveCreds.hash;
        changed = true;
      }
    }
  }

  return changed;
}

function ensureDatabase(): DatabaseSchema {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  let db: DatabaseSchema;
  let shouldSave = false;
  if (!fs.existsSync(DB_PATH)) {
    db = {
      users: [],
      cases: createInitialCases(),
      inquiries: [],
      rtcOrders: createInitialRtcOrders(),
      security: {
        bannedDevices: [],
        incidents: [],
      },
    };
    shouldSave = true;
  } else {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      const hasOrdersArray = Array.isArray(parsed.rtcOrders);
      const hasSecurityObj =
        parsed.security &&
        Array.isArray(parsed.security.bannedDevices) &&
        Array.isArray(parsed.security.incidents);
      db = {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        cases: Array.isArray(parsed.cases) ? parsed.cases : createInitialCases(),
        inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
        rtcOrders: hasOrdersArray ? parsed.rtcOrders! : createInitialRtcOrders(),
        security: hasSecurityObj
          ? {
              bannedDevices: parsed.security!.bannedDevices,
              incidents: parsed.security!.incidents,
            }
          : {
              bannedDevices: [],
              incidents: [],
            },
      };
      if (!hasOrdersArray || !hasSecurityObj) {
        shouldSave = true;
      }
    } catch {
      db = {
        users: [],
        cases: createInitialCases(),
        inquiries: [],
        rtcOrders: createInitialRtcOrders(),
        security: {
          bannedDevices: [],
          incidents: [],
        },
      };
      shouldSave = true;
    }
  }

  if (syncOfficialPolicies(db)) {
    shouldSave = true;
  }
  if (shouldSave) {
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  }
  return db;
}

function saveDatabase(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

// ---------- ANTI-HACK / ANTI-RAID / ANTI-SPAM & DEVICE-BAN ENGINE ----------
interface ClientDeviceInfo {
  deviceId: string;
  deviceFingerprint: string;
  ipAddress: string;
  userAgent: string;
  trackingKey: string;
}

function isLoopbackIp(ip: string): boolean {
  return !ip || ip === '127.0.0.1' || ip === '::1' || ip === 'unknown';
}

function normalizeClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const raw = Array.isArray(xff)
    ? xff[0]
    : typeof xff === 'string'
    ? xff.split(',')[0]
    : req.ip || req.socket.remoteAddress || 'unknown';
  return raw.trim().replace(/^::ffff:/i, '').slice(0, 80) || 'unknown';
}

function sanitizeHeaderToken(raw: unknown, maxLen = 128): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/[^a-zA-Z0-9._:-]/g, '').slice(0, maxLen);
}

function extractClientDevice(req: Request): ClientDeviceInfo {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const ipAddress = normalizeClientIp(req);
  const userAgent =
    typeof req.headers['user-agent'] === 'string'
      ? req.headers['user-agent'].trim().slice(0, 220)
      : 'Unknown UA';
  const acceptLang =
    typeof req.headers['accept-language'] === 'string'
      ? req.headers['accept-language'].trim().slice(0, 80)
      : '';

  const rawDeviceId =
    sanitizeHeaderToken(req.headers['x-prrp-device-id'], 96) ||
    sanitizeHeaderToken(body.deviceId, 96);
  const rawFp =
    sanitizeHeaderToken(req.headers['x-prrp-device-fp'], 128) ||
    sanitizeHeaderToken(body.deviceFingerprint, 128);

  const serverFallbackFp = crypto
    .createHash('sha256')
    .update(`${ipAddress}|${userAgent}|${acceptLang}`)
    .digest('hex')
    .slice(0, 40);

  const deviceId = rawDeviceId || `env-${serverFallbackFp.slice(0, 16)}`;
  const deviceFingerprint = rawFp || serverFallbackFp;
  const trackingKey = deviceFingerprint || deviceId || ipAddress;

  return {
    deviceId,
    deviceFingerprint,
    ipAddress,
    userAgent,
    trackingKey,
  };
}

function findMatchingActiveBan(
  db: DatabaseSchema,
  device: ClientDeviceInfo
): BannedDeviceRecord | undefined {
  return db.security.bannedDevices.find((ban) => {
    if (!ban.active) return false;
    if (ban.deviceId && device.deviceId && ban.deviceId === device.deviceId) return true;
    if (
      ban.deviceFingerprint &&
      device.deviceFingerprint &&
      ban.deviceFingerprint === device.deviceFingerprint
    ) {
      return true;
    }
    if (
      ban.ipAddress &&
      device.ipAddress &&
      !isLoopbackIp(device.ipAddress) &&
      ban.ipAddress === device.ipAddress
    ) {
      return true;
    }
    return false;
  });
}

function isSafeWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function notifySecurityWebhook(
  incident: SecurityIncidentRecord,
  ban?: BannedDeviceRecord
): Promise<void> {
  const webhookUrl = process.env.SECURITY_WEBHOOK_URL?.trim();
  if (!webhookUrl || !isSafeWebhookUrl(webhookUrl)) return;
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ownerEmail: SECURITY_OWNER_EMAIL,
        event: 'PRRP_SECURITY_AUTOBAN',
        incident,
        ban,
      }),
    });
  } catch {
    // Non-fatal alert webhook failure
  }
}

function autoBanDevice(
  db: DatabaseSchema,
  device: ClientDeviceInfo,
  opts: {
    category: SecurityIncidentCategory;
    severity?: 'HIGH' | 'CRITICAL';
    reason: string;
    route: string;
    attemptedUsername?: string;
    autoBan?: boolean;
  }
): { ban?: BannedDeviceRecord; incident: SecurityIncidentRecord } {
  const now = new Date().toISOString();
  const shouldBan = opts.autoBan !== false;

  const incident: SecurityIncidentRecord = {
    id: `sec-${crypto.randomUUID()}`,
    category: opts.category,
    severity: opts.severity || 'CRITICAL',
    summary: opts.reason.slice(0, 320),
    route: opts.route.slice(0, 120),
    deviceId: device.deviceId,
    deviceFingerprint: device.deviceFingerprint,
    ipAddress: device.ipAddress,
    attemptedUsername: opts.attemptedUsername?.slice(0, 64),
    autoBanned: shouldBan,
    emailedToOwner: false,
    createdAt: now,
  };

  db.security.incidents.unshift(incident);
  if (db.security.incidents.length > 250) {
    db.security.incidents.length = 250;
  }

  let banRecord: BannedDeviceRecord | undefined;
  if (shouldBan) {
    const existing = findMatchingActiveBan(db, device);
    if (existing) {
      existing.reason = opts.reason.slice(0, 320);
      existing.category = opts.category;
      existing.lastAttemptedUsername = opts.attemptedUsername || existing.lastAttemptedUsername;
      existing.bannedAt = now;
      banRecord = existing;
    } else {
      banRecord = {
        id: `ban-${crypto.randomUUID()}`,
        deviceId: device.deviceId,
        deviceFingerprint: device.deviceFingerprint,
        ipAddress: device.ipAddress,
        reason: opts.reason.slice(0, 320),
        category: opts.category,
        lastAttemptedUsername: opts.attemptedUsername?.slice(0, 64),
        userAgent: device.userAgent,
        bannedAt: now,
        active: true,
        emailedToOwner: false,
      };
      db.security.bannedDevices.unshift(banRecord);
      if (db.security.bannedDevices.length > 500) {
        db.security.bannedDevices.length = 500;
      }
    }
  }

  saveDatabase(db);
  void notifySecurityWebhook(incident, banRecord);
  return { ban: banRecord, incident };
}

const EXPLOIT_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'XSS Script Tag Probe', regex: /<script[\s>/]/i },
  { label: 'JavaScript URI Injection', regex: /javascript\s*:/i },
  { label: 'Inline DOM Event Handler Probe', regex: /\bon(error|load|click|mouseover|focus)\s*=/i },
  { label: 'Iframe Injection Probe', regex: /<iframe[\s>]/i },
  { label: 'SQL UNION SELECT Probe', regex: /\bunion\s+(all\s+)?select\b/i },
  { label: 'SQL Destructive Statement Probe', regex: /;\s*(drop|truncate|alter)\s+table\b/i },
  { label: 'SQL Tautology Injection', regex: /'\s*(or|and)\s+['"]?\d+['"]?\s*=\s*['"]?\d+/i },
  { label: 'Path Traversal Probe', regex: /\.\.[\\/]\.\.[\\/]/ },
  { label: 'System File Access Probe', regex: /\/etc\/(passwd|shadow)/i },
  { label: 'Cloud Metadata SSRF Probe', regex: /169\.254\.169\.254/ },
  { label: 'JNDI Lookup Exploit', regex: /\$\{jndi:/i },
];

const FORBIDDEN_PROTO_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function detectHackPayload(value: unknown, depth = 0): string | null {
  if (depth > 6 || value === null || value === undefined) return null;
  if (typeof value === 'string') {
    for (const pat of EXPLOIT_PATTERNS) {
      if (pat.regex.test(value)) {
        return pat.label;
      }
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < Math.min(value.length, 40); i++) {
      const hit = detectHackPayload(value[i], depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (FORBIDDEN_PROTO_KEYS.has(key)) {
        return 'Prototype Pollution Key Probe';
      }
      const hit = detectHackPayload(record[key], depth + 1);
      if (hit) return hit;
    }
  }
  return null;
}

// Sliding window telemetry for raid, brute-force, and spam auto-bans
const apiBurstTimestamps = new Map<string, number[]>();
const registerTimestamps = new Map<string, number[]>();
const failedLoginTimestamps = new Map<string, number[]>();
const submissionTracker = new Map<string, Array<{ ts: number; sig: string }>>();

function pruneTimestamps(list: number[], windowMs: number, now: number): number[] {
  return list.filter((ts) => now - ts <= windowMs);
}

function checkBearerOwnerToken(req: Request): boolean {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return false;
  const payload = verifyToken(header.slice('Bearer '.length).trim());
  return Boolean(payload && (payload.ownerVerified || payload.role === 'ADMIN'));
}

function recordFailedAuthAttempt(
  db: DatabaseSchema,
  device: ClientDeviceInfo,
  route: string,
  username: string
): BannedDeviceRecord | undefined {
  const now = Date.now();
  const prev = pruneTimestamps(failedLoginTimestamps.get(device.trackingKey) || [], 5 * 60 * 1000, now);
  prev.push(now);
  failedLoginTimestamps.set(device.trackingKey, prev);

  if (prev.length >= 5) {
    const { ban } = autoBanDevice(db, device, {
      category: 'BRUTE_FORCE',
      reason: `Automatic device ban: ${prev.length} failed login or unauthorized role probes within 5 minutes.`,
      route,
      attemptedUsername: username,
    });
    return ban;
  }
  return undefined;
}

function checkSpamSubmission(
  db: DatabaseSchema,
  device: ClientDeviceInfo,
  route: string,
  username: string,
  contentSignature: string
): BannedDeviceRecord | undefined {
  const now = Date.now();
  const prev = (submissionTracker.get(device.trackingKey) || []).filter(
    (item) => now - item.ts <= 3 * 60 * 1000
  );
  prev.push({ ts: now, sig: contentSignature.trim().toLowerCase().slice(0, 160) });
  submissionTracker.set(device.trackingKey, prev);

  const duplicateCount = prev.filter(
    (item) => item.sig.length > 0 && item.sig === prev[prev.length - 1].sig
  ).length;
  const rapidCount = prev.filter((item) => now - item.ts <= 60 * 1000).length;

  if (duplicateCount >= 3 || rapidCount >= 8) {
    const { ban } = autoBanDevice(db, device, {
      category: 'SPAM_ABUSE',
      reason:
        duplicateCount >= 3
          ? 'Automatic device ban: Repeated duplicate spam submissions detected.'
          : 'Automatic device ban: Rapid spam flooding detected.',
      route,
      attemptedUsername: username,
    });
    return ban;
  }
  return undefined;
}

function securityFirewallMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!req.path.startsWith('/api/') || req.path === '/api/health') {
    next();
    return;
  }

  // Security Owner (gemsonmangaba831@gmail.com) & Admin recovery routes remain reachable
  const isOwnerRecoveryRoute =
    req.path === '/api/security/owner-status' ||
    req.path === '/api/security/owner-login' ||
    req.path === '/api/security/owner-claim' ||
    (req.path.startsWith('/api/security/') && checkBearerOwnerToken(req));

  const device = extractClientDevice(req);
  const db = ensureDatabase();

  if (!isOwnerRecoveryRoute) {
    const activeBan = findMatchingActiveBan(db, device);
    if (activeBan) {
      res.status(403).json({
        error: `DEVICE PERMANENTLY BANNED: ${activeBan.reason} Contact ${SECURITY_OWNER_EMAIL} to request an administrative review.`,
        banned: true,
        banRecord: {
          id: activeBan.id,
          category: activeBan.category,
          reason: activeBan.reason,
          bannedAt: activeBan.bannedAt,
          ownerEmail: SECURITY_OWNER_EMAIL,
        },
      });
      return;
    }
  }

  // Request-rate raid shield (100 API calls within 20s from same device)
  if (!checkBearerOwnerToken(req) && req.path !== '/api/security/device-status') {
    const now = Date.now();
    const hits = pruneTimestamps(apiBurstTimestamps.get(device.trackingKey) || [], 20 * 1000, now);
    hits.push(now);
    apiBurstTimestamps.set(device.trackingKey, hits);

    if (hits.length >= 100) {
      const { ban } = autoBanDevice(db, device, {
        category: 'RAID_FLOOD',
        reason: `Automatic device ban: Automated raid flood (${hits.length} requests in 20 seconds).`,
        route: req.path,
      });
      res.status(403).json({
        error: `DEVICE PERMANENTLY BANNED: Automated raid traffic detected. Alert logged for ${SECURITY_OWNER_EMAIL}.`,
        banned: true,
        banRecord: ban
          ? {
              id: ban.id,
              category: ban.category,
              reason: ban.reason,
              bannedAt: ban.bannedAt,
              ownerEmail: SECURITY_OWNER_EMAIL,
            }
          : undefined,
      });
      return;
    }
  }

  // Exploit / SQLi / XSS / Traversal probe shield
  const hackHit =
    detectHackPayload(req.originalUrl) ||
    detectHackPayload(req.query) ||
    detectHackPayload(req.body);

  if (hackHit && !checkBearerOwnerToken(req)) {
    const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<
      string,
      unknown
    >;
    const attemptedUsername =
      typeof bodyObj.username === 'string' ? bodyObj.username.trim().slice(0, 64) : undefined;

    const { ban } = autoBanDevice(db, device, {
      category: 'HACK_ATTEMPT',
      reason: `Automatic device ban: Exploit payload blocked (${hackHit}).`,
      route: req.path,
      attemptedUsername,
    });
    res.status(403).json({
      error: `DEVICE PERMANENTLY BANNED: Malicious ${hackHit} detected. Incident reported to ${SECURITY_OWNER_EMAIL}.`,
      banned: true,
      banRecord: ban
        ? {
            id: ban.id,
            category: ban.category,
            reason: ban.reason,
            bannedAt: ban.bannedAt,
            ownerEmail: SECURITY_OWNER_EMAIL,
          }
        : undefined,
    });
    return;
  }

  next();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }
  const db = ensureDatabase();
  const user = db.users.find((u) => u.id === payload.sub);
  if (!user) {
    res.status(401).json({ error: 'User account no longer exists.' });
    return;
  }
  req.authUser = user;
  req.authOwnerVerified = Boolean(payload.ownerVerified);
  next();
}

function isNonEmptyString(val: unknown, maxLen = 4000): val is string {
  return typeof val === 'string' && val.trim().length > 0 && val.trim().length <= maxLen;
}

async function startServer() {
  ensureDatabase();
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use(securityFirewallMiddleware);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Pre-auth device ban check so banned devices are immediately locked out of registration & login
  app.get('/api/security/device-status', (req, res) => {
    const db = ensureDatabase();
    const device = extractClientDevice(req);
    const activeBan = findMatchingActiveBan(db, device);
    if (activeBan) {
      res.json({
        banned: true,
        ownerEmail: SECURITY_OWNER_EMAIL,
        banRecord: {
          id: activeBan.id,
          category: activeBan.category,
          reason: activeBan.reason,
          bannedAt: activeBan.bannedAt,
        },
      });
      return;
    }
    res.json({
      banned: false,
      ownerEmail: SECURITY_OWNER_EMAIL,
    });
  });

  // Security Owner status (self-hosted, zero Google Cloud/billing dependency)
  app.get('/api/security/owner-status', (_req, res) => {
    const db = ensureDatabase();
    const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();
    const hasOwnerRecord = db.users.some(
      (u) => u.id === 'usr-owner-gemson' || (u.role === 'ADMIN' && u.email?.toLowerCase() === SECURITY_OWNER_EMAIL)
    );
    res.json({
      ownerEmail: SECURITY_OWNER_EMAIL,
      claimed: Boolean(envAdminPasscode || hasOwnerRecord),
    });
  });

  // One-time inline Security Owner setup (hashes owner-chosen password with scrypt on server)
  app.post('/api/security/owner-claim', (req, res) => {
    const db = ensureDatabase();
    const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();
    const existingOwner = db.users.find(
      (u) => u.id === 'usr-owner-gemson' || (u.role === 'ADMIN' && u.email?.toLowerCase() === SECURITY_OWNER_EMAIL)
    );
    if (envAdminPasscode || existingOwner) {
      res.status(409).json({
        error: `Security Owner (${SECURITY_OWNER_EMAIL}) is already claimed. Please sign in with your owner password.`,
      });
      return;
    }

    const { email, password } = req.body ?? {};
    if (!isNonEmptyString(email, 160) || email.trim().toLowerCase() !== SECURITY_OWNER_EMAIL) {
      res.status(403).json({
        error: `Security Owner setup is strictly bound to ${SECURITY_OWNER_EMAIL}.`,
      });
      return;
    }
    if (!isNonEmptyString(password, 128) || password.trim().length < 8) {
      res.status(400).json({ error: 'Owner security password must be at least 8 characters.' });
      return;
    }

    const { salt, hash } = hashPassword(password.trim());
    const ownerUser: StoredUser = {
      id: 'usr-owner-gemson',
      username: 'owner.gemson',
      displayName: 'Gemson Mangaba (Security Owner)',
      badgeId: 'DOJ-OWNER-001',
      role: 'ADMIN',
      department: getDepartmentLabel('ADMIN'),
      discordHandle: '@gemson.prrp',
      email: SECURITY_OWNER_EMAIL,
      createdAt: new Date().toISOString(),
      passwordSalt: salt,
      passwordHash: hash,
    };

    db.users.push(ownerUser);
    saveDatabase(db);

    const token = signToken({
      sub: ownerUser.id,
      role: ownerUser.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
      ownerVerified: true,
    });

    res.status(201).json({ token, user: toPublicUser(ownerUser) });
  });

  // Self-hosted Security Owner Sign-In (verifies email + scrypt hash or ADMIN_PASSCODE)
  app.post('/api/security/owner-login', (req, res) => {
    const db = ensureDatabase();
    const device = extractClientDevice(req);
    const { email, password } = req.body ?? {};

    if (!isNonEmptyString(email, 160) || !isNonEmptyString(password, 128)) {
      res.status(400).json({ error: 'Security Owner email and password are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    if (normalizedEmail !== SECURITY_OWNER_EMAIL) {
      const ban = recordFailedAuthAttempt(db, device, '/api/security/owner-login', normalizedEmail);
      if (ban) {
        res.status(403).json({
          error: `DEVICE PERMANENTLY BANNED: ${ban.reason}`,
          banned: true,
          banRecord: {
            id: ban.id,
            category: ban.category,
            reason: ban.reason,
            bannedAt: ban.bannedAt,
            ownerEmail: SECURITY_OWNER_EMAIL,
          },
        });
        return;
      }
      res.status(403).json({
        error: `Access Denied: Security Owner console is strictly linked to ${SECURITY_OWNER_EMAIL}.`,
      });
      return;
    }

    const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();
    let ownerUser = db.users.find(
      (u) => u.id === 'usr-owner-gemson' || (u.role === 'ADMIN' && u.email?.toLowerCase() === SECURITY_OWNER_EMAIL)
    );

    if (envAdminPasscode) {
      const a = Buffer.from(password.trim(), 'utf8');
      const b = Buffer.from(envAdminPasscode, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        const ban = recordFailedAuthAttempt(db, device, '/api/security/owner-login', normalizedEmail);
        if (ban) {
          res.status(403).json({
            error: `DEVICE PERMANENTLY BANNED: ${ban.reason}`,
            banned: true,
            banRecord: {
              id: ban.id,
              category: ban.category,
              reason: ban.reason,
              bannedAt: ban.bannedAt,
              ownerEmail: SECURITY_OWNER_EMAIL,
            },
          });
          return;
        }
        res.status(401).json({ error: 'Invalid Security Owner password.' });
        return;
      }
      if (!ownerUser) {
        const { salt, hash } = hashPassword(envAdminPasscode);
        ownerUser = {
          id: 'usr-owner-gemson',
          username: 'owner.gemson',
          displayName: 'Gemson Mangaba (Security Owner)',
          badgeId: 'DOJ-OWNER-001',
          role: 'ADMIN',
          department: getDepartmentLabel('ADMIN'),
          discordHandle: '@gemson.prrp',
          email: SECURITY_OWNER_EMAIL,
          createdAt: new Date().toISOString(),
          passwordSalt: salt,
          passwordHash: hash,
        };
        db.users.push(ownerUser);
        saveDatabase(db);
      }
    } else {
      if (!ownerUser) {
        res.status(404).json({
          error: 'Security Owner password has not been claimed yet. Complete first-time setup first.',
        });
        return;
      }
      if (!verifyPassword(password.trim(), ownerUser.passwordSalt, ownerUser.passwordHash)) {
        const ban = recordFailedAuthAttempt(db, device, '/api/security/owner-login', normalizedEmail);
        if (ban) {
          res.status(403).json({
            error: `DEVICE PERMANENTLY BANNED: ${ban.reason}`,
            banned: true,
            banRecord: {
              id: ban.id,
              category: ban.category,
              reason: ban.reason,
              bannedAt: ban.bannedAt,
              ownerEmail: SECURITY_OWNER_EMAIL,
            },
          });
          return;
        }
        res.status(401).json({ error: 'Invalid Security Owner password.' });
        return;
      }
    }

    failedLoginTimestamps.delete(device.trackingKey);
    const token = signToken({
      sub: ownerUser.id,
      role: ownerUser.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
      ownerVerified: true,
    });
    res.json({ token, user: toPublicUser(ownerUser) });
  });

  // Check whether workstation has been initialized
  app.get('/api/auth/status', (_req, res) => {
    const db = ensureDatabase();
    res.json({
      initialized: true,
      officialsProvisioned: true,
      userCount: db.users.length,
    });
  });

  // Legacy official credential provisioning endpoint disabled under strict credential policy
  app.post('/api/auth/provision-officials', (_req, res) => {
    res.status(410).json({
      error: 'Official credentials are strictly assigned to authorized personnel accounts.',
    });
  });

  // One-time first-run workstation setup (claims Admin account safely without hardcoded passwords)
  app.post('/api/auth/bootstrap', (req, res) => {
    const db = ensureDatabase();
    const hasAdmin = db.users.some((u) => u.role === 'ADMIN');
    if (hasAdmin) {
      res.status(409).json({ error: 'Workstation is already initialized. Please sign in.' });
      return;
    }

    const { displayName, username, password, badgeId, discordHandle } =
      req.body ?? {};

    if (!isNonEmptyString(displayName, 80) || !isNonEmptyString(username, 40) || !isNonEmptyString(password, 128)) {
      res.status(400).json({ error: 'Display name, username, and password are required.' });
      return;
    }
    if (password.trim().length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const normalizedUsername = username.trim().toLowerCase().replace(/[^a-z0-9._#-]/g, '');
    if (normalizedUsername.length < 3) {
      res.status(400).json({ error: 'Username must contain at least 3 valid characters.' });
      return;
    }
    if (RESERVED_OFFICIAL_USERNAMES.has(normalizedUsername)) {
      res.status(403).json({ error: 'Reserved official usernames cannot be used for bootstrap.' });
      return;
    }

    const { salt, hash } = hashPassword(password.trim());
    const now = new Date().toISOString();
    const adminUser: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      username: normalizedUsername,
      displayName: displayName.trim(),
      badgeId: isNonEmptyString(badgeId, 32) ? badgeId.trim() : 'DOJ-ADM-001',
      role: 'ADMIN',
      department: getDepartmentLabel('ADMIN'),
      discordHandle: isNonEmptyString(discordHandle, 64) ? discordHandle.trim() : `@${normalizedUsername}.prrp`,
      createdAt: now,
      passwordSalt: salt,
      passwordHash: hash,
    };

    db.users.push(adminUser);
    saveDatabase(db);

    const token = signToken({
      sub: adminUser.id,
      role: adminUser.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.status(201).json({
      token,
      user: toPublicUser(adminUser),
    });
  });

  // Account registration with Username, Department, and Password
  // Strict role lock + anti-raid / per-device account creation shield
  app.post('/api/auth/register', (req, res) => {
    const db = ensureDatabase();
    const device = extractClientDevice(req);
    const { username, department, password } = req.body ?? {};
    if (!isNonEmptyString(username, 40) || !isNonEmptyString(password, 128)) {
      res.status(400).json({ error: 'Username, department, and password are required.' });
      return;
    }
    if (password.trim().length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const allowedRegisterRoles: UserRole[] = ['DOJ', 'RTC', 'SUPREME_COURT', 'CIDG', 'CITIZEN'];
    const selectedRole: UserRole = allowedRegisterRoles.includes(department as UserRole)
      ? (department as UserRole)
      : 'CITIZEN';

    const normalizedUsername = username.trim().toLowerCase().replace(/[^a-z0-9._#-]/g, '');
    if (normalizedUsername.length < 3) {
      res.status(400).json({ error: 'Username must contain at least 3 valid characters.' });
      return;
    }

    if (selectedRole !== 'CITIZEN') {
      const spec = getOfficialSpec(normalizedUsername);
      if (
        !spec ||
        !spec.allowedRoles.includes(selectedRole) ||
        !verifyOfficialPassword(spec, password.trim())
      ) {
        const ban = recordFailedAuthAttempt(db, device, '/api/auth/register', normalizedUsername);
        if (ban) {
          res.status(403).json({
            error: `DEVICE PERMANENTLY BANNED: ${ban.reason}`,
            banned: true,
            banRecord: {
              id: ban.id,
              category: ban.category,
              reason: ban.reason,
              bannedAt: ban.bannedAt,
              ownerEmail: SECURITY_OWNER_EMAIL,
            },
          });
          return;
        }
        res.status(403).json({
          error:
            selectedRole === 'DOJ' || selectedRole === 'SUPREME_COURT'
              ? 'Access Denied: Only authorized DOJ#PRRP credentials can use the DOJ or Supreme Court role.'
              : selectedRole === 'RTC'
              ? 'Access Denied: Only authorized RTC#PRRP credentials can use the RTC role.'
              : 'Access Denied: Only authorized CIDG#PRRP credentials can use the CIDG role.',
        });
        return;
      }

      const officialUser = db.users.find((u) => u.username === spec.username);
      if (!officialUser) {
        res.status(500).json({ error: 'Official account configuration missing.' });
        return;
      }
      officialUser.role = selectedRole;
      officialUser.department = getDepartmentLabel(selectedRole);
      saveDatabase(db);

      const token = signToken({
        sub: officialUser.id,
        role: officialUser.role,
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });

      res.status(200).json({
        token,
        user: toPublicUser(officialUser),
      });
      return;
    }

    if (RESERVED_OFFICIAL_USERNAMES.has(normalizedUsername) || normalizedUsername === 'admin') {
      const ban = recordFailedAuthAttempt(db, device, '/api/auth/register', normalizedUsername);
      if (ban) {
        res.status(403).json({
          error: `DEVICE PERMANENTLY BANNED: ${ban.reason}`,
          banned: true,
          banRecord: {
            id: ban.id,
            category: ban.category,
            reason: ban.reason,
            bannedAt: ban.bannedAt,
            ownerEmail: SECURITY_OWNER_EMAIL,
          },
        });
        return;
      }
      res.status(403).json({
        error: 'That username is reserved for authorized agency personnel.',
      });
      return;
    }

    // Anti-raid / multi-account creation shield per device
    const nowMs = Date.now();
    const recentRegs = pruneTimestamps(
      registerTimestamps.get(device.trackingKey) || [],
      10 * 60 * 1000,
      nowMs
    );
    const existingDeviceAccounts = db.users.filter(
      (u) => u.createdFromDeviceFp && u.createdFromDeviceFp === device.deviceFingerprint
    ).length;

    if (recentRegs.length >= 2 || existingDeviceAccounts >= 3) {
      const { ban } = autoBanDevice(db, device, {
        category: 'RAID_FLOOD',
        reason:
          'Automatic device ban: Rapid multi-account creation / raid attempt blocked on this device.',
        route: '/api/auth/register',
        attemptedUsername: normalizedUsername,
      });
      res.status(403).json({
        error: `DEVICE PERMANENTLY BANNED: Multi-account raid attempt detected. Alert logged for ${SECURITY_OWNER_EMAIL}.`,
        banned: true,
        banRecord: ban
          ? {
              id: ban.id,
              category: ban.category,
              reason: ban.reason,
              bannedAt: ban.bannedAt,
              ownerEmail: SECURITY_OWNER_EMAIL,
            }
          : undefined,
      });
      return;
    }

    if (db.users.some((u) => u.username === normalizedUsername)) {
      res.status(409).json({ error: 'That username is already registered.' });
      return;
    }

    recentRegs.push(nowMs);
    registerTimestamps.set(device.trackingKey, recentRegs);

    const { salt, hash } = hashPassword(password.trim());
    const newUser: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      username: normalizedUsername,
      displayName: username.trim(),
      badgeId: `CIT-${Math.floor(1000 + Math.random() * 9000)}`,
      role: 'CITIZEN',
      department: getDepartmentLabel('CITIZEN'),
      discordHandle: `@${normalizedUsername}.prrp`,
      createdAt: new Date().toISOString(),
      passwordSalt: salt,
      passwordHash: hash,
      createdFromDeviceFp: device.deviceFingerprint,
    };

    db.users.push(newUser);
    saveDatabase(db);

    const token = signToken({
      sub: newUser.id,
      role: newUser.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.status(201).json({
      token,
      user: toPublicUser(newUser),
    });
  });

  // Sign in (strictly enforces credential-to-role bindings + brute-force auto-ban)
  app.post('/api/auth/login', (req, res) => {
    const db = ensureDatabase();
    const device = extractClientDevice(req);
    const { username, password, requestedRole } = req.body ?? {};
    if (!isNonEmptyString(username, 64) || !isNonEmptyString(password, 128)) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }

    const normalizedUsername = username.trim().toLowerCase().replace(/[^a-z0-9._#-]/g, '');
    const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();

    if (
      normalizedUsername === 'admin' &&
      envAdminPasscode &&
      password.trim() === envAdminPasscode
    ) {
      let adminUser = db.users.find((u) => u.username === 'admin');
      if (!adminUser) {
        const { salt, hash } = hashPassword(envAdminPasscode);
        adminUser = {
          id: `usr-${crypto.randomUUID()}`,
          username: 'admin',
          displayName: 'System Administrator',
          badgeId: 'DOJ-ADM-001',
          role: 'ADMIN',
          department: getDepartmentLabel('ADMIN'),
          discordHandle: '@admin.prrp',
          createdAt: new Date().toISOString(),
          passwordSalt: salt,
          passwordHash: hash,
        };
        db.users.push(adminUser);
        saveDatabase(db);
      }
      failedLoginTimestamps.delete(device.trackingKey);
      const token = signToken({
        sub: adminUser.id,
        role: adminUser.role,
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });
      res.json({ token, user: toPublicUser(adminUser) });
      return;
    }

    const officialSpec = getOfficialSpec(normalizedUsername);
    if (officialSpec) {
      if (!verifyOfficialPassword(officialSpec, password.trim())) {
        const ban = recordFailedAuthAttempt(db, device, '/api/auth/login', normalizedUsername);
        if (ban) {
          res.status(403).json({
            error: `DEVICE PERMANENTLY BANNED: ${ban.reason}`,
            banned: true,
            banRecord: {
              id: ban.id,
              category: ban.category,
              reason: ban.reason,
              bannedAt: ban.bannedAt,
              ownerEmail: SECURITY_OWNER_EMAIL,
            },
          });
          return;
        }
        res.status(401).json({ error: 'Invalid username or password.' });
        return;
      }

      const desiredRole =
        typeof requestedRole === 'string' && VALID_ROLES.includes(requestedRole as UserRole)
          ? (requestedRole as UserRole)
          : undefined;

      if (desiredRole && !officialSpec.allowedRoles.includes(desiredRole)) {
        res.status(403).json({
          error: 'Access Denied: This credential is not authorized for the requested role.',
        });
        return;
      }

      const officialUser = db.users.find((u) => u.username === officialSpec.username);
      if (!officialUser) {
        res.status(500).json({ error: 'Official account configuration missing.' });
        return;
      }

      const activeRole = desiredRole || officialUser.role || officialSpec.defaultRole;
      const finalRole = officialSpec.allowedRoles.includes(activeRole)
        ? activeRole
        : officialSpec.defaultRole;

      if (officialUser.role !== finalRole) {
        officialUser.role = finalRole;
        officialUser.department = getDepartmentLabel(finalRole);
        saveDatabase(db);
      }

      failedLoginTimestamps.delete(device.trackingKey);
      const token = signToken({
        sub: officialUser.id,
        role: officialUser.role,
        exp: Date.now() + 1000 * 60 * 60 * 12,
      });
      res.json({ token, user: toPublicUser(officialUser) });
      return;
    }

    const user = db.users.find((u) => u.username === normalizedUsername);
    if (!user || !verifyPassword(password.trim(), user.passwordSalt, user.passwordHash)) {
      const ban = recordFailedAuthAttempt(db, device, '/api/auth/login', normalizedUsername);
      if (ban) {
        res.status(403).json({
          error: `DEVICE PERMANENTLY BANNED: ${ban.reason}`,
          banned: true,
          banRecord: {
            id: ban.id,
            category: ban.category,
            reason: ban.reason,
            bannedAt: ban.bannedAt,
            ownerEmail: SECURITY_OWNER_EMAIL,
          },
        });
        return;
      }
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    if (
      typeof requestedRole === 'string' &&
      requestedRole !== 'CITIZEN' &&
      !(user.role === 'ADMIN' && requestedRole === 'ADMIN')
    ) {
      const ban = recordFailedAuthAttempt(db, device, '/api/auth/login', normalizedUsername);
      if (ban) {
        res.status(403).json({
          error: `DEVICE PERMANENTLY BANNED: ${ban.reason}`,
          banned: true,
          banRecord: {
            id: ban.id,
            category: ban.category,
            reason: ban.reason,
            bannedAt: ban.bannedAt,
            ownerEmail: SECURITY_OWNER_EMAIL,
          },
        });
        return;
      }
      res.status(403).json({
        error:
          'Access Denied: Agency roles (DOJ, Supreme Court, RTC, CIDG) require their specific official username and password.',
      });
      return;
    }

    if (user.role !== 'ADMIN' && user.role !== 'CITIZEN') {
      user.role = 'CITIZEN';
      user.department = getDepartmentLabel('CITIZEN');
      saveDatabase(db);
    }

    failedLoginTimestamps.delete(device.trackingKey);
    const token = signToken({
      sub: user.id,
      role: user.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.json({ token, user: toPublicUser(user) });
  });

  // Allow verified DOJ#PRRP session to switch between DOJ and SUPREME_COURT roles
  app.post('/api/auth/switch-role', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.username !== 'doj#prrp') {
      res.status(403).json({
        error: 'Only the authorized DOJ#PRRP account may switch between DOJ and Supreme Court roles.',
      });
      return;
    }
    const { role } = req.body ?? {};
    if (role !== 'DOJ' && role !== 'SUPREME_COURT') {
      res.status(400).json({ error: 'Role must be DOJ or SUPREME_COURT.' });
      return;
    }

    const db = ensureDatabase();
    const target = db.users.find((u) => u.id === authUser.id);
    if (!target) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    target.role = role;
    target.department = getDepartmentLabel(role);
    saveDatabase(db);

    const token = signToken({
      sub: target.id,
      role: target.role,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    });

    res.json({ token, user: toPublicUser(target) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: toPublicUser(req.authUser!) });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    if (RESERVED_OFFICIAL_USERNAMES.has(req.authUser!.username)) {
      res.status(403).json({
        error: 'Official agency credentials (DOJ#PRRP, RTC#PRRP, CIDG#PRRP) are locked by security policy.',
      });
      return;
    }
    const db = ensureDatabase();
    const { currentPassword, newPassword } = req.body ?? {};
    if (!isNonEmptyString(currentPassword, 128) || !isNonEmptyString(newPassword, 128)) {
      res.status(400).json({ error: 'Current password and new password are required.' });
      return;
    }
    if (newPassword.trim().length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    const target = db.users.find((u) => u.id === req.authUser!.id);
    if (!target || !verifyPassword(currentPassword.trim(), target.passwordSalt, target.passwordHash)) {
      res.status(403).json({ error: 'Current password is incorrect.' });
      return;
    }
    const { salt, hash } = hashPassword(newPassword.trim());
    target.passwordSalt = salt;
    target.passwordHash = hash;
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Admin: list users, create citizen accounts, manage non-restricted roles
  app.get('/api/admin/users', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const db = ensureDatabase();
    res.json({ users: db.users.map(toPublicUser) });
  });

  app.post('/api/admin/users', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const db = ensureDatabase();
    const { displayName, username, password, role, badgeId, discordHandle } = req.body ?? {};
    if (
      !isNonEmptyString(displayName, 80) ||
      !isNonEmptyString(username, 40) ||
      !isNonEmptyString(password, 128) ||
      !VALID_ROLES.includes(role as UserRole)
    ) {
      res.status(400).json({ error: 'Valid displayName, username, password, and role are required.' });
      return;
    }
    if (password.trim().length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    const normalizedUsername = username.trim().toLowerCase().replace(/[^a-z0-9._#-]/g, '');
    const typedRole = role as UserRole;
    if (!isUsernameAllowedForRole(normalizedUsername, typedRole)) {
      res.status(403).json({
        error:
          'Agency roles (DOJ, Supreme Court, RTC, CIDG) are strictly bound to their authorized credentials.',
      });
      return;
    }
    if (db.users.some((u) => u.username === normalizedUsername)) {
      res.status(409).json({ error: 'Username already exists.' });
      return;
    }
    const { salt, hash } = hashPassword(password.trim());
    const created: StoredUser = {
      id: `usr-${crypto.randomUUID()}`,
      username: normalizedUsername,
      displayName: displayName.trim(),
      badgeId: isNonEmptyString(badgeId, 32)
        ? badgeId.trim()
        : `${typedRole}-${Math.floor(100 + Math.random() * 900)}`,
      role: typedRole,
      department: getDepartmentLabel(typedRole),
      discordHandle: isNonEmptyString(discordHandle, 64) ? discordHandle.trim() : `@${normalizedUsername}.prrp`,
      createdAt: new Date().toISOString(),
      passwordSalt: salt,
      passwordHash: hash,
    };
    db.users.push(created);
    saveDatabase(db);
    res.status(201).json({ user: toPublicUser(created) });
  });

  app.patch('/api/admin/users/:id/role', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Administrator access required.' });
      return;
    }
    const { role } = req.body ?? {};
    if (!VALID_ROLES.includes(role as UserRole)) {
      res.status(400).json({ error: 'Invalid role specified.' });
      return;
    }
    const db = ensureDatabase();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const nextRole = role as UserRole;
    if (!isUsernameAllowedForRole(target.username, nextRole)) {
      res.status(403).json({
        error:
          'Cannot assign restricted agency roles (DOJ, Supreme Court, RTC, CIDG) to unauthorized accounts.',
      });
      return;
    }
    target.role = nextRole;
    target.department = getDepartmentLabel(target.role);
    saveDatabase(db);
    res.json({ user: toPublicUser(target) });
  });

  // Cases API (with strict anti-bypass enforcement)
  app.get('/api/cases', requireAuth, (_req: AuthenticatedRequest, res) => {
    const db = ensureDatabase();
    const sorted = [...db.cases].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    res.json({ cases: sorted });
  });

  // CIDG, RTC, DOJ, or ADMIN submits a new investigative report/filed case (CANNOT route directly to Supreme Court)
  app.post('/api/cases', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!['CIDG', 'RTC', 'DOJ', 'ADMIN'].includes(user.role)) {
      res.status(403).json({
        error:
          'Access Denied: Only authorized CIDG, RTC, or DOJ personnel may submit case filings.',
      });
      return;
    }

    const {
      criminalCaseNo,
      title,
      complainant,
      respondent,
      incidentDate,
      incidentLocation,
      citedSections,
      cidgPaperTitle,
      cidgReportBody,
      evidenceSummary,
      evidenceItems,
      destination,
      caseListingOnly,
    } = req.body ?? {};

    const isCaseListingOnly = caseListingOnly === true;

    // Explicit Anti-Bypass check
    if (destination === 'SUPREME_COURT') {
      res.status(403).json({
        error:
          'Anti-Bypass Policy: CIDG cannot submit cases directly to the Supreme Court. Cases must be routed to the Department of Justice or Regional Trial Court.',
      });
      return;
    }

    if (destination !== 'RTC' && destination !== 'DOJ') {
      res.status(400).json({
        error: 'Destination must be either RTC (Regional Trial Court) or DOJ (Department of Justice).',
      });
      return;
    }

    if (
      !isNonEmptyString(title, 200) ||
      !isNonEmptyString(respondent, 150) ||
      (!isCaseListingOnly &&
        (!isNonEmptyString(cidgPaperTitle, 200) || !isNonEmptyString(cidgReportBody, 8000)))
    ) {
      res.status(400).json({
        error: isCaseListingOnly
          ? 'Case title and name of accused are required.'
          : 'Case title, name of accused, paper title, and investigative report body are required.',
      });
      return;
    }

    const db = ensureDatabase();
    const now = new Date().toISOString();
    const nextNum = 113 + db.cases.length;
    const resolvedDocketNumber = isNonEmptyString(criminalCaseNo, 64)
      ? criminalCaseNo.trim()
      : `PRRP-2026-0${nextNum}`;
    const resolvedComplainant = isNonEmptyString(complainant, 150)
      ? complainant.trim()
      : 'People of the Republic of PRRP';
    const resolvedPaperTitle = isNonEmptyString(cidgPaperTitle, 200)
      ? cidgPaperTitle.trim()
      : `Docket Case Listing — ${title.trim()}`;
    const resolvedReportBody = isNonEmptyString(cidgReportBody, 8000)
      ? cidgReportBody.trim()
      : `Case listed on docket (${resolvedDocketNumber}): ${resolvedComplainant} vs. ${respondent.trim()}.`;
    const stage: CaseStage = destination === 'RTC' ? 'FILED_AT_RTC' : 'SUBMITTED_TO_DOJ';

    const sanitizedEvidenceItems = Array.isArray(evidenceItems)
      ? evidenceItems
          .filter(
            (item): item is { id?: unknown; exhibit?: unknown; description?: unknown; purpose?: unknown } =>
              Boolean(item) && typeof item === 'object'
          )
          .map((item, idx) => ({
            id:
              typeof item.id === 'string' && item.id.trim()
                ? item.id.trim().slice(0, 64)
                : `ev-${crypto.randomUUID()}`,
            exhibit:
              typeof item.exhibit === 'string' && item.exhibit.trim()
                ? item.exhibit.trim().slice(0, 32)
                : String(idx + 1),
            description:
              typeof item.description === 'string' ? item.description.trim().slice(0, 1500) : '',
            purpose: typeof item.purpose === 'string' ? item.purpose.trim().slice(0, 1500) : '',
          }))
          .filter((item) => item.description.length > 0 || item.purpose.length > 0)
          .slice(0, 25)
      : [];

    const autoEvidenceSummary =
      sanitizedEvidenceItems.length > 0
        ? sanitizedEvidenceItems
            .map(
              (ev) =>
                `Exhibit ${ev.exhibit}: ${ev.description || 'Documentary/Physical Exhibit'}${
                  ev.purpose ? ` (Purpose: ${ev.purpose})` : ''
                }`
            )
            .join('\n')
        : '';

    const sections = Array.isArray(citedSections)
      ? Array.from(
          new Set(
            citedSections
              .filter((s): s is string => typeof s === 'string')
              .map((s) => s.trim())
              .filter((s) => s.length > 0 && s.length <= 120)
          )
        ).slice(0, 12)
      : [];

    const filingAgency =
      user.role === 'CIDG'
        ? 'CIDG'
        : user.role === 'RTC'
        ? 'Regional Trial Court'
        : user.role === 'DOJ'
        ? 'Department of Justice'
        : 'DOJ Administration';

    const newCase: CaseRecord = {
      id: `case-${crypto.randomUUID()}`,
      docketNumber: resolvedDocketNumber,
      title: title.trim(),
      complainant: resolvedComplainant,
      respondent: respondent.trim(),
      incidentDate: isNonEmptyString(incidentDate, 32) ? incidentDate.trim() : now.slice(0, 10),
      incidentLocation: isNonEmptyString(incidentLocation, 160)
        ? incidentLocation.trim()
        : 'Metro Manila, PRRP',
      citedSections: sections,
      cidgOfficerName: user.displayName,
      cidgOfficerId: user.badgeId,
      cidgPaperTitle: resolvedPaperTitle,
      cidgReportBody: resolvedReportBody,
      evidenceSummary: isNonEmptyString(evidenceSummary, 2000)
        ? evidenceSummary.trim()
        : autoEvidenceSummary ||
          (isCaseListingOnly ? 'Case docket listing entry.' : 'Investigative evidence log attached.'),
      evidenceItems: sanitizedEvidenceItems,
      initialDestination: destination,
      stage,
      createdAt: now,
      updatedAt: now,
      timeline: [
        {
          id: `tl-${crypto.randomUUID()}`,
          timestamp: now,
          actorName: user.displayName,
          actorRole: user.role,
          agency: filingAgency,
          action:
            destination === 'RTC'
              ? 'Submitted Case Filing to Regional Trial Court'
              : 'Submitted Case Filing to Department of Justice',
          paperTitle: resolvedPaperTitle,
          notes:
            destination === 'RTC'
              ? `Filed directly with Regional Trial Court docket by ${filingAgency}.`
              : `Submitted to DOJ National Prosecution Service by ${filingAgency} for endorsement to RTC.`,
        },
      ],
    };

    db.cases.unshift(newCase);
    saveDatabase(db);
    res.status(201).json({ caseRecord: newCase });
  });

  // CIDG, RTC, DOJ, or ADMIN resubmits a remanded case back to RTC or DOJ (still cannot bypass to Supreme Court)
  app.post('/api/cases/:id/cidg-resubmit', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!['CIDG', 'RTC', 'DOJ', 'ADMIN'].includes(user.role)) {
      res
        .status(403)
        .json({ error: 'Only CIDG, RTC, or DOJ personnel may resubmit investigative papers.' });
      return;
    }
    const { cidgPaperTitle, cidgReportBody, evidenceSummary, destination } = req.body ?? {};
    if (destination === 'SUPREME_COURT') {
      res.status(403).json({
        error: 'Anti-Bypass Policy: CIDG cannot transmit papers directly to the Supreme Court.',
      });
      return;
    }
    if (destination !== 'RTC' && destination !== 'DOJ') {
      res.status(400).json({ error: 'Destination must be RTC or DOJ.' });
      return;
    }
    if (!isNonEmptyString(cidgReportBody, 8000)) {
      res.status(400).json({ error: 'Updated investigative report notes are required.' });
      return;
    }

    const db = ensureDatabase();
    const record = db.cases.find((c) => c.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Case record not found.' });
      return;
    }
    if (record.stage !== 'RTC_REMANDED_TO_CIDG') {
      res.status(400).json({ error: 'Only remanded cases can be resubmitted by CIDG.' });
      return;
    }

    const now = new Date().toISOString();
    if (isNonEmptyString(cidgPaperTitle, 200)) {
      record.cidgPaperTitle = cidgPaperTitle.trim();
    }
    record.cidgReportBody = cidgReportBody.trim();
    if (isNonEmptyString(evidenceSummary, 2000)) {
      record.evidenceSummary = evidenceSummary.trim();
    }
    record.stage = destination === 'RTC' ? 'FILED_AT_RTC' : 'SUBMITTED_TO_DOJ';
    record.updatedAt = now;
    const resubmitAgency =
      user.role === 'CIDG'
        ? 'CIDG'
        : user.role === 'RTC'
        ? 'Regional Trial Court'
        : user.role === 'DOJ'
        ? 'Department of Justice'
        : 'DOJ Administration';

    record.timeline.push({
      id: `tl-${crypto.randomUUID()}`,
      timestamp: now,
      actorName: user.displayName,
      actorRole: user.role,
      agency: resubmitAgency,
      action:
        destination === 'RTC'
          ? 'Resubmitted Supplemental Paper to Regional Trial Court'
          : 'Resubmitted Supplemental Paper to DOJ Prosecution',
      paperTitle: record.cidgPaperTitle,
      notes: 'Supplemental findings filed following RTC remand.',
    });

    saveDatabase(db);
    res.json({ caseRecord: record });
  });

  // DOJ Prosecutor endorses a SUBMITTED_TO_DOJ case to Regional Trial Court
  app.post('/api/cases/:id/endorse-rtc', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'DOJ' && user.role !== 'ADMIN') {
      res.status(403).json({ error: 'Only DOJ Prosecutors or Administrators may endorse cases to RTC.' });
      return;
    }
    const { endorsementNotes } = req.body ?? {};
    const db = ensureDatabase();
    const record = db.cases.find((c) => c.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Case record not found.' });
      return;
    }
    if (record.stage !== 'SUBMITTED_TO_DOJ') {
      res.status(400).json({ error: 'Case is not currently awaiting DOJ endorsement.' });
      return;
    }

    const now = new Date().toISOString();
    record.stage = 'FILED_AT_RTC';
    record.dojProsecutorName = user.displayName;
    record.dojEndorsementNotes = isNonEmptyString(endorsementNotes, 3000)
      ? endorsementNotes.trim()
      : 'Probable cause found under Section 55. Endorsed to the Regional Trial Court for trial proceedings.';
    record.updatedAt = now;
    record.timeline.push({
      id: `tl-${crypto.randomUUID()}`,
      timestamp: now,
      actorName: user.displayName,
      actorRole: user.role,
      agency: 'Department of Justice',
      action: 'Endorsed Case Information to Regional Trial Court',
      paperTitle: `DOJ Information & Endorsement (${record.docketNumber})`,
      notes: record.dojEndorsementNotes,
    });

    saveDatabase(db);
    res.json({ caseRecord: record });
  });

  // Regional Trial Court action: Elevate to Supreme Court, Remand to CIDG, or Close at RTC
  app.post('/api/cases/:id/rtc-action', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'RTC' && user.role !== 'ADMIN') {
      res.status(403).json({ error: 'Access Denied: Only Regional Trial Court personnel may act on RTC dockets.' });
      return;
    }
    const {
      action,
      rtcPaperTitle,
      rtcResolutionNotes,
      rtcJudgeName,
      rtcJudgeTitle,
      rtcSigned,
      rtcSignatureRotation,
    } = req.body ?? {};
    if (
      action !== 'ELEVATE_TO_SUPREME_COURT' &&
      action !== 'REMAND_TO_CIDG' &&
      action !== 'RESOLVE_AT_RTC'
    ) {
      res.status(400).json({ error: 'Invalid RTC action requested.' });
      return;
    }
    if (!isNonEmptyString(rtcPaperTitle, 200) || !isNonEmptyString(rtcResolutionNotes, 6000)) {
      res.status(400).json({ error: 'RTC paper title and judicial notes are required.' });
      return;
    }

    const db = ensureDatabase();
    const record = db.cases.find((c) => c.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Case record not found.' });
      return;
    }
    if (record.stage !== 'FILED_AT_RTC') {
      res.status(400).json({ error: 'Only cases currently filed at Regional Trial Court can be acted upon by RTC.' });
      return;
    }

    const now = new Date().toISOString();
    const effectiveJudgeName = isNonEmptyString(rtcJudgeName, 120)
      ? rtcJudgeName.trim()
      : user.displayName;
    const effectiveJudgeTitle = isNonEmptyString(rtcJudgeTitle, 160)
      ? rtcJudgeTitle.trim()
      : record.rtcJudgeTitle || 'Presiding Judge, RTC Branch 152';

    record.rtcJudgeName = effectiveJudgeName;
    record.rtcJudgeTitle = effectiveJudgeTitle;
    record.rtcPaperTitle = rtcPaperTitle.trim();
    record.rtcResolutionNotes = rtcResolutionNotes.trim();
    if (typeof rtcSigned === 'boolean') {
      record.rtcSigned = rtcSigned;
    }
    if (
      typeof rtcSignatureRotation === 'number' &&
      [-90, 0, 90, 180, 270].includes(rtcSignatureRotation)
    ) {
      record.rtcSignatureRotation = rtcSignatureRotation;
    }
    record.updatedAt = now;

    if (action === 'ELEVATE_TO_SUPREME_COURT') {
      record.stage = 'ELEVATED_TO_SUPREME_COURT';
      record.timeline.push({
        id: `tl-${crypto.randomUUID()}`,
        timestamp: now,
        actorName: effectiveJudgeName,
        actorRole: user.role,
        agency: 'Regional Trial Court',
        action: 'Submitted & Elevated Case Paper to Supreme Court',
        paperTitle: rtcPaperTitle.trim(),
        notes: rtcResolutionNotes.trim(),
      });
    } else if (action === 'REMAND_TO_CIDG') {
      record.stage = 'RTC_REMANDED_TO_CIDG';
      record.timeline.push({
        id: `tl-${crypto.randomUUID()}`,
        timestamp: now,
        actorName: effectiveJudgeName,
        actorRole: user.role,
        agency: 'Regional Trial Court',
        action: 'Remanded Case to CIDG for Further Investigation',
        paperTitle: rtcPaperTitle.trim(),
        notes: rtcResolutionNotes.trim(),
      });
    } else {
      record.stage = 'RTC_CLOSED';
      record.timeline.push({
        id: `tl-${crypto.randomUUID()}`,
        timestamp: now,
        actorName: effectiveJudgeName,
        actorRole: user.role,
        agency: 'Regional Trial Court',
        action: 'Issued Final Trial Judgment at Regional Trial Court',
        paperTitle: rtcPaperTitle.trim(),
        notes: rtcResolutionNotes.trim(),
      });
    }

    saveDatabase(db);
    res.json({ caseRecord: record });
  });

  // Update Order Format, Caption, Presiding Name, Title, and Official Signature (RTC / DOJ / ADMIN)
  app.patch('/api/cases/:id/rtc-signature', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!['RTC', 'DOJ', 'ADMIN'].includes(user.role)) {
      res.status(403).json({
        error: 'Access Denied: Only DOJ, RTC, or Administrator accounts may edit and sign this Order format.',
      });
      return;
    }
    const {
      rtcJudgeName,
      rtcJudgeTitle,
      rtcSigned,
      rtcSignatureRotation,
      rtcResolutionNotes,
      rtcPaperTitle,
      docketNumber,
      title,
      complainant,
      respondent,
      rtcOrderFormat,
      evidenceItems,
    } = req.body ?? {};
    const db = ensureDatabase();
    const record = db.cases.find((c) => c.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Case record not found.' });
      return;
    }

    if (isNonEmptyString(rtcJudgeName, 120)) {
      record.rtcJudgeName = rtcJudgeName.trim();
    }
    if (isNonEmptyString(rtcJudgeTitle, 160)) {
      record.rtcJudgeTitle = rtcJudgeTitle.trim();
    }
    if (typeof rtcSigned === 'boolean') {
      record.rtcSigned = rtcSigned;
    }
    if (
      typeof rtcSignatureRotation === 'number' &&
      [-90, 0, 90, 180, 270].includes(rtcSignatureRotation)
    ) {
      record.rtcSignatureRotation = rtcSignatureRotation;
    }
    if (typeof rtcResolutionNotes === 'string' && rtcResolutionNotes.length <= 6000) {
      record.rtcResolutionNotes = rtcResolutionNotes.trim();
    }
    if (isNonEmptyString(rtcPaperTitle, 200)) {
      record.rtcPaperTitle = rtcPaperTitle.trim();
    }
    if (isNonEmptyString(docketNumber, 80)) {
      record.docketNumber = docketNumber.trim();
    }
    if (isNonEmptyString(title, 200)) {
      record.title = title.trim();
    }
    if (isNonEmptyString(complainant, 200)) {
      record.complainant = complainant.trim();
    }
    if (isNonEmptyString(respondent, 200)) {
      record.respondent = respondent.trim();
    }
    if (Array.isArray(evidenceItems)) {
      const cleaned = evidenceItems
        .filter(
          (item): item is { id?: unknown; exhibit?: unknown; description?: unknown; purpose?: unknown } =>
            Boolean(item) && typeof item === 'object'
        )
        .map((item, idx) => ({
          id:
            typeof item.id === 'string' && item.id.trim()
              ? item.id.trim().slice(0, 64)
              : `ev-${crypto.randomUUID()}`,
          exhibit:
            typeof item.exhibit === 'string' && item.exhibit.trim()
              ? item.exhibit.trim().slice(0, 32)
              : String(idx + 1),
          description:
            typeof item.description === 'string' ? item.description.trim().slice(0, 1500) : '',
          purpose: typeof item.purpose === 'string' ? item.purpose.trim().slice(0, 1500) : '',
        }))
        .filter((item) => item.description.length > 0 || item.purpose.length > 0)
        .slice(0, 25);
      record.evidenceItems = cleaned;
      if (cleaned.length > 0) {
        record.evidenceSummary = cleaned
          .map(
            (ev) =>
              `Exhibit ${ev.exhibit}: ${ev.description || 'Documentary/Physical Exhibit'}${
                ev.purpose ? ` (Purpose: ${ev.purpose})` : ''
              }`
          )
          .join('\n');
      }
    }
    if (rtcOrderFormat && typeof rtcOrderFormat === 'object') {
      const nextFormat: Record<string, string> = { ...(record.rtcOrderFormat ?? {}) };
      const allowedKeys = [
        'countryLine',
        'regionLine',
        'courtNameLine',
        'circuitLine',
        'branchLine',
        'contactLine',
        'representedByLine',
        'documentHeading',
        'introParagraph',
        'forChargeText',
      ];
      for (const key of allowedKeys) {
        const val = (rtcOrderFormat as Record<string, unknown>)[key];
        if (typeof val === 'string' && val.length <= 4000) {
          nextFormat[key] = val.trim();
        }
      }
      record.rtcOrderFormat = nextFormat;
    }
    record.updatedAt = new Date().toISOString();

    saveDatabase(db);
    res.json({ caseRecord: record });
  });

  // Supreme Court action: ONLY receives cases already elevated by Regional Trial Court!
  app.post('/api/cases/:id/sc-action', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const canAdjudicateSc =
      user.role === 'SUPREME_COURT' ||
      user.role === 'ADMIN' ||
      (user.role === 'DOJ' && user.username === 'doj#prrp');
    if (!canAdjudicateSc) {
      res.status(403).json({ error: 'Access Denied: Only authorized Supreme Court / DOJ#PRRP personnel may issue Supreme Court rulings.' });
      return;
    }
    const { action, scRulingTitle, scRulingBody } = req.body ?? {};
    if (action !== 'ISSUE_FINAL_RULING' && action !== 'REMAND_TO_RTC') {
      res.status(400).json({ error: 'Invalid Supreme Court action.' });
      return;
    }
    if (!isNonEmptyString(scRulingTitle, 200) || !isNonEmptyString(scRulingBody, 8000)) {
      res.status(400).json({ error: 'Supreme Court ruling title and decision text are required.' });
      return;
    }

    const db = ensureDatabase();
    const record = db.cases.find((c) => c.id === req.params.id);
    if (!record) {
      res.status(404).json({ error: 'Case record not found.' });
      return;
    }
    if (record.stage !== 'ELEVATED_TO_SUPREME_COURT') {
      res.status(403).json({
        error:
          'Anti-Bypass Enforcement: The Supreme Court may only adjudicate cases formally elevated by the Regional Trial Court.',
      });
      return;
    }

    const now = new Date().toISOString();
    record.scJusticeName = user.displayName;
    record.scRulingTitle = scRulingTitle.trim();
    record.scRulingBody = scRulingBody.trim();
    record.updatedAt = now;

    if (action === 'ISSUE_FINAL_RULING') {
      record.stage = 'SC_FINAL_RULING';
      record.timeline.push({
        id: `tl-${crypto.randomUUID()}`,
        timestamp: now,
        actorName: user.displayName,
        actorRole: user.role,
        agency: 'Supreme Court of PRRP',
        action: 'Promulgated Final Supreme Court Ruling',
        paperTitle: scRulingTitle.trim(),
        notes: scRulingBody.trim(),
      });
    } else {
      record.stage = 'FILED_AT_RTC';
      record.timeline.push({
        id: `tl-${crypto.randomUUID()}`,
        timestamp: now,
        actorName: user.displayName,
        actorRole: user.role,
        agency: 'Supreme Court of PRRP',
        action: 'Remanded Case to Regional Trial Court for Rehearing',
        paperTitle: scRulingTitle.trim(),
        notes: scRulingBody.trim(),
      });
    }

    saveDatabase(db);
    res.json({ caseRecord: record });
  });

  // Discord Contact Inquiries
  app.get('/api/inquiries', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = ensureDatabase();
    const user = req.authUser!;
    const visible =
      user.role === 'CITIZEN'
        ? db.inquiries.filter((i) => i.senderUsername === user.username)
        : db.inquiries;
    res.json({ inquiries: visible });
  });

  app.post('/api/inquiries', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const { recipientOfficialId, recipientName, subject, message, senderDiscord } = req.body ?? {};
    if (
      !isNonEmptyString(recipientOfficialId, 64) ||
      !isNonEmptyString(recipientName, 120) ||
      !isNonEmptyString(subject, 200) ||
      !isNonEmptyString(message, 4000)
    ) {
      res.status(400).json({ error: 'Recipient, subject, and message are required.' });
      return;
    }
    const db = ensureDatabase();
    if (!req.authOwnerVerified && user.role !== 'ADMIN') {
      const device = extractClientDevice(req);
      const ban = checkSpamSubmission(
        db,
        device,
        '/api/inquiries',
        user.username,
        `${subject}|${message}`
      );
      if (ban) {
        res.status(403).json({
          error: `DEVICE PERMANENTLY BANNED: ${ban.reason}`,
          banned: true,
          banRecord: {
            id: ban.id,
            category: ban.category,
            reason: ban.reason,
            bannedAt: ban.bannedAt,
            ownerEmail: SECURITY_OWNER_EMAIL,
          },
        });
        return;
      }
    }
    const entry: DiscordInquiry = {
      id: `inq-${crypto.randomUUID()}`,
      senderUsername: user.username,
      senderDisplayName: user.displayName,
      senderDiscord: isNonEmptyString(senderDiscord, 64)
        ? senderDiscord.trim()
        : user.discordHandle,
      recipientOfficialId: recipientOfficialId.trim(),
      recipientName: recipientName.trim(),
      subject: subject.trim(),
      message: message.trim(),
      createdAt: new Date().toISOString(),
    };
    db.inquiries.unshift(entry);
    saveDatabase(db);
    res.status(201).json({ inquiry: entry });
  });

  // RTC ORDER API (Information, Warrant of Arrest, Search Warrant, Court Calendar)
  // - GET: RTC, CIDG, DOJ, SUPREME_COURT, ADMIN (CIDG uses this to view/download documents)
  // - POST / PATCH / DELETE: Strictly RTC and ADMIN only (CIDG gets 403)
  const VALID_ORDER_TYPES: RtcOrderType[] = [
    'INFORMATION',
    'WARRANT_OF_ARREST',
    'SEARCH_WARRANT',
    'COURT_CALENDAR',
  ];

  const sanitizeCalendarRows = (rows: unknown): CourtCalendarRow[] => {
    if (!Array.isArray(rows)) return [];
    return rows
      .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object')
      .slice(0, 30)
      .map((r, idx) => ({
        id:
          typeof r.id === 'string' && r.id.trim()
            ? r.id.trim().slice(0, 64)
            : `cal-${crypto.randomUUID()}`,
        rowNumber:
          typeof r.rowNumber === 'string' ? r.rowNumber.trim().slice(0, 16) : String(idx + 1),
        criminalCaseNo:
          typeof r.criminalCaseNo === 'string' ? r.criminalCaseNo.trim().slice(0, 120) : '',
        caseTitle: typeof r.caseTitle === 'string' ? r.caseTitle.trim().slice(0, 200) : '',
        forCharge: typeof r.forCharge === 'string' ? r.forCharge.trim().slice(0, 1000) : '',
        prosecutorName:
          typeof r.prosecutorName === 'string' ? r.prosecutorName.trim().slice(0, 140) : '',
        prosecutorRole:
          typeof r.prosecutorRole === 'string' ? r.prosecutorRole.trim().slice(0, 80) : 'Prosecutor',
        defenseName:
          typeof r.defenseName === 'string' ? r.defenseName.trim().slice(0, 140) : 'N/A',
        defenseRole:
          typeof r.defenseRole === 'string' ? r.defenseRole.trim().slice(0, 80) : 'For the accused',
        proceedingsType:
          typeof r.proceedingsType === 'string' ? r.proceedingsType.trim().slice(0, 120) : '',
        scheduleText:
          typeof r.scheduleText === 'string' ? r.scheduleText.trim().slice(0, 160) : '',
      }));
  };

  const cleanOptStr = (val: unknown, maxLen = 2000): string | undefined => {
    if (typeof val !== 'string') return undefined;
    return val.trim().slice(0, maxLen);
  };

  app.get('/api/rtc-orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!['RTC', 'CIDG', 'DOJ', 'SUPREME_COURT', 'ADMIN'].includes(user.role)) {
      res.status(403).json({
        error: 'Access Denied: Authorized agency clearance is required to view RTC Orders.',
      });
      return;
    }
    const db = ensureDatabase();
    const sorted = [...db.rtcOrders].sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    res.json({ orders: sorted });
  });

  app.post('/api/rtc-orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'RTC' && user.role !== 'ADMIN') {
      res.status(403).json({
        error:
          user.role === 'CIDG'
            ? 'CIDG Access Restriction: CIDG personnel may only view and download RTC Order documents.'
            : 'Access Denied: Only Regional Trial Court (RTC) personnel may create RTC Orders.',
      });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderType = VALID_ORDER_TYPES.includes(body.orderType as RtcOrderType)
      ? (body.orderType as RtcOrderType)
      : null;

    if (!orderType) {
      res.status(400).json({ error: 'Valid RTC orderType is required.' });
      return;
    }

    const now = new Date().toISOString();
    const docTitleDefault =
      orderType === 'INFORMATION'
        ? 'Information'
        : orderType === 'WARRANT_OF_ARREST'
        ? 'Warrant of Arrest'
        : orderType === 'SEARCH_WARRANT'
        ? 'Search Warrant'
        : 'Court Calendar';

    const caseNum = cleanOptStr(body.caseNumber, 120) || '26-0000-0';
    const order: RtcOrderDocument = {
      id: `order-${crypto.randomUUID()}`,
      orderType,
      documentTitle:
        cleanOptStr(body.documentTitle, 200) ||
        (orderType === 'COURT_CALENDAR'
          ? `${docTitleDefault} — ${cleanOptStr(body.calendarDateTime, 120) || 'Scheduled Session'}`
          : `${docTitleDefault} — ${caseNum}`),
      countryLine: cleanOptStr(body.countryLine, 160) || 'Philippine Republic Roleplay',
      departmentLine: cleanOptStr(body.departmentLine, 160) || 'Department of Justice',
      regionLine: cleanOptStr(body.regionLine, 160) || 'National Capital Judicial Region',
      caseNumber: caseNum,
      plaintiff: cleanOptStr(body.plaintiff, 200) || 'Plaintiff',
      accusedOrRespondent:
        cleanOptStr(body.accusedOrRespondent, 200) ||
        (orderType === 'SEARCH_WARRANT' ? 'Respondent' : 'Accused'),
      violationFor: cleanOptStr(body.violationFor, 500) || '',
      undersignedPosition: cleanOptStr(body.undersignedPosition, 200),
      incidentDate: cleanOptStr(body.incidentDate, 120),
      incidentAddress: cleanOptStr(body.incidentAddress, 400),
      crimeDetails: cleanOptStr(body.crimeDetails, 4000),
      bailRecommended: cleanOptStr(body.bailRecommended, 120),
      arrestName: cleanOptStr(body.arrestName, 200),
      arrestAddress: cleanOptStr(body.arrestAddress, 400),
      crimesList: cleanOptStr(body.crimesList, 2000),
      bailStatus: cleanOptStr(body.bailStatus, 160),
      issuanceDate: cleanOptStr(body.issuanceDate, 120),
      applicantName: cleanOptStr(body.applicantName, 200),
      witnessName: cleanOptStr(body.witnessName, 200),
      violationStatute: cleanOptStr(body.violationStatute, 500),
      possessionItems: cleanOptStr(body.possessionItems, 2000),
      searchLocation: cleanOptStr(body.searchLocation, 500),
      presidingJudgeHeader: cleanOptStr(body.presidingJudgeHeader, 160),
      presidingJudgeSubtitle: cleanOptStr(body.presidingJudgeSubtitle, 160),
      calendarDateTime: cleanOptStr(body.calendarDateTime, 160),
      calendarRows:
        orderType === 'COURT_CALENDAR' ? sanitizeCalendarRows(body.calendarRows) : undefined,
      signed: typeof body.signed === 'boolean' ? body.signed : false,
      signatureRotation:
        typeof body.signatureRotation === 'number' &&
        [-90, 0, 90, 180, 270].includes(body.signatureRotation)
          ? body.signatureRotation
          : 0,
      signerName: cleanOptStr(body.signerName, 140) || user.displayName,
      signerTitle:
        cleanOptStr(body.signerTitle, 140) ||
        (orderType === 'INFORMATION' ? 'Prosecutor / Position' : 'Judge'),
      createdBy: user.displayName,
      createdAt: now,
      updatedAt: now,
    };

    const db = ensureDatabase();
    db.rtcOrders.unshift(order);
    saveDatabase(db);
    res.status(201).json({ order });
  });

  app.patch('/api/rtc-orders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'RTC' && user.role !== 'ADMIN') {
      res.status(403).json({
        error:
          user.role === 'CIDG'
            ? 'CIDG Access Restriction: CIDG personnel may only download RTC Order documents.'
            : 'Access Denied: Only Regional Trial Court (RTC) personnel may edit or sign RTC Orders.',
      });
      return;
    }

    const db = ensureDatabase();
    const existing = db.rtcOrders.find((o) => o.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'RTC Order document not found.' });
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    if (VALID_ORDER_TYPES.includes(body.orderType as RtcOrderType)) {
      existing.orderType = body.orderType as RtcOrderType;
    }

    const strFields: Array<[keyof RtcOrderDocument, number]> = [
      ['documentTitle', 200],
      ['countryLine', 160],
      ['departmentLine', 160],
      ['regionLine', 160],
      ['caseNumber', 120],
      ['plaintiff', 200],
      ['accusedOrRespondent', 200],
      ['violationFor', 500],
      ['undersignedPosition', 200],
      ['incidentDate', 120],
      ['incidentAddress', 400],
      ['crimeDetails', 4000],
      ['bailRecommended', 120],
      ['arrestName', 200],
      ['arrestAddress', 400],
      ['crimesList', 2000],
      ['bailStatus', 160],
      ['issuanceDate', 120],
      ['applicantName', 200],
      ['witnessName', 200],
      ['violationStatute', 500],
      ['possessionItems', 2000],
      ['searchLocation', 500],
      ['presidingJudgeHeader', 160],
      ['presidingJudgeSubtitle', 160],
      ['calendarDateTime', 160],
      ['signerName', 140],
      ['signerTitle', 140],
    ];

    for (const [key, maxLen] of strFields) {
      const rawVal = body[key];
      if (typeof rawVal === 'string') {
        (existing as unknown as Record<string, unknown>)[key] = rawVal.trim().slice(0, maxLen);
      }
    }

    if (Array.isArray(body.calendarRows)) {
      existing.calendarRows = sanitizeCalendarRows(body.calendarRows);
    }
    if (typeof body.signed === 'boolean') {
      existing.signed = body.signed;
    }
    if (
      typeof body.signatureRotation === 'number' &&
      [-90, 0, 90, 180, 270].includes(body.signatureRotation)
    ) {
      existing.signatureRotation = body.signatureRotation;
    }

    existing.updatedAt = new Date().toISOString();
    saveDatabase(db);
    res.json({ order: existing });
  });

  app.delete('/api/rtc-orders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (user.role !== 'RTC' && user.role !== 'ADMIN') {
      res.status(403).json({
        error: 'Access Denied: Only Regional Trial Court (RTC) personnel may delete RTC Orders.',
      });
      return;
    }
    const db = ensureDatabase();
    const index = db.rtcOrders.findIndex((o) => o.id === req.params.id);
    if (index === -1) {
      res.status(404).json({ error: 'RTC Order document not found.' });
      return;
    }
    db.rtcOrders.splice(index, 1);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Security Shield Management Console (Owner / ADMIN + DOJ read-only overview)
  app.get('/api/security/overview', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    const isAuthorizedViewer =
      req.authOwnerVerified || user.role === 'ADMIN' || user.username === 'doj#prrp';
    if (!isAuthorizedViewer) {
      res.status(403).json({
        error: `Access Denied: Security Shield telemetry is restricted to ${SECURITY_OWNER_EMAIL} and DOJ Command.`,
      });
      return;
    }
    const db = ensureDatabase();
    const pendingAlertCount = db.security.incidents.filter((i) => !i.emailedToOwner).length;
    res.json({
      ownerEmail: SECURITY_OWNER_EMAIL,
      bannedDevices: db.security.bannedDevices,
      incidents: db.security.incidents,
      pendingAlertCount,
    });
  });

  app.post('/api/security/ban', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!req.authOwnerVerified && user.role !== 'ADMIN') {
      res.status(403).json({
        error: `Only the verified Security Owner (${SECURITY_OWNER_EMAIL}) or Administrator may issue device bans.`,
      });
      return;
    }
    const { deviceId, deviceFingerprint, ipAddress, reason, username } = req.body ?? {};
    if (!isNonEmptyString(reason, 300)) {
      res.status(400).json({ error: 'A security ban reason is required.' });
      return;
    }
    if (
      !isNonEmptyString(deviceId, 96) &&
      !isNonEmptyString(deviceFingerprint, 128) &&
      !isNonEmptyString(ipAddress, 80)
    ) {
      res.status(400).json({
        error: 'Provide at least a Device ID, Device Fingerprint, or IP Address to ban.',
      });
      return;
    }

    const db = ensureDatabase();
    const manualDevice: ClientDeviceInfo = {
      deviceId: sanitizeHeaderToken(deviceId, 96),
      deviceFingerprint: sanitizeHeaderToken(deviceFingerprint, 128),
      ipAddress: typeof ipAddress === 'string' ? ipAddress.trim().slice(0, 80) : '',
      userAgent: 'Manual Owner Ban',
      trackingKey: sanitizeHeaderToken(deviceFingerprint || deviceId, 128) || 'manual',
    };

    const { ban } = autoBanDevice(db, manualDevice, {
      category: 'MANUAL_BAN',
      reason: reason.trim(),
      route: '/api/security/ban',
      attemptedUsername: typeof username === 'string' ? username.trim().slice(0, 64) : undefined,
    });

    res.status(201).json({ banRecord: ban });
  });

  app.post('/api/security/unban/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!req.authOwnerVerified && user.role !== 'ADMIN') {
      res.status(403).json({
        error: `Only the verified Security Owner (${SECURITY_OWNER_EMAIL}) or Administrator may unban devices.`,
      });
      return;
    }
    const db = ensureDatabase();
    const ban = db.security.bannedDevices.find((b) => b.id === req.params.id);
    if (!ban) {
      res.status(404).json({ error: 'Ban record not found.' });
      return;
    }
    ban.active = false;
    saveDatabase(db);
    res.json({ banRecord: ban });
  });

  app.post('/api/security/mark-emailed', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!req.authOwnerVerified && user.role !== 'ADMIN') {
      res.status(403).json({
        error: `Only the verified Security Owner (${SECURITY_OWNER_EMAIL}) or Administrator may update alert dispatch status.`,
      });
      return;
    }
    const db = ensureDatabase();
    const ids = Array.isArray((req.body ?? {}).incidentIds)
      ? ((req.body as { incidentIds: unknown[] }).incidentIds.filter(
          (v): v is string => typeof v === 'string'
        ))
      : null;

    for (const inc of db.security.incidents) {
      if (!ids || ids.includes(inc.id)) {
        inc.emailedToOwner = true;
      }
    }
    for (const ban of db.security.bannedDevices) {
      ban.emailedToOwner = true;
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Vite dev middleware or production static assets
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PRRP Justice Workstation server running on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
