import type {
  BannedDeviceRecord,
  CaseRecord,
  CaseStage,
  CourtCalendarRow,
  DiscordInquiry,
  EvidenceItem,
  PublicUser,
  RtcOrderDocument,
  RtcOrderType,
  SecurityIncidentCategory,
  SecurityIncidentRecord,
  SecurityOverviewResponse,
  UserRole,
} from '../types.ts';
import {
  hashPasswordPbkdf2,
  randomHex,
  verifyPasswordRecord,
} from './browserCrypto.ts';
import {
  getDeviceIdentity,
  setCachedDeviceBanReceipt,
} from './deviceSecurity.ts';

const DB_STORAGE_KEY = 'prrp_workstation_db_v1';
const OWNER_SECURITY_EMAIL = 'gemsonmangaba831@gmail.com';

interface StoredUser extends PublicUser {
  passwordSalt: string;
  passwordHash: string;
  passwordAlgo: 'scrypt' | 'pbkdf2';
  allowedRoles?: UserRole[];
  ownerClaimed?: boolean;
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

interface SessionRecord {
  userId: string;
  ownerVerified: boolean;
  exp: number;
}

const VALID_ROLES: UserRole[] = [
  'ADMIN',
  'CIDG',
  'RTC',
  'SUPREME_COURT',
  'DOJ',
  'CITIZEN',
];

const VALID_ORDER_TYPES: RtcOrderType[] = [
  'INFORMATION',
  'WARRANT_OF_ARREST',
  'SEARCH_WARRANT',
  'COURT_CALENDAR',
];

// Keep active sessions in memory (mirrors token in React state)
const activeSessions = new Map<string, SessionRecord>();
const registerTimestamps = new Map<string, number[]>();
const failedLoginTimestamps = new Map<string, number[]>();
const submissionTracker = new Map<string, Array<{ ts: number; sig: string }>>();

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${randomHex(6)}`;
}

export function getDepartmentLabel(role: UserRole): string {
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

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9._#@-]/g, '');
}

function createInitialUsers(): StoredUser[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'usr-owner-gemson',
      username: OWNER_SECURITY_EMAIL,
      displayName: 'Gemson Mangaba (Security Owner)',
      badgeId: 'DOJ-OWNER-001',
      role: 'ADMIN',
      department: getDepartmentLabel('ADMIN'),
      discordHandle: '@gemson.prrp',
      email: OWNER_SECURITY_EMAIL,
      createdAt: now,
      passwordSalt: 'e30d9ca95c8975e45e5758477a0a8f9c',
      passwordHash:
        '32387a563f60f0dddb70340282bf1e88b0f75bdd163edef9bc65bf8da5e8b381',
      passwordAlgo: 'pbkdf2',
      allowedRoles: ['ADMIN'],
      ownerClaimed: true,
    },
    {
      id: 'usr-4cc4b7c2-90c2-40d3-90a3-74d2b78130fc',
      username: 'doj#prrp',
      displayName: 'Sec. Isko Moreno',
      badgeId: 'DOJ-SC-001',
      role: 'DOJ',
      department: getDepartmentLabel('DOJ'),
      discordHandle: '@isko.moreno.prrp',
      createdAt: now,
      passwordSalt: '6ae9489c79bfd1d0ae4e57cfa5361601',
      passwordHash:
        '34b1f8e1c4759462a03191d8b0e5db277142a02c537b9c8f10845ccd3ae84ac191eea92675171b22d33f13062df066fde3d5ccad8add492d1257f04f5e1162f6',
      passwordAlgo: 'scrypt',
      allowedRoles: ['DOJ', 'SUPREME_COURT'],
    },
    {
      id: 'usr-d6e36a78-645f-4dcc-9475-121e940bc7de',
      username: 'rtc#prrp',
      displayName: 'PJ Gems Defensor',
      badgeId: 'RTC-NCR-001',
      role: 'RTC',
      department: getDepartmentLabel('RTC'),
      discordHandle: '@pj.gems.defensor.prrp',
      createdAt: now,
      passwordSalt: '500970b1e050cb88f7a12d8eccbdf6f4',
      passwordHash:
        'ecfcf308fa02e59607a86009020a1b9698ce522e761ee236b2938632367add21c433bf66ce2d1b2b898d0f22a0a70cba6668bf43f888867ea729d30b03cfe96a',
      passwordAlgo: 'scrypt',
      allowedRoles: ['RTC'],
    },
    {
      id: 'usr-8723948c-11e3-4f03-b550-784270f80c97',
      username: 'cidg#prrp',
      displayName: 'CIDG Command Officer',
      badgeId: 'CIDG-001',
      role: 'CIDG',
      department: getDepartmentLabel('CIDG'),
      discordHandle: '@cidg.prrp',
      createdAt: now,
      passwordSalt: '3a98a906938c6da90359f8eb5a5ba61e',
      passwordHash:
        '4a086d6a972881c4fba42dacccc4a79d8cfe57b62dcd68d371767858626a11baa6281d879d7dd6cf544eeabbfedaa2412e31f636a8a52b39d3c85b1f7e2b9ec0',
      passwordAlgo: 'scrypt',
      allowedRoles: ['CIDG'],
    },
    {
      id: 'usr-3438f9ab-fc3c-47b8-8470-845aff774166',
      username: 'citizen_guest',
      displayName: 'Juan Dela Cruz',
      badgeId: 'CIT-1042',
      role: 'CITIZEN',
      department: getDepartmentLabel('CITIZEN'),
      discordHandle: '@juan.prrp',
      createdAt: now,
      passwordSalt: '7049279ff10b04852ca23d4a3535a84a',
      passwordHash:
        'c08a755f01147091697e23d9b37317bbcd62b032b60390cb8a87790888ad2993bc3d2f667d9d68e90a5e69ec05f3d144e230a91ddd75ce7c564aef1a0b33f38c',
      passwordAlgo: 'scrypt',
      allowedRoles: ['CITIZEN'],
    },
  ];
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
      cidgPaperTitle:
        'CIDG Final Investigative Report No. 2026-104 (Bribery & Record Manipulation)',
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

function ensurePreconfiguredDefaults(db: DatabaseSchema): boolean {
  let changed = false;
  const seedUsers = createInitialUsers();
  for (const seed of seedUsers) {
    const existing = db.users.find(
      (u) =>
        u.id === seed.id ||
        u.username === seed.username ||
        (seed.email && u.email?.toLowerCase() === seed.email.toLowerCase())
    );
    if (!existing) {
      db.users.push(seed);
      changed = true;
    } else if (
      seed.id === 'usr-owner-gemson' &&
      (!existing.passwordHash || existing.ownerClaimed === false)
    ) {
      existing.username = seed.username;
      existing.email = seed.email;
      existing.role = 'ADMIN';
      existing.department = getDepartmentLabel('ADMIN');
      existing.allowedRoles = ['ADMIN'];
      existing.passwordSalt = seed.passwordSalt;
      existing.passwordHash = seed.passwordHash;
      existing.passwordAlgo = 'pbkdf2';
      existing.ownerClaimed = true;
      changed = true;
    }
  }
  return changed;
}

function loadDatabase(): DatabaseSchema {
  let db: DatabaseSchema | null = null;
  let shouldSave = false;

  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      const hasUsers = Array.isArray(parsed.users);
      const hasCases = Array.isArray(parsed.cases);
      const hasOrders = Array.isArray(parsed.rtcOrders);
      const hasSecurity =
        parsed.security &&
        Array.isArray(parsed.security.bannedDevices) &&
        Array.isArray(parsed.security.incidents);

      db = {
        users: hasUsers ? parsed.users! : createInitialUsers(),
        cases: hasCases ? parsed.cases! : createInitialCases(),
        inquiries: Array.isArray(parsed.inquiries) ? parsed.inquiries : [],
        rtcOrders: hasOrders ? parsed.rtcOrders! : createInitialRtcOrders(),
        security: hasSecurity
          ? {
              bannedDevices: parsed.security!.bannedDevices,
              incidents: parsed.security!.incidents,
            }
          : { bannedDevices: [], incidents: [] },
      };

      if (!hasUsers || !hasCases || !hasOrders || !hasSecurity) {
        shouldSave = true;
      }
    }
  } catch {
    db = null;
  }

  if (!db) {
    db = {
      users: createInitialUsers(),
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

  if (ensurePreconfiguredDefaults(db)) {
    shouldSave = true;
  }

  if (shouldSave) {
    saveDatabase(db);
  }

  return db;
}

function saveDatabase(db: DatabaseSchema): void {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors
  }
}

// ---------- SECURITY ENGINE (CLIENT-SIDE) ----------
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

function detectExploitString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  for (const pat of EXPLOIT_PATTERNS) {
    if (pat.regex.test(value)) return pat.label;
  }
  return null;
}

function findActiveBan(
  db: DatabaseSchema,
  deviceId: string,
  deviceFingerprint: string
): BannedDeviceRecord | undefined {
  return db.security.bannedDevices.find((ban) => {
    if (!ban.active) return false;
    if (ban.deviceId && deviceId && ban.deviceId === deviceId) return true;
    if (ban.deviceFingerprint && deviceFingerprint && ban.deviceFingerprint === deviceFingerprint) {
      return true;
    }
    return false;
  });
}

function triggerBanError(ban: BannedDeviceRecord): never {
  setCachedDeviceBanReceipt({
    id: ban.id,
    category: ban.category,
    reason: ban.reason,
    bannedAt: ban.bannedAt,
    ownerEmail: OWNER_SECURITY_EMAIL,
  });
  throw new Error(
    `DEVICE PERMANENTLY BANNED: ${ban.reason} Contact ${OWNER_SECURITY_EMAIL} to request an administrative review.`
  );
}

function recordSecurityBan(
  db: DatabaseSchema,
  device: { deviceId: string; deviceFingerprint: string },
  opts: {
    category: SecurityIncidentCategory;
    severity?: 'HIGH' | 'CRITICAL';
    reason: string;
    route: string;
    attemptedUsername?: string;
  }
): BannedDeviceRecord {
  const now = new Date().toISOString();
  const incident: SecurityIncidentRecord = {
    id: generateId('sec'),
    category: opts.category,
    severity: opts.severity || 'CRITICAL',
    summary: opts.reason.slice(0, 320),
    route: opts.route,
    deviceId: device.deviceId,
    deviceFingerprint: device.deviceFingerprint,
    ipAddress: 'client-browser',
    attemptedUsername: opts.attemptedUsername?.slice(0, 64),
    autoBanned: true,
    emailedToOwner: false,
    createdAt: now,
  };
  db.security.incidents.unshift(incident);
  if (db.security.incidents.length > 250) {
    db.security.incidents.length = 250;
  }

  let banRecord = findActiveBan(db, device.deviceId, device.deviceFingerprint);
  if (banRecord) {
    banRecord.reason = opts.reason.slice(0, 320);
    banRecord.category = opts.category;
    banRecord.lastAttemptedUsername = opts.attemptedUsername || banRecord.lastAttemptedUsername;
    banRecord.bannedAt = now;
  } else {
    banRecord = {
      id: generateId('ban'),
      deviceId: device.deviceId,
      deviceFingerprint: device.deviceFingerprint,
      ipAddress: 'client-browser',
      reason: opts.reason.slice(0, 320),
      category: opts.category,
      lastAttemptedUsername: opts.attemptedUsername?.slice(0, 64),
      userAgent: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 180) : 'Browser',
      bannedAt: now,
      active: true,
      emailedToOwner: false,
    };
    db.security.bannedDevices.unshift(banRecord);
    if (db.security.bannedDevices.length > 500) {
      db.security.bannedDevices.length = 500;
    }
  }

  saveDatabase(db);
  return banRecord;
}

function recordFailedAuthAttempt(
  db: DatabaseSchema,
  device: { deviceId: string; deviceFingerprint: string },
  route: string,
  username: string
): BannedDeviceRecord | undefined {
  const now = Date.now();
  const key = device.deviceFingerprint || device.deviceId;
  const prev = (failedLoginTimestamps.get(key) || []).filter((ts) => now - ts <= 5 * 60 * 1000);
  prev.push(now);
  failedLoginTimestamps.set(key, prev);

  if (prev.length >= 5) {
    return recordSecurityBan(db, device, {
      category: 'BRUTE_FORCE',
      reason: `Automatic device ban: ${prev.length} failed login or unauthorized role probes within 5 minutes.`,
      route,
      attemptedUsername: username,
    });
  }
  return undefined;
}

function issueSessionToken(user: StoredUser, ownerVerified = false): string {
  const token = `prrp-${generateId('tok')}`;
  activeSessions.set(token, {
    userId: user.id,
    ownerVerified,
    exp: Date.now() + 1000 * 60 * 60 * 12,
  });
  return token;
}

function requireSession(token: string | null | undefined): {
  db: DatabaseSchema;
  user: StoredUser;
  ownerVerified: boolean;
} {
  if (!token) {
    throw new Error('Authentication required.');
  }
  const session = activeSessions.get(token);
  if (!session || Date.now() > session.exp) {
    activeSessions.delete(token);
    throw new Error('Invalid or expired session. Please sign in again.');
  }
  const db = loadDatabase();
  const user = db.users.find((u) => u.id === session.userId);
  if (!user) {
    throw new Error('User account no longer exists.');
  }
  return { db, user, ownerVerified: session.ownerVerified };
}

async function assertDeviceNotBanned(
  db: DatabaseSchema,
  route: string,
  fieldsToScan: unknown[] = [],
  attemptedUsername?: string
): Promise<{ deviceId: string; deviceFingerprint: string }> {
  const device = await getDeviceIdentity();
  const activeBan = findActiveBan(db, device.deviceId, device.deviceFingerprint);
  if (activeBan) {
    triggerBanError(activeBan);
  }
  for (const field of fieldsToScan) {
    const hit = detectExploitString(field);
    if (hit) {
      const ban = recordSecurityBan(db, device, {
        category: 'HACK_ATTEMPT',
        reason: `Automatic device ban: Exploit payload blocked (${hit}).`,
        route,
        attemptedUsername,
      });
      triggerBanError(ban);
    }
  }
  return device;
}

// ---------- PRE-AUTH STATUS & SECURITY OWNER ----------
export async function localGetLoginStatus(): Promise<{
  banned: boolean;
  ownerEmail: string;
  ownerClaimed: boolean;
  banRecord?: {
    id: string;
    category: SecurityIncidentCategory;
    reason: string;
    bannedAt: string;
  };
}> {
  const db = loadDatabase();
  const device = await getDeviceIdentity();
  const activeBan = findActiveBan(db, device.deviceId, device.deviceFingerprint);
  const owner = db.users.find(
    (u) =>
      u.id === 'usr-owner-gemson' ||
      (u.role === 'ADMIN' && u.email?.toLowerCase() === OWNER_SECURITY_EMAIL)
  );

  return {
    banned: Boolean(activeBan),
    ownerEmail: OWNER_SECURITY_EMAIL,
    ownerClaimed: Boolean(owner && owner.ownerClaimed !== false && owner.passwordHash),
    banRecord: activeBan
      ? {
          id: activeBan.id,
          category: activeBan.category,
          reason: activeBan.reason,
          bannedAt: activeBan.bannedAt,
        }
      : undefined,
  };
}

export async function localOwnerAccess(params: {
  email: string;
  password: string;
}): Promise<{ token: string; user: PublicUser }> {
  const db = loadDatabase();
  const device = await getDeviceIdentity();
  const email = params.email.trim().toLowerCase();
  const password = params.password.trim();

  if (!email || !password) {
    throw new Error('Security Owner email and password are required.');
  }
  if (email !== OWNER_SECURITY_EMAIL) {
    const ban = recordFailedAuthAttempt(db, device, 'security/owner-login', email);
    if (ban) triggerBanError(ban);
    throw new Error(
      `Access Denied: Security Owner console is strictly linked to ${OWNER_SECURITY_EMAIL}.`
    );
  }

  let ownerUser = db.users.find(
    (u) =>
      u.id === 'usr-owner-gemson' ||
      (u.role === 'ADMIN' && u.email?.toLowerCase() === OWNER_SECURITY_EMAIL)
  );

  const isClaimed = Boolean(ownerUser && ownerUser.ownerClaimed !== false && ownerUser.passwordHash);

  if (!isClaimed) {
    if (password.length < 8) {
      throw new Error('Owner security password must be at least 8 characters.');
    }
    const { salt, hash } = await hashPasswordPbkdf2(password);
    if (!ownerUser) {
      ownerUser = {
        id: 'usr-owner-gemson',
        username: OWNER_SECURITY_EMAIL,
        displayName: 'Gemson Mangaba (Security Owner)',
        badgeId: 'DOJ-OWNER-001',
        role: 'ADMIN',
        department: getDepartmentLabel('ADMIN'),
        discordHandle: '@gemson.prrp',
        email: OWNER_SECURITY_EMAIL,
        createdAt: new Date().toISOString(),
        passwordSalt: salt,
        passwordHash: hash,
        passwordAlgo: 'pbkdf2',
        allowedRoles: ['ADMIN'],
        ownerClaimed: true,
      };
      db.users.push(ownerUser);
    } else {
      ownerUser.passwordSalt = salt;
      ownerUser.passwordHash = hash;
      ownerUser.passwordAlgo = 'pbkdf2';
      ownerUser.ownerClaimed = true;
      ownerUser.role = 'ADMIN';
      ownerUser.department = getDepartmentLabel('ADMIN');
    }
    saveDatabase(db);
  } else {
    const ok = await verifyPasswordRecord(
      password,
      ownerUser!.passwordSalt,
      ownerUser!.passwordHash,
      ownerUser!.passwordAlgo || 'pbkdf2'
    );
    if (!ok) {
      const ban = recordFailedAuthAttempt(db, device, 'security/owner-login', email);
      if (ban) triggerBanError(ban);
      throw new Error('Invalid Security Owner password.');
    }
  }

  failedLoginTimestamps.delete(device.deviceFingerprint || device.deviceId);
  const token = issueSessionToken(ownerUser!, true);
  return { token, user: toPublicUser(ownerUser!) };
}

// ---------- AUTHENTICATION (SIGN IN & REGISTER) ----------
export async function localAuthLogin(params: {
  username: string;
  password: string;
  requestedRole?: UserRole;
}): Promise<{ token: string; user: PublicUser }> {
  const db = loadDatabase();
  const rawUser = params.username.trim();
  const password = params.password.trim();
  const normalized = normalizeUsername(rawUser);

  const device = await assertDeviceNotBanned(
    db,
    'auth/login',
    [rawUser, password],
    normalized
  );

  if (!rawUser || !password) {
    throw new Error('Username and password are required.');
  }

  // Find user by username, email, or owner alias ('owner.gemson')
  const user = db.users.find((u) => {
    if (u.username.toLowerCase() === normalized) return true;
    if (u.email && u.email.toLowerCase() === normalized) return true;
    if (
      u.id === 'usr-owner-gemson' &&
      (normalized === 'owner.gemson' || normalized === OWNER_SECURITY_EMAIL)
    ) {
      return true;
    }
    return false;
  });

  if (!user) {
    const ban = recordFailedAuthAttempt(db, device, 'auth/login', normalized);
    if (ban) triggerBanError(ban);
    throw new Error('Invalid username or password.');
  }

  if (user.id === 'usr-owner-gemson' && (user.ownerClaimed === false || !user.passwordHash)) {
    throw new Error(
      `Security Owner account (${OWNER_SECURITY_EMAIL}) is not activated yet. Click "Security Owner Access (${OWNER_SECURITY_EMAIL})" below to set your password first.`
    );
  }

  const validPw = await verifyPasswordRecord(
    password,
    user.passwordSalt,
    user.passwordHash,
    user.passwordAlgo || 'pbkdf2'
  );

  if (!validPw) {
    const ban = recordFailedAuthAttempt(db, device, 'auth/login', normalized);
    if (ban) triggerBanError(ban);
    throw new Error('Invalid username or password.');
  }

  const desiredRole = params.requestedRole;
  const permittedRoles = user.allowedRoles && user.allowedRoles.length > 0
    ? user.allowedRoles
    : [user.role];

  if (desiredRole && desiredRole !== user.role && !permittedRoles.includes(desiredRole)) {
    if (user.role !== 'ADMIN') {
      const ban = recordFailedAuthAttempt(db, device, 'auth/login', normalized);
      if (ban) triggerBanError(ban);
      throw new Error(
        `Access Denied: Account "${user.username}" is assigned to ${user.role}, not ${desiredRole}.`
      );
    }
  }

  if (desiredRole && permittedRoles.includes(desiredRole) && user.role !== desiredRole) {
    user.role = desiredRole;
    user.department = getDepartmentLabel(desiredRole);
    saveDatabase(db);
  }

  failedLoginTimestamps.delete(device.deviceFingerprint || device.deviceId);
  const isOwner = user.role === 'ADMIN' && user.email?.toLowerCase() === OWNER_SECURITY_EMAIL;
  const token = issueSessionToken(user, isOwner);
  return { token, user: toPublicUser(user) };
}

export async function localAuthRegister(params: {
  username: string;
  department: Exclude<UserRole, 'ADMIN'>;
  password: string;
}): Promise<{ token: string; user: PublicUser }> {
  const db = loadDatabase();
  const rawUsername = params.username.trim();
  const password = params.password.trim();
  const normalized = normalizeUsername(rawUsername);

  const device = await assertDeviceNotBanned(
    db,
    'auth/register',
    [rawUsername, password],
    normalized
  );

  if (!rawUsername || !password) {
    throw new Error('Username, department, and password are required.');
  }
  if (normalized.length < 3) {
    throw new Error('Username must contain at least 3 valid characters.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const selectedRole: UserRole = VALID_ROLES.includes(params.department)
    ? params.department
    : 'CITIZEN';

  // Official credentials verification if registering under reserved official usernames
  const reservedOfficialUser = db.users.find(
    (u) =>
      (u.username === 'doj#prrp' || u.username === 'rtc#prrp' || u.username === 'cidg#prrp') &&
      u.username === normalized
  );

  if (selectedRole !== 'CITIZEN') {
    if (!reservedOfficialUser) {
      throw new Error(
        'Agency roles (DOJ, Supreme Court, RTC, CIDG) must be assigned by the Administrator in the Admin Account Manager. Register as Citizen / Public Visitor first, or sign in with your official agency account.'
      );
    }
    const allowed = reservedOfficialUser.allowedRoles || [reservedOfficialUser.role];
    const ok = await verifyPasswordRecord(
      password,
      reservedOfficialUser.passwordSalt,
      reservedOfficialUser.passwordHash,
      reservedOfficialUser.passwordAlgo || 'scrypt'
    );
    if (!allowed.includes(selectedRole) || !ok) {
      const ban = recordFailedAuthAttempt(db, device, 'auth/register', normalized);
      if (ban) triggerBanError(ban);
      throw new Error(
        `Access Denied: Invalid official credentials for ${reservedOfficialUser.username.toUpperCase()}.`
      );
    }
    reservedOfficialUser.role = selectedRole;
    reservedOfficialUser.department = getDepartmentLabel(selectedRole);
    saveDatabase(db);
    const token = issueSessionToken(reservedOfficialUser, false);
    return { token, user: toPublicUser(reservedOfficialUser) };
  }

  if (
    normalized === 'doj#prrp' ||
    normalized === 'rtc#prrp' ||
    normalized === 'cidg#prrp' ||
    normalized === 'admin' ||
    normalized === OWNER_SECURITY_EMAIL
  ) {
    throw new Error('That username is reserved for authorized agency personnel.');
  }

  if (db.users.some((u) => u.username.toLowerCase() === normalized)) {
    throw new Error('That username is already registered.');
  }

  const nowMs = Date.now();
  const key = device.deviceFingerprint || device.deviceId;
  const recentRegs = (registerTimestamps.get(key) || []).filter(
    (ts) => nowMs - ts <= 10 * 60 * 1000
  );
  if (recentRegs.length >= 5) {
    const ban = recordSecurityBan(db, device, {
      category: 'RAID_FLOOD',
      reason: 'Automatic device ban: Rapid multi-account creation / raid attempt blocked.',
      route: 'auth/register',
      attemptedUsername: normalized,
    });
    triggerBanError(ban);
  }
  recentRegs.push(nowMs);
  registerTimestamps.set(key, recentRegs);

  const { salt, hash } = await hashPasswordPbkdf2(password);
  const newUser: StoredUser = {
    id: generateId('usr'),
    username: normalized,
    displayName: rawUsername,
    badgeId: `CIT-${Math.floor(1000 + Math.random() * 9000)}`,
    role: 'CITIZEN',
    department: getDepartmentLabel('CITIZEN'),
    discordHandle: `@${normalized.replace(/[^a-z0-9._-]/g, '')}.prrp`,
    createdAt: new Date().toISOString(),
    passwordSalt: salt,
    passwordHash: hash,
    passwordAlgo: 'pbkdf2',
    allowedRoles: ['CITIZEN'],
    createdFromDeviceFp: device.deviceFingerprint,
  };

  db.users.push(newUser);
  saveDatabase(db);

  const token = issueSessionToken(newUser, false);
  return { token, user: toPublicUser(newUser) };
}

export async function localSwitchDojScRole(
  token: string,
  targetRole: 'DOJ' | 'SUPREME_COURT'
): Promise<{ token: string; user: PublicUser }> {
  const { db, user, ownerVerified } = requireSession(token);
  const allowed = user.allowedRoles || [user.role];
  if (user.username !== 'doj#prrp' && !allowed.includes(targetRole)) {
    throw new Error(
      'Only authorized DOJ / Supreme Court accounts may switch between DOJ and Supreme Court roles.'
    );
  }
  user.role = targetRole;
  user.department = getDepartmentLabel(targetRole);
  saveDatabase(db);
  const nextToken = issueSessionToken(user, ownerVerified);
  return { token: nextToken, user: toPublicUser(user) };
}

export async function localChangeOwnPassword(
  token: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const { db, user } = requireSession(token);
  if (newPassword.trim().length < 6) {
    throw new Error('New password must be at least 6 characters.');
  }
  const ok = await verifyPasswordRecord(
    currentPassword.trim(),
    user.passwordSalt,
    user.passwordHash,
    user.passwordAlgo || 'pbkdf2'
  );
  if (!ok) {
    throw new Error('Current password is incorrect.');
  }
  const { salt, hash } = await hashPasswordPbkdf2(newPassword.trim());
  user.passwordSalt = salt;
  user.passwordHash = hash;
  user.passwordAlgo = 'pbkdf2';
  saveDatabase(db);
}

// ---------- ADMIN ACCOUNT MANAGER (ADD / EDIT / DELETE / ROLES) ----------
export async function localAdminListUsers(token: string): Promise<PublicUser[]> {
  const { db, user } = requireSession(token);
  if (user.role !== 'ADMIN') {
    throw new Error('Administrator access required.');
  }
  return db.users.map(toPublicUser);
}

export async function localAdminCreateUser(
  token: string,
  payload: {
    displayName: string;
    username: string;
    password: string;
    role: UserRole;
    badgeId?: string;
    discordHandle?: string;
    email?: string;
  }
): Promise<PublicUser> {
  const { db, user } = requireSession(token);
  if (user.role !== 'ADMIN') {
    throw new Error('Administrator access required.');
  }

  const displayName = payload.displayName.trim();
  const normalized = normalizeUsername(payload.username);
  const password = payload.password.trim();
  const role = payload.role;

  if (!displayName || normalized.length < 3 || !VALID_ROLES.includes(role)) {
    throw new Error('Valid display name, username (3+ chars), and role are required.');
  }
  if (password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  if (db.users.some((u) => u.username.toLowerCase() === normalized)) {
    throw new Error('Username already exists.');
  }

  const { salt, hash } = await hashPasswordPbkdf2(password);
  const allowedRoles: UserRole[] =
    role === 'DOJ' || role === 'SUPREME_COURT'
      ? ['DOJ', 'SUPREME_COURT']
      : [role];

  const created: StoredUser = {
    id: generateId('usr'),
    username: normalized,
    displayName,
    badgeId:
      payload.badgeId && payload.badgeId.trim()
        ? payload.badgeId.trim()
        : `${role}-${Math.floor(100 + Math.random() * 900)}`,
    role,
    department: getDepartmentLabel(role),
    discordHandle:
      payload.discordHandle && payload.discordHandle.trim()
        ? payload.discordHandle.trim()
        : `@${normalized.replace(/[^a-z0-9._-]/g, '')}.prrp`,
    email: payload.email?.trim() || undefined,
    createdAt: new Date().toISOString(),
    passwordSalt: salt,
    passwordHash: hash,
    passwordAlgo: 'pbkdf2',
    allowedRoles,
    ownerClaimed: role === 'ADMIN' ? true : undefined,
  };

  db.users.push(created);
  saveDatabase(db);
  return toPublicUser(created);
}

export async function localAdminUpdateUser(
  token: string,
  targetUserId: string,
  updates: {
    displayName?: string;
    username?: string;
    role?: UserRole;
    badgeId?: string;
    department?: string;
    discordHandle?: string;
    email?: string;
    newPassword?: string;
  }
): Promise<{ updatedUser: PublicUser; updatedCurrentSession?: { token: string; user: PublicUser } }> {
  const { db, user: actor, ownerVerified } = requireSession(token);
  if (actor.role !== 'ADMIN') {
    throw new Error('Administrator access required.');
  }

  const target = db.users.find((u) => u.id === targetUserId);
  if (!target) {
    throw new Error('User account not found.');
  }

  if (updates.username !== undefined) {
    const normalized = normalizeUsername(updates.username);
    if (normalized.length < 3) {
      throw new Error('Username must contain at least 3 valid characters.');
    }
    const conflict = db.users.find(
      (u) => u.id !== target.id && u.username.toLowerCase() === normalized
    );
    if (conflict) {
      throw new Error('Another account already uses that username.');
    }
    target.username = normalized;
  }

  if (updates.displayName !== undefined && updates.displayName.trim()) {
    target.displayName = updates.displayName.trim();
  }

  if (updates.role !== undefined && VALID_ROLES.includes(updates.role)) {
    if (target.id === actor.id && updates.role !== 'ADMIN') {
      throw new Error('You cannot demote your own currently signed-in Administrator session.');
    }
    target.role = updates.role;
    target.department =
      updates.department && updates.department.trim()
        ? updates.department.trim()
        : getDepartmentLabel(updates.role);
    target.allowedRoles =
      target.username === 'doj#prrp' || updates.role === 'DOJ' || updates.role === 'SUPREME_COURT'
        ? ['DOJ', 'SUPREME_COURT']
        : [updates.role];
  } else if (updates.department !== undefined && updates.department.trim()) {
    target.department = updates.department.trim();
  }

  if (updates.badgeId !== undefined && updates.badgeId.trim()) {
    target.badgeId = updates.badgeId.trim();
  }

  if (updates.discordHandle !== undefined && updates.discordHandle.trim()) {
    target.discordHandle = updates.discordHandle.trim();
  }

  if (updates.email !== undefined) {
    target.email = updates.email.trim() || undefined;
  }

  if (updates.newPassword !== undefined && updates.newPassword.trim().length > 0) {
    if (updates.newPassword.trim().length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }
    const { salt, hash } = await hashPasswordPbkdf2(updates.newPassword.trim());
    target.passwordSalt = salt;
    target.passwordHash = hash;
    target.passwordAlgo = 'pbkdf2';
    if (target.id === 'usr-owner-gemson') {
      target.ownerClaimed = true;
    }
  }

  saveDatabase(db);
  const publicTarget = toPublicUser(target);

  if (target.id === actor.id) {
    const nextToken = issueSessionToken(target, ownerVerified);
    return {
      updatedUser: publicTarget,
      updatedCurrentSession: { token: nextToken, user: publicTarget },
    };
  }

  return { updatedUser: publicTarget };
}

export async function localAdminDeleteUser(
  token: string,
  targetUserId: string
): Promise<void> {
  const { db, user: actor } = requireSession(token);
  if (actor.role !== 'ADMIN') {
    throw new Error('Administrator access required.');
  }
  if (targetUserId === actor.id) {
    throw new Error('You cannot delete your currently signed-in Administrator account.');
  }
  const idx = db.users.findIndex((u) => u.id === targetUserId);
  if (idx === -1) {
    throw new Error('User account not found.');
  }
  db.users.splice(idx, 1);
  saveDatabase(db);
}

// ---------- CASES WORKFLOW ----------
export async function localListCases(token: string): Promise<CaseRecord[]> {
  const { db } = requireSession(token);
  return [...db.cases].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function localCreateCase(
  token: string,
  payload: {
    criminalCaseNo?: string;
    title: string;
    complainant?: string;
    respondent: string;
    incidentDate?: string;
    incidentLocation?: string;
    citedSections?: string[];
    cidgPaperTitle?: string;
    cidgReportBody?: string;
    evidenceSummary?: string;
    evidenceItems?: EvidenceItem[];
    destination: 'RTC' | 'DOJ' | 'SUPREME_COURT';
    caseListingOnly?: boolean;
  }
): Promise<CaseRecord> {
  const { db, user } = requireSession(token);
  if (!['CIDG', 'RTC', 'DOJ', 'ADMIN'].includes(user.role)) {
    throw new Error(
      'Access Denied: Only authorized CIDG, RTC, or DOJ personnel may submit case filings.'
    );
  }
  if (payload.destination === 'SUPREME_COURT') {
    throw new Error(
      'Anti-Bypass Policy: CIDG cannot submit cases directly to the Supreme Court. Cases must be routed to the Department of Justice or Regional Trial Court.'
    );
  }
  if (payload.destination !== 'RTC' && payload.destination !== 'DOJ') {
    throw new Error(
      'Destination must be either RTC (Regional Trial Court) or DOJ (Department of Justice).'
    );
  }

  const isCaseListingOnly = payload.caseListingOnly === true;
  if (
    !payload.title.trim() ||
    !payload.respondent.trim() ||
    (!isCaseListingOnly && (!payload.cidgPaperTitle?.trim() || !payload.cidgReportBody?.trim()))
  ) {
    throw new Error(
      isCaseListingOnly
        ? 'Case title and name of accused are required.'
        : 'Case title, name of accused, paper title, and investigative report body are required.'
    );
  }

  const now = new Date().toISOString();
  const nextNum = 113 + db.cases.length;
  const resolvedDocketNumber = payload.criminalCaseNo?.trim() || `PRRP-2026-0${nextNum}`;
  const resolvedComplainant = payload.complainant?.trim() || 'People of the Republic of PRRP';
  const resolvedPaperTitle =
    payload.cidgPaperTitle?.trim() || `Docket Case Listing — ${payload.title.trim()}`;
  const resolvedReportBody =
    payload.cidgReportBody?.trim() ||
    `Case listed on docket (${resolvedDocketNumber}): ${resolvedComplainant} vs. ${payload.respondent.trim()}.`;

  const sanitizedEvidenceItems: EvidenceItem[] = Array.isArray(payload.evidenceItems)
    ? payload.evidenceItems
        .map((item, idx) => ({
          id: item.id?.trim() || generateId('ev'),
          exhibit: item.exhibit?.trim() || String(idx + 1),
          description: (item.description || '').trim(),
          purpose: (item.purpose || '').trim(),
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

  const filingAgency =
    user.role === 'CIDG'
      ? 'CIDG'
      : user.role === 'RTC'
      ? 'Regional Trial Court'
      : user.role === 'DOJ'
      ? 'Department of Justice'
      : 'DOJ Administration';

  const stage: CaseStage = payload.destination === 'RTC' ? 'FILED_AT_RTC' : 'SUBMITTED_TO_DOJ';

  const newCase: CaseRecord = {
    id: generateId('case'),
    docketNumber: resolvedDocketNumber,
    title: payload.title.trim(),
    complainant: resolvedComplainant,
    respondent: payload.respondent.trim(),
    incidentDate: payload.incidentDate?.trim() || now.slice(0, 10),
    incidentLocation: payload.incidentLocation?.trim() || 'Metro Manila, PRRP',
    citedSections: Array.from(new Set(payload.citedSections || [])).slice(0, 12),
    cidgOfficerName: user.displayName,
    cidgOfficerId: user.badgeId,
    cidgPaperTitle: resolvedPaperTitle,
    cidgReportBody: resolvedReportBody,
    evidenceSummary:
      payload.evidenceSummary?.trim() ||
      autoEvidenceSummary ||
      (isCaseListingOnly ? 'Case docket listing entry.' : 'Investigative evidence log attached.'),
    evidenceItems: sanitizedEvidenceItems,
    initialDestination: payload.destination,
    stage,
    createdAt: now,
    updatedAt: now,
    timeline: [
      {
        id: generateId('tl'),
        timestamp: now,
        actorName: user.displayName,
        actorRole: user.role,
        agency: filingAgency,
        action:
          payload.destination === 'RTC'
            ? 'Submitted Case Filing to Regional Trial Court'
            : 'Submitted Case Filing to Department of Justice',
        paperTitle: resolvedPaperTitle,
        notes:
          payload.destination === 'RTC'
            ? `Filed directly with Regional Trial Court docket by ${filingAgency}.`
            : `Submitted to DOJ National Prosecution Service by ${filingAgency} for endorsement to RTC.`,
      },
    ],
  };

  db.cases.unshift(newCase);
  saveDatabase(db);
  return newCase;
}

export async function localCidgResubmitCase(
  token: string,
  caseId: string,
  payload: {
    cidgPaperTitle?: string;
    cidgReportBody: string;
    evidenceSummary?: string;
    destination: 'RTC' | 'DOJ' | 'SUPREME_COURT';
  }
): Promise<CaseRecord> {
  const { db, user } = requireSession(token);
  if (!['CIDG', 'RTC', 'DOJ', 'ADMIN'].includes(user.role)) {
    throw new Error('Only CIDG, RTC, or DOJ personnel may resubmit investigative papers.');
  }
  if (payload.destination === 'SUPREME_COURT') {
    throw new Error(
      'Anti-Bypass Policy: CIDG cannot transmit papers directly to the Supreme Court.'
    );
  }
  if (!payload.cidgReportBody.trim()) {
    throw new Error('Updated investigative report notes are required.');
  }
  const record = db.cases.find((c) => c.id === caseId);
  if (!record) throw new Error('Case record not found.');
  if (record.stage !== 'RTC_REMANDED_TO_CIDG') {
    throw new Error('Only remanded cases can be resubmitted by CIDG.');
  }

  const now = new Date().toISOString();
  if (payload.cidgPaperTitle?.trim()) {
    record.cidgPaperTitle = payload.cidgPaperTitle.trim();
  }
  record.cidgReportBody = payload.cidgReportBody.trim();
  if (payload.evidenceSummary?.trim()) {
    record.evidenceSummary = payload.evidenceSummary.trim();
  }
  record.stage = payload.destination === 'RTC' ? 'FILED_AT_RTC' : 'SUBMITTED_TO_DOJ';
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
    id: generateId('tl'),
    timestamp: now,
    actorName: user.displayName,
    actorRole: user.role,
    agency: resubmitAgency,
    action:
      payload.destination === 'RTC'
        ? 'Resubmitted Supplemental Paper to Regional Trial Court'
        : 'Resubmitted Supplemental Paper to DOJ Prosecution',
    paperTitle: record.cidgPaperTitle,
    notes: 'Supplemental findings filed following RTC remand.',
  });

  saveDatabase(db);
  return record;
}

export async function localEndorseCaseToRtc(
  token: string,
  caseId: string,
  endorsementNotes: string
): Promise<CaseRecord> {
  const { db, user } = requireSession(token);
  if (user.role !== 'DOJ' && user.role !== 'ADMIN') {
    throw new Error('Only DOJ Prosecutors or Administrators may endorse cases to RTC.');
  }
  const record = db.cases.find((c) => c.id === caseId);
  if (!record) throw new Error('Case record not found.');
  if (record.stage !== 'SUBMITTED_TO_DOJ') {
    throw new Error('Case is not currently awaiting DOJ endorsement.');
  }

  const now = new Date().toISOString();
  record.stage = 'FILED_AT_RTC';
  record.dojProsecutorName = user.displayName;
  record.dojEndorsementNotes =
    endorsementNotes.trim() ||
    'Probable cause found under Section 55. Endorsed to the Regional Trial Court for trial proceedings.';
  record.updatedAt = now;
  record.timeline.push({
    id: generateId('tl'),
    timestamp: now,
    actorName: user.displayName,
    actorRole: user.role,
    agency: 'Department of Justice',
    action: 'Endorsed Case Information to Regional Trial Court',
    paperTitle: `DOJ Information & Endorsement (${record.docketNumber})`,
    notes: record.dojEndorsementNotes,
  });

  saveDatabase(db);
  return record;
}

export async function localPerformRtcAction(
  token: string,
  caseId: string,
  payload: {
    action: 'ELEVATE_TO_SUPREME_COURT' | 'REMAND_TO_CIDG' | 'RESOLVE_AT_RTC';
    rtcPaperTitle: string;
    rtcResolutionNotes: string;
    rtcJudgeName?: string;
    rtcJudgeTitle?: string;
    rtcSigned?: boolean;
    rtcSignatureRotation?: number;
  }
): Promise<CaseRecord> {
  const { db, user } = requireSession(token);
  if (user.role !== 'RTC' && user.role !== 'ADMIN') {
    throw new Error(
      'Access Denied: Only Regional Trial Court personnel may act on RTC dockets.'
    );
  }
  if (!payload.rtcPaperTitle.trim() || !payload.rtcResolutionNotes.trim()) {
    throw new Error('RTC paper title and judicial notes are required.');
  }
  const record = db.cases.find((c) => c.id === caseId);
  if (!record) throw new Error('Case record not found.');
  if (record.stage !== 'FILED_AT_RTC') {
    throw new Error(
      'Only cases currently filed at Regional Trial Court can be acted upon by RTC.'
    );
  }

  const now = new Date().toISOString();
  const effectiveJudgeName = payload.rtcJudgeName?.trim() || user.displayName;
  const effectiveJudgeTitle =
    payload.rtcJudgeTitle?.trim() || record.rtcJudgeTitle || 'Presiding Judge, RTC Branch 152';

  record.rtcJudgeName = effectiveJudgeName;
  record.rtcJudgeTitle = effectiveJudgeTitle;
  record.rtcPaperTitle = payload.rtcPaperTitle.trim();
  record.rtcResolutionNotes = payload.rtcResolutionNotes.trim();
  if (typeof payload.rtcSigned === 'boolean') record.rtcSigned = payload.rtcSigned;
  if (
    typeof payload.rtcSignatureRotation === 'number' &&
    [-90, 0, 90, 180, 270].includes(payload.rtcSignatureRotation)
  ) {
    record.rtcSignatureRotation = payload.rtcSignatureRotation;
  }
  record.updatedAt = now;

  if (payload.action === 'ELEVATE_TO_SUPREME_COURT') {
    record.stage = 'ELEVATED_TO_SUPREME_COURT';
    record.timeline.push({
      id: generateId('tl'),
      timestamp: now,
      actorName: effectiveJudgeName,
      actorRole: user.role,
      agency: 'Regional Trial Court',
      action: 'Submitted & Elevated Case Paper to Supreme Court',
      paperTitle: record.rtcPaperTitle,
      notes: record.rtcResolutionNotes,
    });
  } else if (payload.action === 'REMAND_TO_CIDG') {
    record.stage = 'RTC_REMANDED_TO_CIDG';
    record.timeline.push({
      id: generateId('tl'),
      timestamp: now,
      actorName: effectiveJudgeName,
      actorRole: user.role,
      agency: 'Regional Trial Court',
      action: 'Remanded Case to CIDG for Further Investigation',
      paperTitle: record.rtcPaperTitle,
      notes: record.rtcResolutionNotes,
    });
  } else {
    record.stage = 'RTC_CLOSED';
    record.timeline.push({
      id: generateId('tl'),
      timestamp: now,
      actorName: effectiveJudgeName,
      actorRole: user.role,
      agency: 'Regional Trial Court',
      action: 'Issued Final Trial Judgment at Regional Trial Court',
      paperTitle: record.rtcPaperTitle,
      notes: record.rtcResolutionNotes,
    });
  }

  saveDatabase(db);
  return record;
}

export async function localUpdateRtcSignature(
  token: string,
  caseId: string,
  payload: Record<string, unknown>
): Promise<CaseRecord> {
  const { db, user } = requireSession(token);
  if (!['RTC', 'DOJ', 'ADMIN'].includes(user.role)) {
    throw new Error(
      'Access Denied: Only DOJ, RTC, or Administrator accounts may edit and sign this Order format.'
    );
  }
  const record = db.cases.find((c) => c.id === caseId);
  if (!record) throw new Error('Case record not found.');

  if (typeof payload.rtcJudgeName === 'string' && payload.rtcJudgeName.trim()) {
    record.rtcJudgeName = payload.rtcJudgeName.trim();
  }
  if (typeof payload.rtcJudgeTitle === 'string' && payload.rtcJudgeTitle.trim()) {
    record.rtcJudgeTitle = payload.rtcJudgeTitle.trim();
  }
  if (typeof payload.rtcSigned === 'boolean') {
    record.rtcSigned = payload.rtcSigned;
  }
  if (
    typeof payload.rtcSignatureRotation === 'number' &&
    [-90, 0, 90, 180, 270].includes(payload.rtcSignatureRotation)
  ) {
    record.rtcSignatureRotation = payload.rtcSignatureRotation;
  }
  if (typeof payload.rtcResolutionNotes === 'string') {
    record.rtcResolutionNotes = payload.rtcResolutionNotes.trim();
  }
  if (typeof payload.rtcPaperTitle === 'string' && payload.rtcPaperTitle.trim()) {
    record.rtcPaperTitle = payload.rtcPaperTitle.trim();
  }
  if (typeof payload.docketNumber === 'string' && payload.docketNumber.trim()) {
    record.docketNumber = payload.docketNumber.trim();
  }
  if (typeof payload.title === 'string' && payload.title.trim()) {
    record.title = payload.title.trim();
  }
  if (typeof payload.complainant === 'string' && payload.complainant.trim()) {
    record.complainant = payload.complainant.trim();
  }
  if (typeof payload.respondent === 'string' && payload.respondent.trim()) {
    record.respondent = payload.respondent.trim();
  }
  if (Array.isArray(payload.evidenceItems)) {
    const cleaned: EvidenceItem[] = payload.evidenceItems
      .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
      .map((item, idx) => ({
        id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : generateId('ev'),
        exhibit:
          typeof item.exhibit === 'string' && item.exhibit.trim()
            ? item.exhibit.trim()
            : String(idx + 1),
        description: typeof item.description === 'string' ? item.description.trim() : '',
        purpose: typeof item.purpose === 'string' ? item.purpose.trim() : '',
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
  if (payload.rtcOrderFormat && typeof payload.rtcOrderFormat === 'object') {
    const nextFormat: Record<string, string> = { ...(record.rtcOrderFormat ?? {}) };
    for (const [k, v] of Object.entries(payload.rtcOrderFormat as Record<string, unknown>)) {
      if (typeof v === 'string') {
        nextFormat[k] = v.trim();
      }
    }
    record.rtcOrderFormat = nextFormat;
  }
  record.updatedAt = new Date().toISOString();

  saveDatabase(db);
  return record;
}

export async function localPerformScAction(
  token: string,
  caseId: string,
  payload: {
    action: 'ISSUE_FINAL_RULING' | 'REMAND_TO_RTC';
    scRulingTitle: string;
    scRulingBody: string;
  }
): Promise<CaseRecord> {
  const { db, user } = requireSession(token);
  const canAdjudicateSc =
    user.role === 'SUPREME_COURT' ||
    user.role === 'ADMIN' ||
    (user.role === 'DOJ' && user.username === 'doj#prrp');
  if (!canAdjudicateSc) {
    throw new Error(
      'Access Denied: Only authorized Supreme Court / DOJ#PRRP personnel may issue Supreme Court rulings.'
    );
  }
  if (!payload.scRulingTitle.trim() || !payload.scRulingBody.trim()) {
    throw new Error('Supreme Court ruling title and decision text are required.');
  }
  const record = db.cases.find((c) => c.id === caseId);
  if (!record) throw new Error('Case record not found.');
  if (record.stage !== 'ELEVATED_TO_SUPREME_COURT') {
    throw new Error(
      'Anti-Bypass Enforcement: The Supreme Court may only adjudicate cases formally elevated by the Regional Trial Court.'
    );
  }

  const now = new Date().toISOString();
  record.scJusticeName = user.displayName;
  record.scRulingTitle = payload.scRulingTitle.trim();
  record.scRulingBody = payload.scRulingBody.trim();
  record.updatedAt = now;

  if (payload.action === 'ISSUE_FINAL_RULING') {
    record.stage = 'SC_FINAL_RULING';
    record.timeline.push({
      id: generateId('tl'),
      timestamp: now,
      actorName: user.displayName,
      actorRole: user.role,
      agency: 'Supreme Court of PRRP',
      action: 'Promulgated Final Supreme Court Ruling',
      paperTitle: record.scRulingTitle,
      notes: record.scRulingBody,
    });
  } else {
    record.stage = 'FILED_AT_RTC';
    record.timeline.push({
      id: generateId('tl'),
      timestamp: now,
      actorName: user.displayName,
      actorRole: user.role,
      agency: 'Supreme Court of PRRP',
      action: 'Remanded Case to Regional Trial Court for Rehearing',
      paperTitle: record.scRulingTitle,
      notes: record.scRulingBody,
    });
  }

  saveDatabase(db);
  return record;
}

// ---------- DISCORD INQUIRIES ----------
export async function localListInquiries(token: string): Promise<DiscordInquiry[]> {
  const { db, user } = requireSession(token);
  if (user.role === 'CITIZEN') {
    return db.inquiries.filter((i) => i.senderUsername === user.username);
  }
  return db.inquiries;
}

export async function localCreateInquiry(
  token: string,
  payload: {
    recipientOfficialId: string;
    recipientName: string;
    subject: string;
    message: string;
    senderDiscord?: string;
  }
): Promise<DiscordInquiry> {
  const { db, user, ownerVerified } = requireSession(token);
  if (!payload.subject.trim() || !payload.message.trim()) {
    throw new Error('Recipient, subject, and message are required.');
  }

  if (!ownerVerified && user.role !== 'ADMIN') {
    const device = await assertDeviceNotBanned(
      db,
      'inquiries',
      [payload.subject, payload.message],
      user.username
    );
    const key = device.deviceFingerprint || device.deviceId;
    const now = Date.now();
    const sig = `${payload.subject}|${payload.message}`.trim().toLowerCase().slice(0, 160);
    const prev = (submissionTracker.get(key) || []).filter(
      (item) => now - item.ts <= 3 * 60 * 1000
    );
    prev.push({ ts: now, sig });
    submissionTracker.set(key, prev);

    const dupCount = prev.filter((item) => item.sig === sig).length;
    const rapidCount = prev.filter((item) => now - item.ts <= 60 * 1000).length;
    if (dupCount >= 3 || rapidCount >= 8) {
      const ban = recordSecurityBan(db, device, {
        category: 'SPAM_ABUSE',
        reason:
          dupCount >= 3
            ? 'Automatic device ban: Repeated duplicate spam submissions detected.'
            : 'Automatic device ban: Rapid spam flooding detected.',
        route: 'inquiries',
        attemptedUsername: user.username,
      });
      triggerBanError(ban);
    }
  }

  const entry: DiscordInquiry = {
    id: generateId('inq'),
    senderUsername: user.username,
    senderDisplayName: user.displayName,
    senderDiscord: payload.senderDiscord?.trim() || user.discordHandle,
    recipientOfficialId: payload.recipientOfficialId.trim(),
    recipientName: payload.recipientName.trim(),
    subject: payload.subject.trim(),
    message: payload.message.trim(),
    createdAt: new Date().toISOString(),
  };

  db.inquiries.unshift(entry);
  saveDatabase(db);
  return entry;
}

// ---------- RTC ORDERS ----------
function sanitizeCalendarRows(rows: unknown): CourtCalendarRow[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object')
    .slice(0, 30)
    .map((r, idx) => ({
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : generateId('cal'),
      rowNumber: typeof r.rowNumber === 'string' ? r.rowNumber.trim() : String(idx + 1),
      criminalCaseNo: typeof r.criminalCaseNo === 'string' ? r.criminalCaseNo.trim() : '',
      caseTitle: typeof r.caseTitle === 'string' ? r.caseTitle.trim() : '',
      forCharge: typeof r.forCharge === 'string' ? r.forCharge.trim() : '',
      prosecutorName: typeof r.prosecutorName === 'string' ? r.prosecutorName.trim() : '',
      prosecutorRole:
        typeof r.prosecutorRole === 'string' ? r.prosecutorRole.trim() : 'Prosecutor',
      defenseName: typeof r.defenseName === 'string' ? r.defenseName.trim() : 'N/A',
      defenseRole:
        typeof r.defenseRole === 'string' ? r.defenseRole.trim() : 'For the accused',
      proceedingsType: typeof r.proceedingsType === 'string' ? r.proceedingsType.trim() : '',
      scheduleText: typeof r.scheduleText === 'string' ? r.scheduleText.trim() : '',
    }));
}

export async function localListRtcOrders(token: string): Promise<RtcOrderDocument[]> {
  const { db, user } = requireSession(token);
  if (!['RTC', 'CIDG', 'DOJ', 'SUPREME_COURT', 'ADMIN'].includes(user.role)) {
    throw new Error(
      'Access Denied: Authorized agency clearance is required to view RTC Orders.'
    );
  }
  return [...db.rtcOrders].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function localCreateRtcOrder(
  token: string,
  body: Record<string, unknown>
): Promise<RtcOrderDocument> {
  const { db, user } = requireSession(token);
  if (user.role !== 'RTC' && user.role !== 'ADMIN') {
    throw new Error(
      user.role === 'CIDG'
        ? 'CIDG Access Restriction: CIDG personnel may only view and download RTC Order documents.'
        : 'Access Denied: Only Regional Trial Court (RTC) personnel may create RTC Orders.'
    );
  }
  const orderType = VALID_ORDER_TYPES.includes(body.orderType as RtcOrderType)
    ? (body.orderType as RtcOrderType)
    : null;
  if (!orderType) {
    throw new Error('Valid RTC orderType is required.');
  }

  const now = new Date().toISOString();
  const cleanStr = (v: unknown) => (typeof v === 'string' ? v.trim() : undefined);
  const caseNum = cleanStr(body.caseNumber) || '26-0000-0';

  const order: RtcOrderDocument = {
    id: generateId('order'),
    orderType,
    documentTitle:
      cleanStr(body.documentTitle) ||
      (orderType === 'COURT_CALENDAR'
        ? `Court Calendar — ${cleanStr(body.calendarDateTime) || 'Scheduled Session'}`
        : `${orderType.replace(/_/g, ' ')} — ${caseNum}`),
    countryLine: cleanStr(body.countryLine) || 'Philippine Republic Roleplay',
    departmentLine: cleanStr(body.departmentLine) || 'Department of Justice',
    regionLine: cleanStr(body.regionLine) || 'National Capital Judicial Region',
    caseNumber: caseNum,
    plaintiff: cleanStr(body.plaintiff) || 'Plaintiff',
    accusedOrRespondent:
      cleanStr(body.accusedOrRespondent) ||
      (orderType === 'SEARCH_WARRANT' ? 'Respondent' : 'Accused'),
    violationFor: cleanStr(body.violationFor) || '',
    undersignedPosition: cleanStr(body.undersignedPosition),
    incidentDate: cleanStr(body.incidentDate),
    incidentAddress: cleanStr(body.incidentAddress),
    crimeDetails: cleanStr(body.crimeDetails),
    bailRecommended: cleanStr(body.bailRecommended),
    arrestName: cleanStr(body.arrestName),
    arrestAddress: cleanStr(body.arrestAddress),
    crimesList: cleanStr(body.crimesList),
    bailStatus: cleanStr(body.bailStatus),
    issuanceDate: cleanStr(body.issuanceDate),
    applicantName: cleanStr(body.applicantName),
    witnessName: cleanStr(body.witnessName),
    violationStatute: cleanStr(body.violationStatute),
    possessionItems: cleanStr(body.possessionItems),
    searchLocation: cleanStr(body.searchLocation),
    presidingJudgeHeader: cleanStr(body.presidingJudgeHeader),
    presidingJudgeSubtitle: cleanStr(body.presidingJudgeSubtitle),
    calendarDateTime: cleanStr(body.calendarDateTime),
    calendarRows:
      orderType === 'COURT_CALENDAR' ? sanitizeCalendarRows(body.calendarRows) : undefined,
    signed: typeof body.signed === 'boolean' ? body.signed : false,
    signatureRotation:
      typeof body.signatureRotation === 'number' &&
      [-90, 0, 90, 180, 270].includes(body.signatureRotation)
        ? body.signatureRotation
        : 0,
    signerName: cleanStr(body.signerName) || user.displayName,
    signerTitle:
      cleanStr(body.signerTitle) ||
      (orderType === 'INFORMATION' ? 'Prosecutor / Position' : 'Judge'),
    createdBy: user.displayName,
    createdAt: now,
    updatedAt: now,
  };

  db.rtcOrders.unshift(order);
  saveDatabase(db);
  return order;
}

export async function localUpdateRtcOrder(
  token: string,
  orderId: string,
  body: Record<string, unknown>
): Promise<RtcOrderDocument> {
  const { db, user } = requireSession(token);
  if (user.role !== 'RTC' && user.role !== 'ADMIN') {
    throw new Error(
      user.role === 'CIDG'
        ? 'CIDG Access Restriction: CIDG personnel may only download RTC Order documents.'
        : 'Access Denied: Only Regional Trial Court (RTC) personnel may edit or sign RTC Orders.'
    );
  }
  const existing = db.rtcOrders.find((o) => o.id === orderId);
  if (!existing) throw new Error('RTC Order document not found.');

  if (VALID_ORDER_TYPES.includes(body.orderType as RtcOrderType)) {
    existing.orderType = body.orderType as RtcOrderType;
  }

  const strFields: Array<keyof RtcOrderDocument> = [
    'documentTitle',
    'countryLine',
    'departmentLine',
    'regionLine',
    'caseNumber',
    'plaintiff',
    'accusedOrRespondent',
    'violationFor',
    'undersignedPosition',
    'incidentDate',
    'incidentAddress',
    'crimeDetails',
    'bailRecommended',
    'arrestName',
    'arrestAddress',
    'crimesList',
    'bailStatus',
    'issuanceDate',
    'applicantName',
    'witnessName',
    'violationStatute',
    'possessionItems',
    'searchLocation',
    'presidingJudgeHeader',
    'presidingJudgeSubtitle',
    'calendarDateTime',
    'signerName',
    'signerTitle',
  ];

  for (const field of strFields) {
    if (typeof body[field] === 'string') {
      (existing as unknown as Record<string, unknown>)[field] = (
        body[field] as string
      ).trim();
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
  return existing;
}

export async function localDeleteRtcOrder(token: string, orderId: string): Promise<void> {
  const { db, user } = requireSession(token);
  if (user.role !== 'RTC' && user.role !== 'ADMIN') {
    throw new Error(
      'Access Denied: Only Regional Trial Court (RTC) personnel may delete RTC Orders.'
    );
  }
  const index = db.rtcOrders.findIndex((o) => o.id === orderId);
  if (index === -1) throw new Error('RTC Order document not found.');
  db.rtcOrders.splice(index, 1);
  saveDatabase(db);
}

// ---------- SECURITY SHIELD CONSOLE ----------
export async function localGetSecurityOverview(
  token: string
): Promise<SecurityOverviewResponse> {
  const { db, user, ownerVerified } = requireSession(token);
  const allowed = ownerVerified || user.role === 'ADMIN' || user.username === 'doj#prrp';
  if (!allowed) {
    throw new Error(
      `Access Denied: Security Shield telemetry is restricted to ${OWNER_SECURITY_EMAIL} and DOJ Command.`
    );
  }
  return {
    ownerEmail: OWNER_SECURITY_EMAIL,
    bannedDevices: db.security.bannedDevices,
    incidents: db.security.incidents,
    pendingAlertCount: db.security.incidents.filter((i) => !i.emailedToOwner).length,
  };
}

export async function localMarkSecurityEmailed(token: string): Promise<void> {
  const { db, user, ownerVerified } = requireSession(token);
  if (!ownerVerified && user.role !== 'ADMIN') {
    throw new Error('Administrator access required.');
  }
  for (const inc of db.security.incidents) inc.emailedToOwner = true;
  for (const ban of db.security.bannedDevices) ban.emailedToOwner = true;
  saveDatabase(db);
}

export async function localManualBanDevice(
  token: string,
  payload: { deviceId?: string; ipAddress?: string; reason: string }
): Promise<BannedDeviceRecord> {
  const { db, user, ownerVerified } = requireSession(token);
  if (!ownerVerified && user.role !== 'ADMIN') {
    throw new Error(
      `Only the verified Security Owner (${OWNER_SECURITY_EMAIL}) or Administrator may issue device bans.`
    );
  }
  if (!payload.reason.trim()) {
    throw new Error('A security ban reason is required.');
  }
  if (!payload.deviceId?.trim() && !payload.ipAddress?.trim()) {
    throw new Error('Provide at least a Device ID / Fingerprint or IP Address to ban.');
  }
  const ban = recordSecurityBan(
    db,
    {
      deviceId: payload.deviceId?.trim() || 'manual-ban',
      deviceFingerprint: payload.deviceId?.trim() || 'manual-fp',
    },
    {
      category: 'MANUAL_BAN',
      reason: payload.reason.trim(),
      route: 'security/ban',
    }
  );
  return ban;
}

export async function localUnbanDevice(token: string, banId: string): Promise<void> {
  const { db, user, ownerVerified } = requireSession(token);
  if (!ownerVerified && user.role !== 'ADMIN') {
    throw new Error(
      `Only the verified Security Owner (${OWNER_SECURITY_EMAIL}) or Administrator may unban devices.`
    );
  }
  const ban = db.security.bannedDevices.find((b) => b.id === banId);
  if (!ban) throw new Error('Ban record not found.');
  ban.active = false;
  saveDatabase(db);
}
