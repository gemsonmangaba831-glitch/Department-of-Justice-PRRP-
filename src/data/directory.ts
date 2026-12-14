export interface ChainPosition {
  id: string;
  position: string;
  currentLabel: string;
  incumbent: string;
  duties?: string;
}

export interface ChainSection {
  id: string;
  title: string;
  subtitle?: string;
  description?: string;
  positions: ChainPosition[];
}

export interface DiscordOfficial {
  id: string;
  name: string;
  position: string;
  agency: string;
  discordUsername: string;
  officeHours: string;
  inquiryScope: string;
}

export interface BulletinItem {
  id: string;
  date: string;
  category: string;
  headline: string;
  summary: string;
}

export const DOJ_ABOUT_TEXT =
  'The Department of Justice (Filipino: Kagawaran ng Katarungan, abbreviated as DOJ) is under the executive department of the Philippine government responsible for upholding the rule of law in the Philippines. It is the government\'s principal law agency, serving as its legal counsel and prosecution arm.';

export const CHAIN_OF_COMMAND_SECTIONS: ChainSection[] = [
  {
    id: 'directoral-office',
    title: 'Directoral Office',
    positions: [
      {
        id: 'doj-soj',
        position: 'Secretary of Justice',
        currentLabel: 'Current SoJ',
        incumbent: 'Sec. Isko Moreno',
        duties:
          'Oversees all DOJ bureaus, agencies, and attached offices; advises the President on legal matters; ensures the proper administration of justice.',
      },
      {
        id: 'doj-usec',
        position: 'Undersecretaries of Justice',
        currentLabel: 'Current USec(s)',
        incumbent: 'N/A',
        duties:
          'Senior officials who assist the Secretary and supervise specific portfolios.',
      },
    ],
  },
  {
    id: 'supreme-court',
    title: 'Supreme Court',
    positions: [
      {
        id: 'sc-cj',
        position: 'Chief Justice',
        currentLabel: 'Current CJ',
        incumbent: 'Sec. Isko Moreno (Temporary)',
      },
      {
        id: 'sc-aj',
        position: 'Associate Justice',
        currentLabel: 'Current AJ',
        incumbent: '',
      },
      {
        id: 'sc-ca',
        position: 'Court Administrator',
        currentLabel: 'Current CA',
        incumbent: '',
      },
      {
        id: 'sc-dca',
        position: 'Deputy Court Administrator',
        currentLabel: 'Current DCA',
        incumbent: '',
      },
    ],
  },
  {
    id: 'court-of-appeals',
    title: 'Court of Appeals',
    positions: [
      {
        id: 'ca-pjc',
        position: 'Presiding Justice',
        currentLabel: 'Current PJC',
        incumbent: '',
      },
      {
        id: 'ca-ajc',
        position: 'Associate Justice',
        currentLabel: 'Current AJC',
        incumbent: '',
      },
      {
        id: 'ca-cad',
        position: 'Court Administrator',
        currentLabel: 'Current CAD',
        incumbent: '',
      },
    ],
  },
  {
    id: 'regional-trial-court',
    title: 'Regional Trial Court',
    subtitle: 'National Capital Region',
    positions: [
      {
        id: 'rtc-pjg',
        position: 'Presiding Judge',
        currentLabel: 'Current PJG',
        incumbent: 'PJ Gems Defensor',
      },
      {
        id: 'rtc-ajg',
        position: 'Associate Judge',
        currentLabel: 'Current AJG',
        incumbent: '',
      },
      {
        id: 'rtc-cam',
        position: 'Court Administrator',
        currentLabel: 'Current CAM',
        incumbent: '',
      },
    ],
  },
  {
    id: 'agencies-under-doj',
    title: 'Agencies under DoJ',
    description:
      'Each bureau has its own hierarchy, but they all ultimately report to the Secretary:',
    positions: [
      {
        id: 'nbi-dir',
        position: 'National Bureau of Investigation (NBI)',
        currentLabel: 'Director',
        incumbent: 'Sec. Isko Moreno',
      },
    ],
  },
];

export const DISCORD_CONTACTS: DiscordOfficial[] = [
  {
    id: 'soj-navarro',
    name: 'Sec. Isko Moreno',
    position: 'Secretary of Justice, Temporary Chief Justice & NBI Director',
    agency: 'Department of Justice / Supreme Court / NBI',
    discordUsername: '@isko.moreno.prrp',
    officeHours: 'Daily, 14:00 – 22:00 PHT',
    inquiryScope: 'Executive legal counsel, policy directives, NBI oversight, and temporary Supreme Court supervision.',
  },
  {
    id: 'pros-mendoza',
    name: 'Pros. Gen. C. Mendoza',
    position: 'Prosecutor General',
    agency: 'National Prosecution Service (DOJ)',
    discordUsername: '@pros.mendoza.prrp',
    officeHours: 'Mon – Sat, 13:00 – 21:00 PHT',
    inquiryScope: 'Case endorsement status, criminal complaints, and prosecutorial review.',
  },
  {
    id: 'dir-bautista',
    name: 'Dir. K. Bautista',
    position: 'CIDG Investigation Director',
    agency: 'CIDG Case Desk',
    discordUsername: '@cidg.bautista.prrp',
    officeHours: 'Daily, 10:00 – 23:00 PHT',
    inquiryScope: 'Investigative report submissions, evidence custody, and CIDG personnel clearance.',
  },
  {
    id: 'judge-villanueva',
    name: 'PJ Gems Defensor',
    position: 'Presiding Judge (NCR)',
    agency: 'Regional Trial Court (RTC)',
    discordUsername: '@pj.gems.defensor.prrp',
    officeHours: 'Mon – Fri, 15:00 – 21:00 PHT',
    inquiryScope: 'Trial scheduling, RTC docket filings, and motions for elevation to the Supreme Court.',
  },
  {
    id: 'cj-santillan',
    name: 'Clerk of Court E. Ramos',
    position: 'Office of the Supreme Court Clerk',
    agency: 'Supreme Court of PRRP',
    discordUsername: '@sc.clerk.ramos.prrp',
    officeHours: 'Mon – Fri, 16:00 – 21:00 PHT',
    inquiryScope: 'Appellate dockets properly elevated by the Regional Trial Court and En Banc advisories.',
  },
];

export const BALITA_NGAYON: BulletinItem[] = [
  {
    id: 'balita-1',
    date: 'December 2, 2026',
    category: 'Judicial Protocol',
    headline: 'Strict Anti-Bypassing Directive on Case Filings Enforced Across All Agencies',
    summary:
      'Pursuant to the Judicial Organization Act and PRRP Criminal Code Book IX, all CIDG investigative papers must be routed to the Department of Justice or the Regional Trial Court. Only the Regional Trial Court may elevate certified case papers to the Supreme Court.',
  },
  {
    id: 'balita-2',
    date: 'November 28, 2026',
    category: 'Legislative Publication',
    headline: 'Proposed Penal Code of the Republic of PRRP (Sections 1–62) Published for Public Access',
    summary:
      'The complete text of Books I through X of the PRRP Criminal Code is now indexed under the Constitution & Code portal for prosecutors, trial judges, law enforcement personnel, and citizens.',
  },
  {
    id: 'balita-3',
    date: 'November 21, 2026',
    category: 'Personnel Clearance',
    headline: 'Role-Verified CIDG Case Reporting Terminal Activated on PRRP Workstations',
    summary:
      'Access to the CIDG Investigative Reporting application is restricted exclusively to verified CIDG-roled personnel to protect chain of custody and confidential case records under Section 45.',
  },
];
