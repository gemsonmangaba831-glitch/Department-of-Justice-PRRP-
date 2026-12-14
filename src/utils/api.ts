import type { CaseStage, UserRole } from '../types.ts';

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return 'System Administrator';
    case 'CIDG':
      return 'CIDG Personnel';
    case 'RTC':
      return 'Regional Trial Court';
    case 'SUPREME_COURT':
      return 'Supreme Court';
    case 'DOJ':
      return 'DOJ Prosecutor';
    case 'CITIZEN':
      return 'Citizen / Visitor';
  }
}

export function formatCaseStage(stage: CaseStage): string {
  switch (stage) {
    case 'SUBMITTED_TO_DOJ':
      return 'Pending DOJ Endorsement';
    case 'FILED_AT_RTC':
      return 'Active at Regional Trial Court';
    case 'RTC_REMANDED_TO_CIDG':
      return 'Remanded to CIDG';
    case 'ELEVATED_TO_SUPREME_COURT':
      return 'Elevated to Supreme Court';
    case 'SC_FINAL_RULING':
      return 'Supreme Court Final Ruling';
    case 'RTC_CLOSED':
      return 'Resolved at Regional Trial Court';
  }
}

export function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-PH', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}
