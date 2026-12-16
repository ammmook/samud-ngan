/* ส่งออกรายงานเป็นไฟล์ Word (.docx) รูปแบบ "บันทึกการปฏิบัติงาน" ฟอนต์ TH SarabunIT๙ */
import { addDays, evHours, M_FULL, pd, r1, sortEv } from './dates.js';

const FONT = 'TH SarabunIT๙'; // ชื่อฟอนต์ตามที่ติดตั้งในเครื่อง (ลงท้ายด้วยเลขเก้าไทย ๙ ไม่มีเว้นวรรคก่อน IT) Word ต้องเรียกชื่อนี้ถึงจะไม่ถอยไปใช้ฟอนต์อื่น
const SZ = 32; // half-points = 16pt
const W = [7567, 850, 850, 1200]; // รวม 10467 = กว้างหน้า A4 ลบขอบ 720 สองข้าง

const thLong = (s) => { const d = pd(s); return d.getDate() + ' ' + M_FULL[d.getMonth()] + ' ' + (d.getFullYear() + 543); };
const mondayOf = (s) => addDays(s, -((pd(s).getDay() + 6) % 7));

/* ปริมาณงาน: น้อยกว่า 1 ชม. แสดงเป็นนาที */
export function qty(hours) {
  if (hours > 0 && hours < 1) return { n: String(Math.round(hours * 60)), unit: 'นาที' };
  return { n: String(r1(hours)), unit: 'ชั่วโมง' };
}

/* จัดกลุ่ม สัปดาห์ -> วัน -> รายการ */
export function groupWeeks(rows) {
  const sorted = [...rows].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : sortEv(a, b)));
  const weeks = [];
  for (const e of sorted) {
    const m = mondayOf(e.date);
    let w = weeks[weeks.length - 1];
    if (!w || w.monday !== m) { w = { monday: m, days: [] }; weeks.push(w); }
    let d = w.days[w.days.length - 1];
    if (!d || d.date !== e.date) { d = { date: e.date, items: [] }; w.days.push(d); }
    d.items.push(e);
  }
  return weeks;
}

/* รายสัปดาห์: รวมรายการชื่อเดียวกันในสัปดาห์เป็นบรรทัดเดียว บวกชั่วโมงให้ (เรียงตามที่เจอก่อน) */
export function mergeByTitle(items) {
  const m = new Map();
  for (const e of items) {
    const k = String(e.title).trim();
    const cur = m.get(k);
    if (cur) cur.hours += evHours(e); else m.set(k, { title: k, hours: evHours(e) });
  }
  return [...m.values()];
}

/* ช่วงวันของสัปดาห์ เฉพาะวันที่มีบันทึก เช่น "1 - 5 ธันวาคม 2569" (ข้ามเดือนจะเขียนเต็มทั้งสองฝั่ง) */
export function weekSpan(week) {
  const a = pd(week.days[0].date), b = pd(week.days[week.days.length - 1].date);
  if (a.getTime() === b.getTime()) return thLong(week.days[0].date);
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) return a.getDate() + ' - ' + thLong(week.days[week.days.length - 1].date);
  return thLong(week.days[0].date) + ' - ' + thLong(week.days[week.days.length - 1].date);
}

export function titleFor(range) {
  const a = pd(range.from), b = pd(range.to);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) return 'บันทึกการปฏิบัติงาน ประจำเดือน ' + M_FULL[a.getMonth()] + ' ' + (a.getFullYear() + 543);
  return 'บันทึกการปฏิบัติงาน ตั้งแต่วันที่ ' + thLong(range.from) + ' ถึง ' + thLong(range.to);
}

/* detail: 'day' = สัปดาห์ → วัน → รายการ, 'week' = สัปดาห์ → รายการ (รวมชื่อซ้ำ ไม่แยกวัน) */
export async function buildWordBlob({ who, job, workGroup, supervisor, supervisorTitle, range, rows, detail = 'day' }) {
  const D = await import('docx');
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, VerticalAlign, BorderStyle, TableLayoutType, VerticalMergeType, OnOffElement, BuilderElement } = D;

  /* ต้องบอก Word ว่าข้อความเป็นอักษรซับซ้อนภาษาไทย ไม่งั้นมันมองประโยคที่ไม่เว้นวรรคเป็นคำเดียว
     แล้วดันลงบรรทัดใหม่ทั้งก้อน (ขีดหน้ารายการค้างอยู่บรรทัดเดียว) ไลบรารีไม่มีตัวเลือก <w:cs/> จึงเติมเอง ต้องมาก่อน <w:lang> */
  const run = (text, o = {}) => {
    const r = new TextRun({ text, font: { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT }, size: o.size || SZ, sizeComplexScript: o.size || SZ, bold: !!o.bold, boldComplexScript: !!o.bold });
    r.properties.push(new OnOffElement('w:cs', true));
    r.properties.push(new BuilderElement({ name: 'w:lang', attributes: { bidi: { key: 'w:bidi', value: 'th-TH' } } }));
    return r;
  };
  const para = (text, o = {}) => new Paragraph({
    alignment: o.align || AlignmentType.LEFT,
    indent: o.dash ? { left: 700, hanging: 400 } : undefined,
    tabStops: o.dash ? [{ type: 'left', position: 700 }] : undefined,
    spacing: { after: 0, line: 240 },
    children: text === '' || text == null ? [] : [run((o.dash ? '-	' : '') + String(text), o)],
  });
  const hcell = (text, wi, o = {}) => new TableCell({
    borders: { top: solid, bottom: solid, left: solid, right: solid }, width: { size: W[wi], type: WidthType.DXA }, verticalAlign: VerticalAlign.CENTER,
    children: [para(text, { bold: o.bold, align: o.align })],
  });
  const wcell = (text, wi, o = {}) => new TableCell({
    width: { size: W[wi], type: WidthType.DXA },
    verticalAlign: VerticalAlign.CENTER,
    children: [para(text, { bold: o.bold, align: o.align })],
  });

  const center = AlignmentType.CENTER;
  const solid = { style: BorderStyle.SINGLE, size: 4, color: '000000' };
  const trs = [];
  // หัวตาราง 2 แถว (ผสานเซลล์เหมือนตัวอย่าง)
  trs.push(new TableRow({
    tableHeader: true, height: { value: 504, rule: 'atLeast' },
    children: [
      new TableCell({ borders: { top: solid, bottom: solid, left: solid, right: solid }, width: { size: W[0], type: WidthType.DXA }, verticalMerge: VerticalMergeType.RESTART, verticalAlign: VerticalAlign.CENTER, children: [para('งานที่รับผิดชอบ', { bold: true, align: center })] }),
      new TableCell({ borders: { top: solid, bottom: solid, left: solid, right: solid }, width: { size: W[1] + W[2], type: WidthType.DXA }, columnSpan: 2, verticalAlign: VerticalAlign.CENTER, children: [para('ปริมาณงาน', { bold: true, align: center })] }),
      new TableCell({ borders: { top: solid, bottom: solid, left: solid, right: solid }, width: { size: W[3], type: WidthType.DXA }, verticalMerge: VerticalMergeType.RESTART, verticalAlign: VerticalAlign.CENTER, children: [para('หมายเหตุ', { bold: true, align: center })] }),
    ],
  }));
  trs.push(new TableRow({
    tableHeader: true,
    children: [
      new TableCell({ borders: { top: solid, bottom: solid, left: solid, right: solid }, width: { size: W[0], type: WidthType.DXA }, verticalMerge: VerticalMergeType.CONTINUE, children: [para('')] }),
      hcell('จำนวน', 1, { bold: true, align: center }),
      hcell('หน่วย', 2, { bold: true, align: center }),
      new TableCell({ borders: { top: solid, bottom: solid, left: solid, right: solid }, width: { size: W[3], type: WidthType.DXA }, verticalMerge: VerticalMergeType.CONTINUE, children: [para('')] }),
    ],
  }));

  const labelRow = (text, bold, first) => new TableRow({
    cantSplit: true,
    children: [
      new TableCell({ width: { size: W[0], type: WidthType.DXA }, borders: first ? { top: solid } : undefined, children: [para(text, { bold })] }),
      ...[1, 2, 3].map((k) => new TableCell({ width: { size: W[k], type: WidthType.DXA }, borders: first ? { top: solid } : undefined, children: [para('')] })),
    ],
  });

  const itemRow = (title, hours) => {
    const q = qty(hours);
    return new TableRow({
      cantSplit: true,
      children: [
        new TableCell({ width: { size: W[0], type: WidthType.DXA }, children: [para(title, { dash: true })] }),
        wcell(q.n, 1, { align: center }),
        wcell(q.unit, 2, { align: center }),
        new TableCell({ width: { size: W[3], type: WidthType.DXA }, children: [para('')] }),
      ],
    });
  };
  groupWeeks(rows).forEach((w, i) => {
    if (detail === 'week') {
      trs.push(labelRow('สัปดาห์ที่ ' + (i + 1), true, i === 0));
      trs.push(labelRow('วันที่ ' + weekSpan(w), true));
      for (const it of mergeByTitle(w.days.flatMap((d) => d.items))) trs.push(itemRow(it.title, it.hours));
      return;
    }
    trs.push(labelRow('สัปดาห์ที่ ' + (i + 1), true, i === 0));
    for (const d of w.days) {
      trs.push(labelRow('วันที่ ' + thLong(d.date), true));
      for (const e of d.items) trs.push(itemRow(e.title, evHours(e)));
    }
  });

  const none = { style: BorderStyle.NONE, size: 0, color: 'auto' };
  const noB = { top: none, bottom: none, left: none, right: none };
  const half = 5233;
  const sigCell = (lines) => new TableCell({
    width: { size: half, type: WidthType.DXA }, borders: noB,
    children: lines.map((t) => para(t, { align: center, size: 28 })),
  });
  const sig = new Table({
    width: { size: 10467, type: WidthType.DXA }, columnWidths: [half, half], layout: TableLayoutType.FIXED,
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
    rows: [new TableRow({
      cantSplit: true,
      children: [
        // ซ้าย = ผู้ส่งมอบ, ขวา = ผู้ตรวจสอบ (หัวหน้า) ตามแบบฟอร์ม
        sigCell(['ขอรับรองว่าได้ปฏิบัติงานตามบันทึกข้างต้นจริง', 'ผู้ส่งมอบ........................................................', '(' + (who || '.............................................................') + ')', '']),
        sigCell(['ตรวจสอบแล้ว ถูกต้องตามที่ได้ปฏิบัติจริง', 'ผู้ตรวจสอบ.............................................................', '(' + (supervisor || '.............................................................') + ')', supervisorTitle || '.............................................................']),
      ],
    })],
  });

  const head = (t) => new Paragraph({ alignment: center, spacing: { after: 0 }, children: [run(t, { bold: true })] });
  const doc = new Document({
    creator: 'สมุดงาน', title: titleFor(range),
    styles: { default: { document: { run: { font: { ascii: FONT, hAnsi: FONT, cs: FONT, eastAsia: FONT }, size: SZ, sizeComplexScript: SZ } } } },
    sections: [{
      properties: { page: { size: { width: 11907, height: 16839 }, margin: { top: 851, bottom: 851, left: 720, right: 720 } } },
      children: [
        head(titleFor(range)),
        // บรรทัดเดียวตามแบบฟอร์ม: ชื่อ-สกุล งาน กลุ่มงาน ค่าที่กรอกมีคำว่า "งาน"/"กลุ่มงาน" อยู่แล้ว จึงไม่เติมป้ายซ้ำ (ที่ว่างเป็นป้ายกับเส้นประให้เขียนมือ)
        head('ชื่อ-สกุล ' + (who || '.............................................') + ' ' + (job || 'งาน.........................') + ' ' + (workGroup || 'กลุ่มงาน..................................')),
        new Table({
          width: { size: 10467, type: WidthType.DXA }, columnWidths: W, layout: TableLayoutType.FIXED, rows: trs,
          borders: { top: solid, bottom: solid, left: solid, right: solid, insideVertical: solid, insideHorizontal: { style: BorderStyle.DASHED, size: 4, color: '000000' } },
        }),
        para(''),
        sig,
      ],
    }],
  });
  return Packer.toBlob(doc);
}
