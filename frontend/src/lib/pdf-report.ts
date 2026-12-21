export interface PaymentReportRow {
  bookingRef: string;
  reference: string;
  guestName: string;
  categoryName: string;
  branchName: string;
  methodLabel: string;
  statusLabel: string;
  amount: number;
  dateText: string;
}

export interface PaymentReportOptions {
  hotelName: string;
  preparedBy: string;
  branchScope: string;
  filterLabel: string;
  totalRevenue: number;
  totalsByMethod: {
    PAYSTACK: number;
    POS: number;
    BANK_TRANSFER: number;
    CASH: number;
  };
  rows: PaymentReportRow[];
}

const PAGE_W = 842; // A4 Landscape width (pt)
const PAGE_H = 595; // A4 Landscape height (pt)
const MARGIN_X = 36;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 770pt

// Approximate Helvetica character widths (in 1/1000 em) for clean right-alignment
function estimateTextWidth(text: string, fontSize: number, bold = false): number {
  let units = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ') units += 278;
    else if ('ilI.,:;\'!|'.includes(ch)) units += 278;
    else if ('fjt()[]-'.includes(ch)) units += 333;
    else if ('r'.includes(ch)) units += 360;
    else if ('mwMW'.includes(ch)) units += 833;
    else if (ch >= 'A' && ch <= 'Z') units += 667;
    else if (ch >= '0' && ch <= '9') units += 556;
    else units += 540;
  }
  const scale = bold ? 1.04 : 1;
  return (units / 1000) * fontSize * scale;
}

function sanitizePdfText(input: string): string {
  return String(input || '')
    .replace(/₦/g, 'NGN ')
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/•/g, '-')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pdfEscape(input: string): string {
  return sanitizePdfText(input)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function fitText(input: string, maxWidthPt: number, fontSize: number, bold = false): string {
  const clean = sanitizePdfText(input);
  if (estimateTextWidth(clean, fontSize, bold) <= maxWidthPt) return clean;
  let cut = clean;
  while (cut.length > 1 && estimateTextWidth(`${cut}...`, fontSize, bold) > maxWidthPt) {
    cut = cut.slice(0, -1);
  }
  return `${cut.trimEnd()}...`;
}

function hexToRgb(hex: string): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return `${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}`;
}

function formatNgn(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `NGN ${new Intl.NumberFormat('en-NG').format(num)}`;
}

class PageStreamBuilder {
  private ops: string[] = [];

  fillRect(x: number, yTop: number, w: number, h: number, hex: string): void {
    const yBottom = PAGE_H - yTop - h;
    this.ops.push(`${hexToRgb(hex)} rg ${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  }

  strokeRect(x: number, yTop: number, w: number, h: number, hex: string, lineWidth = 0.75): void {
    const yBottom = PAGE_H - yTop - h;
    this.ops.push(
      `${lineWidth.toFixed(2)} w ${hexToRgb(hex)} RG ${x.toFixed(2)} ${yBottom.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
    );
  }

  line(x1: number, y1Top: number, x2: number, y2Top: number, hex: string, lineWidth = 0.6): void {
    const y1 = PAGE_H - y1Top;
    const y2 = PAGE_H - y2Top;
    this.ops.push(
      `${lineWidth.toFixed(2)} w ${hexToRgb(hex)} RG ${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S`
    );
  }

  text(
    rawText: string,
    x: number,
    yTop: number,
    fontSize: number,
    hex: string,
    options?: { bold?: boolean; align?: 'left' | 'right'; maxWidth?: number }
  ): void {
    const bold = options?.bold ?? false;
    const align = options?.align ?? 'left';
    const text = options?.maxWidth
      ? fitText(rawText, options.maxWidth, fontSize, bold)
      : sanitizePdfText(rawText);
    const width = estimateTextWidth(text, fontSize, bold);
    const drawX = align === 'right' ? x - width : x;
    const baselineY = PAGE_H - yTop - fontSize * 0.82;
    const fontKey = bold ? '/F2' : '/F1';
    this.ops.push(
      `BT ${fontKey} ${fontSize.toFixed(1)} Tf ${hexToRgb(hex)} rg 1 0 0 1 ${drawX.toFixed(2)} ${baselineY.toFixed(2)} Tm (${pdfEscape(text)}) Tj ET`
    );
  }

  build(): string {
    return this.ops.join('\n');
  }
}

export function buildPaymentReportPdf(opts: PaymentReportOptions): Uint8Array {
  const generatedAt = new Date().toLocaleString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const cols = [
    { key: 'date', label: 'DATE', x: MARGIN_X + 8, w: 78, align: 'left' as const },
    { key: 'booking', label: 'BOOKING CODE', x: MARGIN_X + 92, w: 108, align: 'left' as const },
    { key: 'guest', label: 'GUEST', x: MARGIN_X + 206, w: 120, align: 'left' as const },
    { key: 'room', label: 'ROOM TYPE', x: MARGIN_X + 332, w: 100, align: 'left' as const },
    { key: 'branch', label: 'BRANCH', x: MARGIN_X + 438, w: 96, align: 'left' as const },
    { key: 'method', label: 'PAID BY', x: MARGIN_X + 540, w: 78, align: 'left' as const },
    { key: 'status', label: 'STATUS', x: MARGIN_X + 624, w: 50, align: 'left' as const },
    { key: 'amount', label: 'AMOUNT', x: MARGIN_X + CONTENT_W - 8, w: 86, align: 'right' as const },
  ];

  const ROW_H = 26;
  const HEADER_H = 24;
  const BOTTOM_LIMIT = PAGE_H - 46;

  const pages: PageStreamBuilder[] = [];

  const startFirstPage = (): { pb: PageStreamBuilder; y: number } => {
    const pb = new PageStreamBuilder();

    // Forest-green header banner + champagne gold accent bar
    pb.fillRect(MARGIN_X, 24, CONTENT_W, 68, '#0D3127');
    pb.fillRect(MARGIN_X, 92, CONTENT_W, 3, '#C5A059');

    pb.text(opts.hotelName.toUpperCase(), MARGIN_X + 18, 38, 16, '#FFFFFF', {
      bold: true,
      maxWidth: 420,
    });
    pb.text('Payment Report', MARGIN_X + 18, 60, 11.5, '#E5C98B', { bold: true });
    pb.text(`${opts.branchScope}  -  Filter: ${opts.filterLabel}`, MARGIN_X + 18, 76, 8.5, '#CBE2D9', {
      maxWidth: 420,
    });

    pb.text(`Generated: ${generatedAt}`, MARGIN_X + CONTENT_W - 18, 42, 8.5, '#E5EFEA', {
      align: 'right',
    });
    pb.text(`Prepared by: ${opts.preparedBy}`, MARGIN_X + CONTENT_W - 18, 57, 8.5, '#CBE2D9', {
      align: 'right',
      maxWidth: 280,
    });
    pb.text(`Total Entries: ${opts.rows.length}`, MARGIN_X + CONTENT_W - 18, 72, 8.5, '#E5C98B', {
      bold: true,
      align: 'right',
    });

    // 5 Summary KPI Cards
    const cardGap = 10;
    const cardW = (CONTENT_W - cardGap * 4) / 5;
    const cardY = 108;
    const cardH = 54;

    const cards = [
      {
        label: 'TOTAL MONEY RECEIVED',
        value: formatNgn(opts.totalRevenue),
        sub: `${opts.rows.length} payments`,
        dark: true,
      },
      {
        label: 'ONLINE PAYMENTS',
        value: formatNgn(opts.totalsByMethod.PAYSTACK),
        sub: 'Paystack Online',
        dark: false,
      },
      {
        label: 'POS CARD',
        value: formatNgn(opts.totalsByMethod.POS),
        sub: 'Front Desk POS',
        dark: false,
      },
      {
        label: 'BANK TRANSFER',
        value: formatNgn(opts.totalsByMethod.BANK_TRANSFER),
        sub: 'Direct Transfer',
        dark: false,
      },
      {
        label: 'CASH',
        value: formatNgn(opts.totalsByMethod.CASH),
        sub: 'Cash Payments',
        dark: false,
      },
    ];

    cards.forEach((c, idx) => {
      const cx = MARGIN_X + idx * (cardW + cardGap);
      if (c.dark) {
        pb.fillRect(cx, cardY, cardW, cardH, '#0D3127');
        pb.strokeRect(cx, cardY, cardW, cardH, '#C5A059', 0.9);
        pb.text(c.label, cx + 10, cardY + 9, 7, '#E5C98B', { bold: true, maxWidth: cardW - 20 });
        pb.text(c.value, cx + 10, cardY + 23, 12, '#FFFFFF', { bold: true, maxWidth: cardW - 20 });
        pb.text(c.sub, cx + 10, cardY + 40, 7.5, '#B8D2C8', { maxWidth: cardW - 20 });
      } else {
        pb.fillRect(cx, cardY, cardW, cardH, '#F7F6F2');
        pb.strokeRect(cx, cardY, cardW, cardH, '#DDD8CC', 0.75);
        pb.text(c.label, cx + 10, cardY + 9, 7, '#64736D', { bold: true, maxWidth: cardW - 20 });
        pb.text(c.value, cx + 10, cardY + 23, 11.5, '#0B251E', { bold: true, maxWidth: cardW - 20 });
        pb.text(c.sub, cx + 10, cardY + 40, 7.5, '#7A8681', { maxWidth: cardW - 20 });
      }
    });

    const tableY = 176;
    drawTableHeader(pb, tableY);
    pages.push(pb);
    return { pb, y: tableY + HEADER_H };
  };

  const startNextPage = (): { pb: PageStreamBuilder; y: number } => {
    const pb = new PageStreamBuilder();
    pb.fillRect(MARGIN_X, 24, CONTENT_W, 28, '#0D3127');
    pb.fillRect(MARGIN_X, 52, CONTENT_W, 2, '#C5A059');
    pb.text(`${opts.hotelName.toUpperCase()}  -  Payment Report (Continued)`, MARGIN_X + 14, 33, 10, '#FFFFFF', {
      bold: true,
    });
    pb.text(`Filter: ${opts.filterLabel}`, MARGIN_X + CONTENT_W - 14, 34, 8.5, '#E5C98B', {
      align: 'right',
    });

    const tableY = 66;
    drawTableHeader(pb, tableY);
    pages.push(pb);
    return { pb, y: tableY + HEADER_H };
  };

  const drawTableHeader = (pb: PageStreamBuilder, y: number) => {
    pb.fillRect(MARGIN_X, y, CONTENT_W, HEADER_H, '#144537');
    for (const col of cols) {
      pb.text(col.label, col.x, y + 8, 7.5, '#E5C98B', {
        bold: true,
        align: col.align,
        maxWidth: col.w,
      });
    }
  };

  let { pb, y } = startFirstPage();

  if (opts.rows.length === 0) {
    pb.fillRect(MARGIN_X, y, CONTENT_W, 38, '#FAF9F6');
    pb.strokeRect(MARGIN_X, y, CONTENT_W, 38, '#E6E3DA', 0.6);
    pb.text('No payments found for this filter.', MARGIN_X + 16, y + 14, 10, '#64736D');
  } else {
    opts.rows.forEach((row, idx) => {
      if (y + ROW_H > BOTTOM_LIMIT) {
        const next = startNextPage();
        pb = next.pb;
        y = next.y;
      }

      if (idx % 2 === 1) {
        pb.fillRect(MARGIN_X, y, CONTENT_W, ROW_H, '#FAF9F6');
      } else {
        pb.fillRect(MARGIN_X, y, CONTENT_W, ROW_H, '#FFFFFF');
      }
      pb.line(MARGIN_X, y + ROW_H, MARGIN_X + CONTENT_W, y + ROW_H, '#E6E3DA', 0.5);

      const textY = y + 8.5;
      pb.text(row.dateText, cols[0].x, textY, 8, '#55625D', { maxWidth: cols[0].w });
      pb.text(row.bookingRef, cols[1].x, textY, 8.2, '#0B251E', { bold: true, maxWidth: cols[1].w });
      pb.text(row.guestName, cols[2].x, textY, 8.2, '#0B251E', { bold: true, maxWidth: cols[2].w });
      pb.text(row.categoryName, cols[3].x, textY, 8, '#55625D', { maxWidth: cols[3].w });
      pb.text(row.branchName, cols[4].x, textY, 8, '#55625D', { maxWidth: cols[4].w });
      pb.text(row.methodLabel, cols[5].x, textY, 8, '#0B251E', { maxWidth: cols[5].w });

      const statusColor =
        row.statusLabel === 'Paid'
          ? '#134738'
          : row.statusLabel === 'Pending'
          ? '#8E6A26'
          : '#B91C1C';
      pb.text(row.statusLabel, cols[6].x, textY, 8, statusColor, { bold: true, maxWidth: cols[6].w });
      pb.text(formatNgn(row.amount), cols[7].x, textY, 8.5, '#0D3127', {
        bold: true,
        align: 'right',
        maxWidth: cols[7].w,
      });

      y += ROW_H;
    });

    // Summary Total Footer Row
    if (y + 28 > BOTTOM_LIMIT) {
      const next = startNextPage();
      pb = next.pb;
      y = next.y;
    }
    pb.fillRect(MARGIN_X, y, CONTENT_W, 28, '#E9F3EF');
    pb.strokeRect(MARGIN_X, y, CONTENT_W, 28, '#144537', 0.8);
    pb.text(`TOTAL (${opts.rows.length} PAYMENTS)`, MARGIN_X + 10, y + 9, 9, '#0D3127', { bold: true });
    pb.text(formatNgn(opts.totalRevenue), cols[7].x, y + 9, 10, '#0D3127', {
      bold: true,
      align: 'right',
    });
  }

  // Add page footers
  const totalPages = pages.length;
  pages.forEach((pageBuilder, i) => {
    const footerY = PAGE_H - 30;
    pageBuilder.line(MARGIN_X, footerY - 6, MARGIN_X + CONTENT_W, footerY - 6, '#DDD8CC', 0.5);
    pageBuilder.text(`${opts.hotelName}  -  Official Payment Report`, MARGIN_X, footerY, 8, '#64736D');
    pageBuilder.text(`Page ${i + 1} of ${totalPages}`, MARGIN_X + CONTENT_W, footerY, 8, '#64736D', {
      align: 'right',
    });
  });

  // Assemble valid PDF 1.4 binary with exact byte offsets
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;

  const pushStr = (s: string) => {
    const bytes = encoder.encode(s);
    chunks.push(bytes);
    offset += bytes.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  const offsets: number[] = [0]; // obj 0 is free

  const pageObjIds: number[] = [];
  const firstPageObjId = 5;
  for (let i = 0; i < pages.length; i++) {
    pageObjIds.push(firstPageObjId + i * 2 + 1);
  }

  const writeObj = (id: number, body: string) => {
    offsets[id] = offset;
    pushStr(`${id} 0 obj\n${body}\nendobj\n`);
  };

  writeObj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  writeObj(
    2,
    `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`
  );
  writeObj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  writeObj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');

  pages.forEach((pageBuilder, idx) => {
    const streamObjId = firstPageObjId + idx * 2;
    const pageObjId = streamObjId + 1;
    const streamContent = pageBuilder.build();
    const streamBytes = encoder.encode(streamContent);

    offsets[streamObjId] = offset;
    pushStr(`${streamObjId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    chunks.push(streamBytes);
    offset += streamBytes.length;
    pushStr('\nendstream\nendobj\n');

    writeObj(
      pageObjId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamObjId} 0 R >>`
    );
  });

  const xrefOffset = offset;
  const totalObjects = offsets.length;
  pushStr(`xref\n0 ${totalObjects}\n`);
  pushStr('0000000000 65535 f \n');
  for (let id = 1; id < totalObjects; id++) {
    pushStr(`${String(offsets[id]).padStart(10, '0')} 00000 n \n`);
  }

  pushStr(
    `trailer\n<< /Size ${totalObjects} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  );

  const output = new Uint8Array(offset);
  let pos = 0;
  for (const c of chunks) {
    output.set(c, pos);
    pos += c.length;
  }
  return output;
}

export function downloadPaymentReportPdf(opts: PaymentReportOptions, filename: string): void {
  const bytes = buildPaymentReportPdf(opts);
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
