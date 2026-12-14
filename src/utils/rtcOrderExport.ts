import type { CourtCalendarRow, RtcOrderDocument } from '../types.ts';

function safeFilenamePart(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'rtc_order';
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
  const paragraphs = (text || '').split(/\r?\n/);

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

export function buildRtcOrderParagraphs(order: RtcOrderDocument): string[] {
  if (order.orderType === 'INFORMATION') {
    const pos = order.undersignedPosition?.trim() || 'Prosecutor';
    const accused = order.accusedOrRespondent?.trim() || 'Accused';
    const violation = order.violationFor?.trim() || 'Article / Statute Violated';
    const date = order.incidentDate?.trim() || 'Date';
    const addr = order.incidentAddress?.trim() || 'Address';
    const crime = order.crimeDetails?.trim() || 'acts constituting the offense charged';
    const issued = order.issuanceDate?.trim() || 'Date';
    const bail = order.bailRecommended?.trim() || 'XXX';

    return [
      `The undersigned ${pos} of the National Capital Judicial Region accuses ${accused}, for VIOLATION OF ${violation}, committed as follows:`,
      `That on ${date}, at ${addr} and within the jurisdiction of the Honorable Court, the said accused, with deliberate intent, did then and there, ${crime}.`,
      'Contrary To Law',
      `National Capital Region, Philippines, ${issued}.`,
      `BAIL RECOMMENDED: ₱ ${bail}`,
    ];
  }

  if (order.orderType === 'WARRANT_OF_ARREST') {
    const name = order.arrestName?.trim() || order.accusedOrRespondent?.trim() || 'NAME';
    const addr = order.arrestAddress?.trim() || 'ADDRESS';
    const crimes = order.crimesList?.trim() || order.violationFor?.trim() || 'CRIMES';
    const bail = order.bailStatus?.trim() || 'BAIL / NO BAIL';
    const date = order.issuanceDate?.trim() || 'DATE';

    return [
      'TO ANY OFFICER OF THE LAW:',
      `You are hereby commanded to arrest ${name} who is to be found at ${addr} or anywhere in the Philippines and who has been accused before this Court with the crimes of ${crimes} and deliver them forthwith to the Police Station or Jail.`,
      'You are enjoined to execute this warrant of arrest within ten (10) days from receipt hereof. Within ten (10) days after the expiration of such period, you are directed to make a report thereon to this court and in case of your failure to execute the same, to state the reason therefore.',
      `There was ${bail} for the provisional liberty of the accused in this case.`,
      `National Capital Region, Philippines, this ${date}.`,
    ];
  }

  if (order.orderType === 'SEARCH_WARRANT') {
    const applicant = order.applicantName?.trim() || 'APPLICANT';
    const witness = order.witnessName?.trim() || 'WITNESS';
    const violation = order.violationStatute?.trim() || order.violationFor?.trim() || 'VIOLATION';
    const respondent = order.accusedOrRespondent?.trim() || 'RESPONDENT';
    const possession = order.possessionItems?.trim() || 'POSSESSION';
    const location = order.searchLocation?.trim() || 'ADDRESS / BELONGING';

    return [
      'TO ANY OFFICER OF THE LAW:',
      `It appearing to the satisfaction of the undersigned after examining under oath applicant ${applicant}, and his witness(es), ${witness}, that there is a probable cause to believe that a violation of ${violation} has been committed and there are good and sufficient reasons to believe that the respondent ${respondent} has in his possession and control ${possession} which is keeping and concealing in the below-captioned premises.`,
      `The location in the premises to be searched is ${location}.`,
      `You are hereby commanded to make an immediate search of the premises of respondent ${respondent}.`,
    ];
  }

  return [];
}

export function formatOrderTypeHeading(orderType: RtcOrderDocument['orderType']): string {
  switch (orderType) {
    case 'INFORMATION':
      return 'INFORMATION';
    case 'WARRANT_OF_ARREST':
      return 'WARRANT OF ARREST';
    case 'SEARCH_WARRANT':
      return 'SEARCH WARRANT';
    case 'COURT_CALENDAR':
      return 'COURT CALENDAR';
  }
}

export function downloadRtcOrderText(order: RtcOrderDocument): void {
  const heading = formatOrderTypeHeading(order.orderType);
  const lines: string[] = [];

  if (order.orderType === 'COURT_CALENDAR') {
    lines.push(
      order.countryLine || 'Philippine Republic Roleplay',
      order.departmentLine || 'Department of Justice',
      order.regionLine || 'National Capital Judicial Region',
      '====================================================================',
      order.presidingJudgeHeader || 'HON. GEMS DEFENSOR',
      order.presidingJudgeSubtitle || 'Presiding Judge',
      '',
      'COURT CALENDAR',
      order.calendarDateTime || '',
      '====================================================================',
      ''
    );

    const rows = order.calendarRows || [];
    rows.forEach((row, idx) => {
      lines.push(
        `[${row.rowNumber || String(idx + 1)}] ${row.criminalCaseNo}`,
        `    TITLE       : ${row.caseTitle}`,
        `    FOR         : ${row.forCharge}`,
        `    PROSECUTOR  : ${row.prosecutorName} (${row.prosecutorRole || 'Prosecutor'})`,
        `    DEFENSE     : ${row.defenseName || 'N/A'} (${row.defenseRole || 'For the accused'})`,
        `    PROCEEDINGS : ${row.proceedingsType}`,
        `    SCHEDULE    : ${row.scheduleText}`,
        '--------------------------------------------------------------------'
      );
    });
  } else {
    const partyLabel = order.orderType === 'SEARCH_WARRANT' ? 'Respondent' : 'Accused';
    const casePrefix =
      order.orderType === 'SEARCH_WARRANT' ? 'SEARCH WARRANT NO.' : 'CRIMINAL CASE NO.';

    lines.push(
      order.countryLine || 'Philippine Republic Roleplay',
      order.departmentLine || 'Department of Justice',
      order.regionLine || 'National Capital Judicial Region',
      ''
    );

    if (order.orderType !== 'INFORMATION') {
      lines.push(`${casePrefix} ${order.caseNumber}`, '');
    }

    lines.push(
      `${order.plaintiff || 'Plaintiff'},`,
      order.orderType === 'INFORMATION' ? '                      Plaintiff' : '                      Plaintiff,',
      '  -versus-',
      `${order.accusedOrRespondent || partyLabel},`,
      order.orderType === 'INFORMATION'
        ? `                      ${partyLabel}`
        : `                      ${partyLabel},`,
      ''
    );

    if (order.orderType === 'INFORMATION') {
      lines.push(
        `${casePrefix} ${order.caseNumber}`,
        order.violationFor ? `FOR: Violation of ${order.violationFor}` : '',
        '',
        'INFORMATION',
        ''
      );
    } else {
      lines.push(heading, '');
    }

    lines.push(...buildRtcOrderParagraphs(order).map((p) => `${p}\n`));
  }

  lines.push(
    '',
    '--------------------------------------------------------------------',
    `Signed Status : ${order.signed ? 'OFFICIALLY SIGNED' : 'PENDING SIGNATURE'}`,
    `Name          : ${order.signerName || 'Hon. Judge'}`,
    `Position      : ${order.signerTitle || 'Judge'}`,
    '--------------------------------------------------------------------'
  );

  const safeId = safeFilenamePart(`${heading}_${order.caseNumber || order.id}`);
  triggerFileDownload(`${safeId}.txt`, 'text/plain;charset=utf-8', lines.filter((l) => l !== undefined).join('\n'));
}

export async function downloadRtcOrderJpeg(order: RtcOrderDocument): Promise<void> {
  const [prrpLogoImg, sigImg] = await Promise.all([
    loadImageSafe('/assets/aistudio/image_67f3e6a9.png'),
    order.signed ? loadImageSafe('/assets/aistudio/image_f8a26b18.png') : Promise.resolve(null),
  ]);

  const drawCroppedPrrpLogo = (
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    dx: number,
    dy: number,
    size: number,
    alpha = 1
  ) => {
    // Source emblem bounds inside 286x111 PNG: x=86..190, y=0..104
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(img, 86, 0, 104, 104, dx, dy, size, size);
    ctx.restore();
  };

  const W = 1200;
  const padX = 96;
  const contentW = W - padX * 2;
  const serifFont = 'Georgia, "Times New Roman", Times, serif';
  const sansFont = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  const measureCanvas = document.createElement('canvas');
  measureCanvas.width = W;
  measureCanvas.height = 100;
  const mctx = measureCanvas.getContext('2d');
  if (!mctx) return;

  const heading = formatOrderTypeHeading(order.orderType);
  const headerTopY = 58;
  const headerLogoSize = 96;
  const centerX = W / 2;

  if (order.orderType === 'COURT_CALENDAR') {
    const rows: CourtCalendarRow[] =
      order.calendarRows && order.calendarRows.length > 0
        ? order.calendarRows
        : [
            {
              id: 'empty',
              rowNumber: '1',
              criminalCaseNo: 'Criminal Case No.: 26-0002-1',
              caseTitle: 'PP vs. DON PABLO',
              forCharge: 'Violation',
              prosecutorName: 'Prosecutor',
              prosecutorRole: 'Prosecutor',
              defenseName: 'N/A',
              defenseRole: 'For the accused',
              proceedingsType: 'Pre-Trial',
              scheduleText: 'TBD',
            },
          ];

    const col1W = Math.round(contentW * 0.12);
    const col2W = Math.round(contentW * 0.6);
    const col3W = contentW - col1W - col2W;
    const cellPadX = 16;
    const cellPadY = 18;
    const rowLineH = 26;

    interface MeasuredCalRow {
      col1Lines: WrappedLine[];
      col2CaseNo: WrappedLine[];
      col2Title: WrappedLine[];
      col2For: WrappedLine[];
      col2Pros: WrappedLine[];
      col2Def: WrappedLine[];
      col3Proc: WrappedLine[];
      col3Sched: WrappedLine[];
      rowH: number;
    }

    const measuredRows: MeasuredCalRow[] = rows.map((row, idx) => {
      mctx.font = `17px ${serifFont}`;
      const col1Lines = wrapTextLines(mctx, `${row.rowNumber || idx + 1}`, col1W - cellPadX * 2);
      mctx.font = `bold 17px ${serifFont}`;
      const col2CaseNo = wrapTextLines(mctx, row.criminalCaseNo, col2W - cellPadX * 2);
      const col2Title = wrapTextLines(mctx, row.caseTitle, col2W - cellPadX * 2);
      mctx.font = `17px ${serifFont}`;
      const col2For = wrapTextLines(mctx, `For: ${row.forCharge}`, col2W - cellPadX * 2);
      const col2Pros = wrapTextLines(
        mctx,
        `${row.prosecutorName}\n${row.prosecutorRole || 'Prosecutor'}`,
        col2W - cellPadX * 2
      );
      const col2Def = wrapTextLines(
        mctx,
        `${row.defenseName || 'N/A'}\n${row.defenseRole || 'For the accused'}`,
        col2W - cellPadX * 2
      );
      mctx.font = `bold 17px ${serifFont}`;
      const col3Proc = wrapTextLines(mctx, row.proceedingsType, col3W - cellPadX * 2);
      mctx.font = `17px ${serifFont}`;
      const col3Sched = wrapTextLines(mctx, row.scheduleText, col3W - cellPadX * 2);

      const h1 = col1Lines.length * rowLineH;
      const h2 =
        col2CaseNo.length * rowLineH +
        4 +
        col2Title.length * rowLineH +
        18 +
        col2For.length * rowLineH +
        18 +
        col2Pros.length * rowLineH +
        18 +
        col2Def.length * rowLineH;
      const h3 = col3Proc.length * rowLineH + 38 + col3Sched.length * rowLineH;

      const rowH = Math.max(h1, h2, h3, 140) + cellPadY * 2;
      return {
        col1Lines,
        col2CaseNo,
        col2Title,
        col2For,
        col2Pros,
        col2Def,
        col3Proc,
        col3Sched,
        rowH,
      };
    });

    const tableHeaderH = 52;
    const tableStartY = headerTopY + headerLogoSize + 265;
    const tableTotalH = tableHeaderH + measuredRows.reduce((s, r) => s + r.rowH, 0);
    const sigBlockStartY = tableStartY + tableTotalH + 54;
    const sigBoxH = order.signed ? 112 : 68;
    const totalHeight = Math.max(1260, sigBlockStartY + 28 + sigBoxH + 115);

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = totalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, totalHeight);
    ctx.strokeStyle = '#D6D3D1';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, W - 36, totalHeight - 36);

    if (prrpLogoImg) {
      // Transparent centered security watermark across downloaded paper ONLY
      const wmSize = 540;
      drawCroppedPrrpLogo(
        ctx,
        prrpLogoImg,
        centerX - wmSize / 2,
        Math.round(totalHeight * 0.54) - wmSize / 2,
        wmSize,
        0.13
      );
      // Official header seal logo
      drawCroppedPrrpLogo(
        ctx,
        prrpLogoImg,
        centerX - headerLogoSize / 2,
        headerTopY,
        headerLogoSize,
        1
      );
    }

    let y = headerTopY + headerLogoSize + 24;
    ctx.fillStyle = '#0C0A09';
    ctx.textAlign = 'center';
    ctx.font = `bold 19px ${serifFont}`;
    ctx.fillText(order.countryLine || 'Philippine Republic Roleplay', centerX, y);
    y += 26;
    ctx.font = `bold 18px ${serifFont}`;
    ctx.fillText(order.departmentLine || 'Department of Justice', centerX, y);
    y += 25;
    ctx.font = `17px ${serifFont}`;
    ctx.fillText(order.regionLine || 'National Capital Judicial Region', centerX, y);
    y += 14;
    ctx.strokeStyle = '#D6D3D1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(W - padX, y);
    ctx.stroke();
    y += 38;

    ctx.fillStyle = '#0C0A09';
    ctx.font = `bold 21px ${serifFont}`;
    ctx.fillText((order.presidingJudgeHeader || 'HON. GEMS DEFENSOR').toUpperCase(), centerX, y);
    y += 28;
    ctx.font = `18px ${serifFont}`;
    ctx.fillStyle = '#1C1917';
    ctx.fillText(order.presidingJudgeSubtitle || 'Presiding Judge', centerX, y);
    y += 42;
    ctx.fillStyle = '#0C0A09';
    ctx.font = `bold 22px ${serifFont}`;
    ctx.fillText('COURT CALENDAR', centerX, y);
    y += 30;
    ctx.font = `18px ${serifFont}`;
    ctx.fillText(order.calendarDateTime || '', centerX, y);

    const x1 = padX;
    const x2 = x1 + col1W;
    const x3 = x2 + col2W;
    let ty = tableStartY;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(x1, ty, contentW, tableHeaderH);
    ctx.strokeStyle = '#1C1917';
    ctx.lineWidth = 1.6;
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
    ctx.fillText('CASE NO.', x1 + col1W / 2, ty + 32);
    ctx.fillText('TITLE', x2 + col2W / 2, ty + 32);
    ctx.fillText('PROCEEDINGS', x3 + col3W / 2, ty + 32);

    ty += tableHeaderH;

    for (const r of measuredRows) {
      ctx.strokeStyle = '#1C1917';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x1, ty, contentW, r.rowH);
      ctx.beginPath();
      ctx.moveTo(x2, ty);
      ctx.lineTo(x2, ty + r.rowH);
      ctx.moveTo(x3, ty);
      ctx.lineTo(x3, ty + r.rowH);
      ctx.stroke();

      ctx.fillStyle = '#0C0A09';

      // Column 1: Row No.
      let cy1 = ty + cellPadY + 18;
      ctx.textAlign = 'center';
      ctx.font = `17px ${serifFont}`;
      for (const l of r.col1Lines) {
        if (l.text) ctx.fillText(l.text, x1 + col1W / 2, cy1);
        cy1 += rowLineH;
      }

      // Column 2: Case No., Title, For, Prosecutor, Defense
      ctx.textAlign = 'left';
      let cy2 = ty + cellPadY + 18;
      ctx.font = `bold 17px ${serifFont}`;
      for (const l of r.col2CaseNo) {
        if (l.text) ctx.fillText(l.text, x2 + cellPadX, cy2);
        cy2 += rowLineH;
      }
      cy2 += 4;
      for (const l of r.col2Title) {
        if (l.text) ctx.fillText(l.text, x2 + cellPadX, cy2);
        cy2 += rowLineH;
      }
      cy2 += 18;
      ctx.font = `17px ${serifFont}`;
      for (const l of r.col2For) {
        if (l.text) ctx.fillText(l.text, x2 + cellPadX, cy2);
        cy2 += rowLineH;
      }
      cy2 += 18;
      for (const l of r.col2Pros) {
        if (l.text) ctx.fillText(l.text, x2 + cellPadX, cy2);
        cy2 += rowLineH;
      }
      cy2 += 18;
      for (const l of r.col2Def) {
        if (l.text) ctx.fillText(l.text, x2 + cellPadX, cy2);
        cy2 += rowLineH;
      }

      // Column 3: Proceedings & Schedule
      let cy3 = ty + cellPadY + 18;
      ctx.font = `bold 17px ${serifFont}`;
      for (const l of r.col3Proc) {
        if (l.text) ctx.fillText(l.text, x3 + cellPadX, cy3);
        cy3 += rowLineH;
      }
      cy3 += 38;
      ctx.font = `17px ${serifFont}`;
      for (const l of r.col3Sched) {
        if (l.text) ctx.fillText(l.text, x3 + cellPadX, cy3);
        cy3 += rowLineH;
      }

      ty += r.rowH;
    }

    drawSignatureBlock(ctx, {
      W,
      padX,
      sigBlockStartY,
      sigBoxH,
      sigImg,
      order,
      serifFont,
      sansFont,
      footerText: `PRRP Official Document · Security Watermark Verified`,
      totalHeight,
    });

    const filename = `${safeFilenamePart(`COURT_CALENDAR_${order.calendarDateTime || order.id}`)}.jpg`;
    canvas.toBlob(
      (blob) => {
        if (blob) triggerFileDownload(filename, 'image/jpeg', blob);
      },
      'image/jpeg',
      0.95
    );
    return;
  }

  // INFORMATION, WARRANT OF ARREST, SEARCH WARRANT exact format layout
  const isInformation = order.orderType === 'INFORMATION';
  const partyRole = order.orderType === 'SEARCH_WARRANT' ? 'Respondent' : 'Accused';
  const casePrefix =
    order.orderType === 'SEARCH_WARRANT' ? 'SEARCH WARRANT NO.' : 'CRIMINAL CASE NO.';

  const leftColW = Math.round(contentW * 0.52);
  const rightColX = padX + leftColW + 32;
  const rightColW = contentW - leftColW - 32;

  mctx.font = `bold 18px ${serifFont}`;
  const plaintiffLines = wrapTextLines(mctx, `${order.plaintiff || 'Plaintiff'},`, leftColW);
  const accusedLines = wrapTextLines(
    mctx,
    `${order.accusedOrRespondent || partyRole},`,
    leftColW
  );

  const leftColH = plaintiffLines.length * 26 + 34 + 34 + accusedLines.length * 26 + 34;

  mctx.font = `bold 18px ${serifFont}`;
  const rightHeaderText = isInformation ? `${casePrefix} ${order.caseNumber}` : heading;
  const rightTopLines = wrapTextLines(mctx, rightHeaderText, rightColW);
  mctx.font = `18px ${serifFont}`;
  const forLines =
    isInformation && order.violationFor?.trim()
      ? wrapTextLines(mctx, `FOR: Violation of ${order.violationFor}`, rightColW)
      : [];
  const rightColH = (rightTopLines.length + forLines.length) * 26 + 24;
  const captionH = Math.max(leftColH, rightColH);

  const headerBlockH = isInformation
    ? headerLogoSize + 128
    : headerLogoSize + 164;
  const captionStartY = headerTopY + headerBlockH;
  const headingY = isInformation ? captionStartY + captionH + 34 : captionStartY + captionH + 14;
  const bodyStartY = isInformation ? headingY + 46 : headingY + 20;
  const lineH = 33;

  const paragraphs = buildRtcOrderParagraphs(order);
  mctx.font = `20px ${serifFont}`;
  const wrappedParas = paragraphs.map((p) => {
    const isCommandHeader =
      p === 'TO ANY OFFICER OF THE LAW:' || p.startsWith('BAIL RECOMMENDED:');
    return {
      isBold: isCommandHeader,
      lines: wrapTextLines(mctx, p, contentW, isCommandHeader ? 0 : 48),
    };
  });

  const bodyLinesHeight = wrappedParas.reduce(
    (sum, blk) => sum + blk.lines.length * lineH + 18,
    0
  );

  const sigBlockStartY = bodyStartY + bodyLinesHeight + 36;
  const sigBoxH = order.signed ? 112 : 68;
  const totalHeight = Math.max(1320, sigBlockStartY + 28 + sigBoxH + 115);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, totalHeight);
  ctx.strokeStyle = '#D6D3D1';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, W - 36, totalHeight - 36);

  if (prrpLogoImg) {
    // Transparent centered security watermark across downloaded paper ONLY
    const wmSize = 560;
    drawCroppedPrrpLogo(
      ctx,
      prrpLogoImg,
      centerX - wmSize / 2,
      Math.round(totalHeight * 0.54) - wmSize / 2,
      wmSize,
      0.13
    );
    // Official header seal logo
    drawCroppedPrrpLogo(
      ctx,
      prrpLogoImg,
      centerX - headerLogoSize / 2,
      headerTopY,
      headerLogoSize,
      1
    );
  }

  let y = headerTopY + headerLogoSize + 24;
  ctx.fillStyle = '#0C0A09';
  ctx.textAlign = 'center';
  ctx.font = `bold 19px ${serifFont}`;
  ctx.fillText(order.countryLine || 'Philippine Republic Roleplay', centerX, y);
  y += 26;
  ctx.font = `bold 18px ${serifFont}`;
  ctx.fillText(order.departmentLine || 'Department of Justice', centerX, y);
  y += 25;
  ctx.font = `17px ${serifFont}`;
  ctx.fillText(order.regionLine || 'National Capital Judicial Region', centerX, y);
  y += 14;
  ctx.strokeStyle = '#D6D3D1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(W - padX, y);
  ctx.stroke();

  if (!isInformation) {
    ctx.textAlign = 'left';
    ctx.font = `bold 18px ${serifFont}`;
    ctx.fillText(`${casePrefix} ${order.caseNumber}`, padX, y + 32);
  }

  // Caption Left
  let ly = captionStartY;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0C0A09';
  ctx.font = `bold 18px ${serifFont}`;
  for (const l of plaintiffLines) {
    ctx.fillText(l.text, padX, ly);
    ly += 26;
  }
  ctx.font = `18px ${serifFont}`;
  ctx.textAlign = 'right';
  ctx.fillText(isInformation ? 'Plaintiff' : 'Plaintiff,', padX + leftColW - 24, ly + 4);
  ly += 34;

  ctx.font = `18px ${serifFont}`;
  ctx.textAlign = 'center';
  ctx.fillText('-versus-', padX + leftColW / 2, ly);
  ly += 34;

  ctx.textAlign = 'left';
  ctx.font = `bold 18px ${serifFont}`;
  for (const l of accusedLines) {
    ctx.fillText(l.text, padX, ly);
    ly += 26;
  }
  ctx.font = `18px ${serifFont}`;
  ctx.textAlign = 'right';
  ctx.fillText(
    isInformation ? partyRole : `${partyRole},`,
    padX + leftColW - 24,
    ly + 4
  );

  // Caption Right
  let ry = captionStartY;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0C0A09';
  ctx.font = `bold 18px ${serifFont}`;
  for (const l of rightTopLines) {
    ctx.fillText(l.text, rightColX, ry);
    ry += 26;
  }
  if (forLines.length > 0) {
    ry += 42;
    ctx.font = `18px ${serifFont}`;
    for (const l of forLines) {
      ctx.fillText(l.text, rightColX, ry);
      ry += 26;
    }
  }

  if (isInformation) {
    ctx.fillStyle = '#0C0A09';
    ctx.font = `bold 21px ${serifFont}`;
    ctx.textAlign = 'center';
    ctx.fillText('INFORMATION', centerX, headingY);
  }

  // Body paragraphs
  let by = bodyStartY;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0C0A09';
  for (const blk of wrappedParas) {
    ctx.font = blk.isBold ? `bold 20px ${serifFont}` : `20px ${serifFont}`;
    for (const line of blk.lines) {
      if (line.text) {
        ctx.fillText(line.text, padX + line.indent, by);
      }
      by += lineH;
    }
    by += 18;
  }

  drawSignatureBlock(ctx, {
    W,
    padX,
    sigBlockStartY,
    sigBoxH,
    sigImg,
    order,
    serifFont,
    sansFont,
    footerText: `PRRP Official Document · ${heading} · ${order.caseNumber}`,
    totalHeight,
  });

  const filename = `${safeFilenamePart(`${heading}_${order.caseNumber || order.id}`)}.jpg`;
  canvas.toBlob(
    (blob) => {
      if (blob) triggerFileDownload(filename, 'image/jpeg', blob);
    },
    'image/jpeg',
    0.95
  );
}

function drawSignatureBlock(
  ctx: CanvasRenderingContext2D,
  opts: {
    W: number;
    padX: number;
    sigBlockStartY: number;
    sigBoxH: number;
    sigImg: HTMLImageElement | null;
    order: RtcOrderDocument;
    serifFont: string;
    sansFont: string;
    footerText: string;
    totalHeight: number;
  }
) {
  const { W, padX, sigBlockStartY, sigBoxH, sigImg, order, serifFont, sansFont, footerText, totalHeight } =
    opts;
  const sigColW = 340;
  const sigCenterX = W - padX - sigColW / 2;
  const sy = sigBlockStartY;

  const lineY = sy + sigBoxH;
  if (sigImg) {
    const rotDeg = order.signatureRotation ?? 0;
    const norm = ((rotDeg % 360) + 360) % 360;
    const swap = norm === 90 || norm === 270;
    const maxW = 280;
    const maxH = 84;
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

  ctx.textAlign = 'center';
  ctx.strokeStyle = '#78716C';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sigCenterX - sigColW / 2, lineY);
  ctx.lineTo(sigCenterX + sigColW / 2, lineY);
  ctx.stroke();

  ctx.fillStyle = '#0C0A09';
  ctx.font = `bold 18px ${serifFont}`;
  ctx.fillText(order.signerName || 'Hon. Judge', sigCenterX, lineY + 26);

  ctx.fillStyle = '#44403C';
  ctx.font = `17px ${serifFont}`;
  ctx.fillText(order.signerTitle || 'Judge', sigCenterX, lineY + 50);

  ctx.fillStyle = '#A8A29E';
  ctx.font = `13px ${sansFont}`;
  ctx.textAlign = 'center';
  ctx.fillText(footerText, W / 2, totalHeight - 36);
}
