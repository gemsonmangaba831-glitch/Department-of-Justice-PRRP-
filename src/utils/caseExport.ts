import type { CaseRecord } from '../types.ts';
import { formatCaseStage, formatTimestamp } from './api.ts';

function safeFilenamePart(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'case_record';
}

function triggerFileDownload(filename: string, mimeType: string, content: BlobPart): void {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadCaseRecordText(record: CaseRecord): void {
  const fmt = record.rtcOrderFormat || {};
  const petitioner = record.complainant || 'People of the Republic of PRRP';
  const lines: string[] = [
    '====================================================================',
    fmt.countryLine || 'REPUBLIC OF PHILIPPINE ROLEPLAY (PRRP)',
    fmt.courtNameLine || 'DEPARTMENT OF JUSTICE & REGIONAL TRIAL COURT',
    'OFFICIAL CASE RECORD ARCHIVE',
    '====================================================================',
    '',
    `Criminal Case No. : ${record.docketNumber}`,
    `Case Title        : ${record.title}`,
    `Current Stage     : ${formatCaseStage(record.stage)}`,
    `Petitioner/Versus : ${petitioner}`,
    `Represented By    : ${fmt.representedByLine || `${record.cidgOfficerName} (${record.cidgOfficerId})`}`,
    `Name of Accused   : ${record.respondent}`,
    `Incident Date     : ${record.incidentDate}`,
    `Incident Location : ${record.incidentLocation}`,
    `Cited Sections    : ${fmt.forChargeText || (record.citedSections.length > 0 ? record.citedSections.join(', ') : 'None specified')}`,
    `Filing Official   : ${record.cidgOfficerName} (${record.cidgOfficerId})`,
    `Initial Routing   : ${record.initialDestination}`,
    `Created           : ${formatTimestamp(record.createdAt)}`,
    `Last Updated      : ${formatTimestamp(record.updatedAt)}`,
    '',
    '--------------------------------------------------------------------',
    '1. INVESTIGATIVE FILING & REPORT',
    '--------------------------------------------------------------------',
    `Paper Title: ${record.cidgPaperTitle}`,
    '',
    record.cidgReportBody,
    '',
    'Evidence Summary:',
    record.evidenceSummary,
    '',
  ];

  if (record.dojEndorsementNotes || record.dojProsecutorName) {
    lines.push(
      '--------------------------------------------------------------------',
      '2. DEPARTMENT OF JUSTICE PROSECUTORIAL ENDORSEMENT',
      '--------------------------------------------------------------------',
      `DOJ Prosecutor : ${record.dojProsecutorName || 'DOJ National Prosecution Service'}`,
      record.dojEndorsementNotes || '',
      ''
    );
  }

  if (record.rtcPaperTitle || record.rtcResolutionNotes || record.rtcSigned) {
    lines.push(
      '--------------------------------------------------------------------',
      '3. REGIONAL TRIAL COURT ORDER / RESOLUTION',
      '--------------------------------------------------------------------',
      `Order Title     : ${record.rtcPaperTitle || 'RTC Order'}`,
      `Presiding Judge : ${record.rtcJudgeName || 'Regional Trial Court Judge'}`,
      `Court Title     : ${record.rtcJudgeTitle || 'Presiding Judge, RTC Branch 152'}`,
      `Signature       : ${record.rtcSigned ? 'Officially Signed' : 'Pending Signature'}`,
      record.rtcResolutionNotes || '',
      ''
    );
  }

  if (record.scRulingTitle || record.scRulingBody) {
    lines.push(
      '--------------------------------------------------------------------',
      '4. SUPREME COURT RULING',
      '--------------------------------------------------------------------',
      `Decision Title  : ${record.scRulingTitle || 'Supreme Court Decision'}`,
      `Justice         : ${record.scJusticeName || 'Supreme Court of PRRP'}`,
      record.scRulingBody || '',
      ''
    );
  }

  lines.push(
    '--------------------------------------------------------------------',
    'CHAIN OF CUSTODY & ROUTING TIMELINE',
    '--------------------------------------------------------------------'
  );
  for (const entry of record.timeline) {
    lines.push(
      `[${formatTimestamp(entry.timestamp)}] ${entry.agency} — ${entry.actorName} (${entry.actorRole})`,
      `  Action: ${entry.action}`,
      `  Paper : ${entry.paperTitle}`,
      `  Notes : ${entry.notes}`,
      ''
    );
  }

  const filename = `${safeFilenamePart(record.docketNumber)}_Case_Record.txt`;
  triggerFileDownload(filename, 'text/plain;charset=utf-8', lines.join('\n'));
}

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

interface WrappedLine {
  text: string;
  indent: number;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  firstLineIndent = 0
): WrappedLine[] {
  const result: WrappedLine[] = [];
  const paragraphs = text.split(/\r?\n/);

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) {
      result.push({ text: '', indent: 0 });
      continue;
    }

    const words = trimmed.split(/\s+/);
    let currentLine = '';
    let isFirst = true;

    for (const word of words) {
      const availWidth = isFirst ? Math.max(80, maxWidth - firstLineIndent) : maxWidth;
      const candidate = currentLine ? `${currentLine} ${word}` : word;

      if (ctx.measureText(candidate).width <= availWidth) {
        currentLine = candidate;
      } else {
        if (currentLine) {
          result.push({ text: currentLine, indent: isFirst ? firstLineIndent : 0 });
          isFirst = false;
        }
        // Handle extremely long unbroken words/tokens safely
        if (ctx.measureText(word).width > maxWidth) {
          let chunk = '';
          for (const ch of word) {
            if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
              result.push({ text: chunk, indent: isFirst ? firstLineIndent : 0 });
              isFirst = false;
              chunk = ch;
            } else {
              chunk += ch;
            }
          }
          currentLine = chunk;
        } else {
          currentLine = word;
        }
      }
    }

    if (currentLine) {
      result.push({ text: currentLine, indent: isFirst ? firstLineIndent : 0 });
    }
  }

  return result;
}

function measureTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  tracking: number
): number {
  if (!text.length) return 0;
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    total += ctx.measureText(text[i]).width;
    if (i < text.length - 1) total += tracking;
  }
  return total;
}

function drawTrackedCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  y: number,
  tracking: number,
  underline = false
): void {
  const totalWidth = measureTrackedText(ctx, text, tracking);
  let x = centerX - totalWidth / 2;
  ctx.textAlign = 'left';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    ctx.fillText(ch, x, y);
    x += ctx.measureText(ch).width + tracking;
  }
  if (underline && totalWidth > 0) {
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle as string;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX - totalWidth / 2, y + 6);
    ctx.lineTo(centerX + totalWidth / 2, y + 6);
    ctx.stroke();
    ctx.restore();
  }
}

export interface CaseExportOptions {
  format?: 'auto' | 'order' | 'evidence';
}

export async function downloadCaseRecordJpeg(
  record: CaseRecord,
  options?: CaseExportOptions
): Promise<void> {
  const fmt = record.rtcOrderFormat || {};
  const countryLine = (fmt.countryLine || 'Republic of Philippine Roleplay').toUpperCase();
  const regionLine = (fmt.regionLine || 'National Capital Judicial Region').toUpperCase();
  const courtNameLine = (fmt.courtNameLine || 'Regional Trial Court').toUpperCase();
  const circuitLine = (fmt.circuitLine || 'PRRP Judicial Circuit').toUpperCase();
  const branchLine = (fmt.branchLine || 'Branch 152').toUpperCase();
  const contactLine =
    fmt.contactLine || 'Official Court Desk · Email: rtc.branch152@prrp.gov';

  const petitioner = (record.complainant || 'People of the Republic of PRRP').toUpperCase();
  const representedBy =
    fmt.representedByLine ||
    `represented by ${record.cidgOfficerName} (${record.cidgOfficerId}),`;
  const accused = record.respondent.toUpperCase();
  const forCharge =
    fmt.forChargeText ||
    (record.citedSections.length > 0
      ? record.citedSections.join(', ')
      : 'PRRP Criminal Code Review');

  const hasEvidenceItems = Boolean(record.evidenceItems && record.evidenceItems.length > 0);
  const requestedFormat = options?.format ?? 'auto';
  const isEvidenceFormat =
    requestedFormat === 'evidence' ||
    (requestedFormat === 'auto' && hasEvidenceItems && !record.rtcResolutionNotes?.trim());

  const docHeading = isEvidenceFormat
    ? 'FORMAL OFFER OF EVIDENCE'
    : (fmt.documentHeading || 'Order').toUpperCase();

  const defaultIntro = `For resolution of this court is the investigative filing "${record.cidgPaperTitle}" concerning the incident reported on ${record.incidentDate} at ${record.incidentLocation}, charging accused ${record.respondent} under ${
    record.citedSections.length > 0
      ? record.citedSections.join(', ')
      : 'applicable provisions of the PRRP Criminal Code'
  }.`;
  const introParagraph = fmt.introParagraph || defaultIntro;

  const evidenceIntro = `COMES NOW, ${record.cidgOfficerName} (${record.cidgOfficerId}), filing official / counsel, respectfully offers in evidence the following documentary and physical exhibits for the stated purposes:`;
  const exhibitRows =
    record.evidenceItems && record.evidenceItems.length > 0
      ? record.evidenceItems
      : [
          {
            id: 'ev-fallback',
            exhibit: '1',
            description: record.cidgPaperTitle,
            purpose:
              record.evidenceSummary ||
              'To prove the factual allegations set forth in the investigative filing.',
          },
        ];

  const bodyNotes = record.rtcResolutionNotes?.trim()
    ? record.rtcResolutionNotes.trim()
    : [
        record.cidgReportBody ? `Investigative Findings: ${record.cidgReportBody}` : '',
        record.evidenceSummary ? `Preserved Evidence: ${record.evidenceSummary}` : '',
        record.dojEndorsementNotes
          ? `DOJ Endorsement (${record.dojProsecutorName || 'DOJ'}): ${record.dojEndorsementNotes}`
          : '',
        record.scRulingBody
          ? `Supreme Court Ruling (${record.scRulingTitle || 'Decision'}): ${record.scRulingBody}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');

  const judgeName = record.rtcJudgeName || record.dojProsecutorName || record.cidgOfficerName;
  const judgeTitle = record.rtcJudgeTitle || 'Presiding Judge, RTC Branch 152';

  const [sealImg, sigImg] = await Promise.all([
    loadImageSafe('/assets/aistudio/image_ae6f4459.png'),
    record.rtcSigned ? loadImageSafe('/assets/aistudio/image_f8a26b18.png') : Promise.resolve(null),
  ]);

  const W = 1200;
  const padX = 96;
  const contentW = W - padX * 2;
  const serifFont = 'Georgia, "Times New Roman", Times, serif';
  const sansFont = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const monoFont = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  // Offscreen measurement context
  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = W;
  measureCanvas.height = 100;
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return;

  // --- Measure Layout ---
  const leftColW = Math.round(contentW * 0.56);
  const rightColX = padX + leftColW + 32;
  const rightColW = contentW - leftColW - 32;

  mctx.font = `bold 18px ${serifFont}`;
  const complainantLines = wrapTextLines(mctx, `${petitioner},`, leftColW);
  mctx.font = `18px ${serifFont}`;
  const representedLines = wrapTextLines(mctx, representedBy, leftColW);
  mctx.font = `bold 18px ${serifFont}`;
  const accusedLines = wrapTextLines(mctx, `${accused},`, leftColW);

  const leftColH =
    complainantLines.length * 26 +
    8 +
    representedLines.length * 26 +
    32 +
    36 +
    accusedLines.length * 26 +
    32 +
    34;

  mctx.font = `18px ${serifFont}`;
  const caseNoLines = wrapTextLines(mctx, `Criminal Case No. ${record.docketNumber}`, rightColW);
  const forLines = wrapTextLines(mctx, `For: ${forCharge}`, rightColW);
  mctx.font = `italic 18px ${serifFont}`;
  const titleLines = wrapTextLines(mctx, record.title, rightColW);
  const rightColH = (caseNoLines.length + forLines.length + titleLines.length) * 26 + 20;

  const captionH = Math.max(leftColH, rightColH);

  const headerTopY = 74;
  const sealSize = 88;
  const headerTextStartY = headerTopY + sealSize + 28;
  const headerHeight = 6 * 26 + 18;
  const captionStartY = headerTextStartY + headerHeight + 28;
  const headingY = captionStartY + captionH + 38;
  const bodyStartY = headingY + 46;
  const lineH = 32;

  // Evidence table measurement if in Formal Offer of Evidence mode
  const col1W = 140;
  const col2W = Math.round((contentW - col1W) * 0.45);
  const col3W = contentW - col1W - col2W;
  const cellPadX = 16;
  const cellPadY = 16;
  const tableLineH = 26;
  const tableHeaderH = 52;

  let introLines: WrappedLine[] = [];
  let bodyLines: WrappedLine[] = [];
  let measuredRows: {
    exhibitLines: WrappedLine[];
    descLines: WrappedLine[];
    purposeLines: WrappedLine[];
    rowH: number;
  }[] = [];
  let bodyBlockH = 0;

  if (isEvidenceFormat) {
    mctx.font = `20px ${serifFont}`;
    introLines = wrapTextLines(mctx, evidenceIntro, contentW, 48);
    mctx.font = `17px ${serifFont}`;
    measuredRows = exhibitRows.map((ev) => {
      const exLines = wrapTextLines(mctx, ev.exhibit, col1W - cellPadX * 2);
      const dLines = wrapTextLines(mctx, ev.description || '-', col2W - cellPadX * 2);
      const pLines = wrapTextLines(mctx, ev.purpose || '-', col3W - cellPadX * 2);
      const maxLines = Math.max(exLines.length, dLines.length, pLines.length, 1);
      const rowH = maxLines * tableLineH + cellPadY * 2;
      return { exhibitLines: exLines, descLines: dLines, purposeLines: pLines, rowH };
    });
    const tableTotalH =
      tableHeaderH + measuredRows.reduce((acc, row) => acc + row.rowH, 0);
    bodyBlockH = introLines.length * lineH + 22 + tableTotalH;
  } else {
    mctx.font = `21px ${serifFont}`;
    introLines = wrapTextLines(mctx, introParagraph, contentW, 48);
    bodyLines = bodyNotes ? wrapTextLines(mctx, bodyNotes, contentW, 48) : [];
    bodyBlockH =
      introLines.length * lineH +
      (bodyLines.length > 0 ? 18 + bodyLines.length * lineH : 0);
  }

  const sigBlockStartY = bodyStartY + bodyBlockH + 46;
  const sigBoxH = record.rtcSigned ? 112 : 68;
  const totalHeight = Math.max(1450, sigBlockStartY + 28 + sigBoxH + 115);

  // --- Render Final High-Res Canvas ---
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Crisp white paper background (required for JPEG)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, totalHeight);

  // Subtle stone border matching main court sheet
  ctx.strokeStyle = '#D6D3D1';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, W - 36, totalHeight - 36);

  // 1. Court Seal
  const centerX = W / 2;
  if (sealImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, headerTopY + sealSize / 2, sealSize / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(sealImg, centerX - sealSize / 2, headerTopY, sealSize, sealSize);
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = '#132B5B';
    ctx.strokeStyle = '#C59B27';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centerX, headerTopY + sealSize / 2, sealSize / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // 2. Centered Official Court Header
  let y = headerTextStartY;
  ctx.fillStyle = '#0C0A09';

  ctx.font = `18px ${serifFont}`;
  drawTrackedCenteredText(ctx, countryLine, centerX, y, 1.8);
  y += 26;
  drawTrackedCenteredText(ctx, regionLine, centerX, y, 1.8);
  y += 28;
  ctx.font = `bold 21px ${serifFont}`;
  drawTrackedCenteredText(ctx, courtNameLine, centerX, y, 2);
  y += 26;
  ctx.font = `18px ${serifFont}`;
  drawTrackedCenteredText(ctx, circuitLine, centerX, y, 1.2);
  y += 25;
  ctx.font = `bold 18px ${serifFont}`;
  drawTrackedCenteredText(ctx, branchLine, centerX, y, 1.2);
  y += 24;
  ctx.font = `15px ${sansFont}`;
  ctx.fillStyle = '#57534E';
  ctx.textAlign = 'center';
  ctx.fillText(contactLine, centerX, y);

  // 3. Two-Column Legal Caption
  let ly = captionStartY;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0C0A09';
  ctx.font = `bold 18px ${serifFont}`;
  for (const line of complainantLines) {
    ctx.fillText(line.text, padX, ly);
    ly += 26;
  }
  ly += 8;
  ctx.font = `18px ${serifFont}`;
  for (const line of representedLines) {
    ctx.fillText(line.text, padX, ly);
    ly += 26;
  }
  ctx.font = `italic 18px ${serifFont}`;
  ctx.textAlign = 'right';
  ctx.fillText('Petitioners / Complainants,', padX + leftColW - 28, ly + 4);
  ly += 34;

  ctx.font = `500 18px ${serifFont}`;
  ctx.textAlign = 'center';
  ctx.fillText('-versus-', padX + leftColW / 2, ly);
  ly += 34;

  ctx.textAlign = 'left';
  ctx.font = `bold 18px ${serifFont}`;
  for (const line of accusedLines) {
    ctx.fillText(line.text, padX, ly);
    ly += 26;
  }
  ctx.font = `italic 18px ${serifFont}`;
  ctx.textAlign = 'right';
  ctx.fillText('Accused / Respondent.', padX + leftColW - 28, ly + 4);
  ly += 34;

  ctx.textAlign = 'left';
  ctx.font = `16px ${monoFont}`;
  ctx.fillText('x-------------------------------------------x', padX, ly);

  // Right column of caption (vertically centered)
  let ry = captionStartY + Math.max(0, (captionH - rightColH) / 2) + 18;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0C0A09';
  for (let i = 0; i < caseNoLines.length; i++) {
    if (i === 0 && caseNoLines[i].text.startsWith('Criminal Case No. ')) {
      const prefix = 'Criminal Case No. ';
      ctx.font = `bold 18px ${serifFont}`;
      ctx.fillText(prefix, rightColX, ry);
      const pw = ctx.measureText(prefix).width;
      ctx.font = `bold 18px ${monoFont}`;
      ctx.fillText(caseNoLines[i].text.slice(prefix.length), rightColX + pw, ry);
    } else {
      ctx.font = `bold 18px ${monoFont}`;
      ctx.fillText(caseNoLines[i].text, rightColX, ry);
    }
    ry += 26;
  }

  ry += 6;
  for (let i = 0; i < forLines.length; i++) {
    if (i === 0 && forLines[i].text.startsWith('For: ')) {
      const prefix = 'For: ';
      ctx.font = `bold 18px ${serifFont}`;
      ctx.fillText(prefix, rightColX, ry);
      const pw = ctx.measureText(prefix).width;
      ctx.font = `18px ${serifFont}`;
      ctx.fillText(forLines[i].text.slice(prefix.length), rightColX + pw, ry);
    } else {
      ctx.font = `18px ${serifFont}`;
      ctx.fillText(forLines[i].text, rightColX, ry);
    }
    ry += 26;
  }

  ry += 6;
  ctx.fillStyle = '#44403C';
  ctx.font = `italic 18px ${serifFont}`;
  for (const line of titleLines) {
    ctx.fillText(line.text, rightColX, ry);
    ry += 26;
  }

  // 4. Centered Underlined Heading (FORMAL OFFER OF EVIDENCE or ORDER)
  ctx.fillStyle = '#0C0A09';
  ctx.font = `bold 21px ${serifFont}`;
  drawTrackedCenteredText(ctx, docHeading, centerX, headingY, isEvidenceFormat ? 2.8 : 4.5, true);

  // 5. Body (Formal Offer of Evidence Table OR Order Paragraphs)
  let by = bodyStartY;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0C0A09';

  if (isEvidenceFormat) {
    ctx.font = `20px ${serifFont}`;
    for (const line of introLines) {
      if (line.text) {
        ctx.fillText(line.text, padX + line.indent, by);
      }
      by += lineH;
    }

    const tableTopY = by + 12;
    let ty = tableTopY;
    const x1 = padX;
    const x2 = x1 + col1W;
    const x3 = x2 + col2W;
    const x4 = x1 + contentW;

    // Header row fill & border
    ctx.fillStyle = '#FAF8F5';
    ctx.fillRect(x1, ty, contentW, tableHeaderH);
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x1, ty, contentW, tableHeaderH);
    ctx.beginPath();
    ctx.moveTo(x2, ty);
    ctx.lineTo(x2, ty + tableHeaderH);
    ctx.moveTo(x3, ty);
    ctx.lineTo(x3, ty + tableHeaderH);
    ctx.stroke();

    ctx.fillStyle = '#0C0A09';
    ctx.font = `bold 17px ${serifFont}`;
    ctx.textAlign = 'center';
    ctx.fillText('EXHIBIT', x1 + col1W / 2, ty + 32);
    ctx.fillText('DESCRIPTION / DOCUMENT', x2 + col2W / 2, ty + 32);
    ctx.fillText('PURPOSE', x3 + col3W / 2, ty + 32);

    ty += tableHeaderH;

    for (const row of measuredRows) {
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x1, ty, contentW, row.rowH);
      ctx.beginPath();
      ctx.moveTo(x2, ty);
      ctx.lineTo(x2, ty + row.rowH);
      ctx.moveTo(x3, ty);
      ctx.lineTo(x3, ty + row.rowH);
      ctx.stroke();

      ctx.fillStyle = '#0C0A09';

      // Exhibit column (centered)
      ctx.font = `bold 17px ${serifFont}`;
      ctx.textAlign = 'center';
      let cy = ty + cellPadY + 18;
      for (const l of row.exhibitLines) {
        if (l.text) ctx.fillText(l.text, x1 + col1W / 2, cy);
        cy += tableLineH;
      }

      // Description column
      ctx.font = `17px ${serifFont}`;
      ctx.textAlign = 'left';
      cy = ty + cellPadY + 18;
      for (const l of row.descLines) {
        if (l.text) ctx.fillText(l.text, x2 + cellPadX, cy);
        cy += tableLineH;
      }

      // Purpose column
      cy = ty + cellPadY + 18;
      for (const l of row.purposeLines) {
        if (l.text) ctx.fillText(l.text, x3 + cellPadX, cy);
        cy += tableLineH;
      }

      ty += row.rowH;
    }
    void x4;
  } else {
    ctx.font = `21px ${serifFont}`;
    for (const line of introLines) {
      if (line.text) {
        ctx.fillText(line.text, padX + line.indent, by);
      }
      by += lineH;
    }

    if (bodyLines.length > 0) {
      by += 18;
      for (const line of bodyLines) {
        if (line.text) {
          ctx.fillText(line.text, padX + line.indent, by);
        }
        by += lineH;
      }
    }
  }

  // 6. Signature Block (Right-Aligned)
  const sigColW = 380;
  const sigCenterX = W - padX - sigColW / 2;
  let sy = sigBlockStartY;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0C0A09';
  ctx.font = `bold 18px ${serifFont}`;
  ctx.fillText(isEvidenceFormat ? 'RESPECTFULLY SUBMITTED.' : 'SO ORDERED.', sigCenterX, sy);

  const lineY = sy + sigBoxH;

  if (sigImg) {
    const rotDeg = record.rtcSignatureRotation ?? 0;
    const norm = ((rotDeg % 360) + 360) % 360;
    const swap = norm === 90 || norm === 270;
    const maxW = 290;
    const maxH = 88;
    const natW = swap ? sigImg.naturalHeight : sigImg.naturalWidth;
    const natH = swap ? sigImg.naturalWidth : sigImg.naturalHeight;
    const scale = Math.min(maxW / natW, maxH / natH, 1);
    const drawW = sigImg.naturalWidth * scale;
    const drawH = sigImg.naturalHeight * scale;

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.translate(sigCenterX, lineY - maxH / 2 - 4);
    ctx.rotate((rotDeg * Math.PI) / 180);
    ctx.drawImage(sigImg, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }

  ctx.strokeStyle = '#A8A29E';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sigCenterX - sigColW / 2, lineY);
  ctx.lineTo(sigCenterX + sigColW / 2, lineY);
  ctx.stroke();

  ctx.fillStyle = '#0C0A09';
  ctx.font = `bold 18px ${serifFont}`;
  ctx.fillText(judgeName, sigCenterX, lineY + 26);

  ctx.fillStyle = '#57534E';
  ctx.font = `17px ${serifFont}`;
  ctx.fillText(judgeTitle, sigCenterX, lineY + 50);

  // Subtle footer line
  ctx.fillStyle = '#A8A29E';
  ctx.font = `13px ${sansFont}`;
  ctx.textAlign = 'center';
  ctx.fillText(
    `PRRP Official Case Record · ${record.docketNumber} · ${formatCaseStage(record.stage)}`,
    centerX,
    totalHeight - 36
  );

  // Export high-quality JPEG
  const suffix = isEvidenceFormat ? 'Formal_Offer_of_Evidence' : 'Case_Record';
  const filename = `${safeFilenamePart(record.docketNumber)}_${suffix}.jpg`;
  canvas.toBlob(
    (blob) => {
      if (blob) {
        triggerFileDownload(filename, 'image/jpeg', blob);
      }
    },
    'image/jpeg',
    0.95
  );
}

// Backward-compatible alias in case anything calls the previous export name
export const downloadCaseRecordHtml = downloadCaseRecordJpeg;
