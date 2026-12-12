import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { CONSEQUENCE_LEVELS, IncidentAssessment, LIKELIHOOD_LEVELS, RISK_DEGREES, RiskDegree, riskDegree } from './riskMatrix';

const argb = (hex: string) => `FF${hex.replace('#', '').toUpperCase()}`;
const thin = { style: 'thin' as const, color: { argb: 'FFCBD5E1' } };
const border = { top: thin, left: thin, bottom: thin, right: thin };

function fillDegree(cell: ExcelJS.Cell, degree: RiskDegree) {
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(RISK_DEGREES[degree].bg) } };
  cell.font = { ...(cell.font || {}), bold: true, color: { argb: argb(RISK_DEGREES[degree].text) } };
}

function eventRow(a: IncidentAssessment) {
  return [
    String(a.incident.incident_date).slice(0, 10),
    a.item,
    a.incident.risk_type || '',
    a.incident.process_type || '',
    a.incident.group_type || '',
    a.incident.impact_level || '',
    a.likelihood ?? '',
    a.consequence ?? '',
    a.score ?? '',
    a.degree ? `${RISK_DEGREES[a.degree].th} (${a.degree})` : 'ยังไม่ประเมิน',
    a.incident.causing_department || '',
  ];
}

const EVENT_HEADERS = ['วันที่', 'รายการความเสี่ยง', 'ประเภท', 'ขั้นตอน', 'กลุ่ม', 'ระดับผลกระทบ', 'Likelihood (L)', 'Consequence (C)', 'คะแนนสุทธิ (L×C)', 'ระดับความเสี่ยง', 'หน่วยงานที่เกิดเหตุ'];
const EVENT_WIDTHS = [12, 48, 12, 16, 12, 14, 14, 16, 16, 20, 20];

function addEventSheet(workbook: ExcelJS.Workbook, name: string, rows: IncidentAssessment[]) {
  const sheet = workbook.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.addRow(EVENT_HEADERS);
  sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
  sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7F1D1D' } };
  EVENT_WIDTHS.forEach((width, i) => { sheet.getColumn(i + 1).width = width; });
  for (const a of rows) {
    const row = sheet.addRow(eventRow(a));
    row.alignment = { vertical: 'top', wrapText: true };
    [7, 8, 9].forEach(col => { row.getCell(col).alignment = { horizontal: 'center', vertical: 'top' }; });
    if (a.degree) fillDegree(row.getCell(10), a.degree);
  }
  sheet.eachRow(row => row.eachCell(cell => { cell.border = border; }));
}

export async function exportRiskMatrixExcel({ assessments, unassessed, filterLabel, fileName }: {
  assessments: IncidentAssessment[];
  unassessed: IncidentAssessment[];
  filterLabel: string;
  fileName: string;
}) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Risk Matrix');
  sheet.getColumn(1).width = 34;
  for (let col = 2; col <= 6; col++) sheet.getColumn(col).width = 20;

  sheet.mergeCells('A1:F1');
  sheet.getCell('A1').value = 'แผนผังประเมินความเสี่ยง (Risk Assessment Matrix)';
  sheet.getCell('A1').font = { bold: true, size: 16 };
  sheet.mergeCells('A2:F2');
  sheet.getCell('A2').value = `${filterLabel} · พล็อต ${assessments.length} เหตุการณ์${unassessed.length ? ` · ยังไม่ประเมินโอกาสเกิดซ้ำ ${unassessed.length} เหตุการณ์` : ''}`;
  sheet.getCell('A2').font = { color: { argb: 'FF475569' } };

  // 5x5 matrix: rows Consequence 5 -> 1, columns Likelihood 1 -> 5
  const top = 4;
  sheet.getCell(top, 1).value = 'Consequence \\ Likelihood';
  sheet.getCell(top, 1).font = { bold: true };
  [5, 4, 3, 2, 1].forEach((c, r) => {
    const level = CONSEQUENCE_LEVELS[c - 1];
    const label = sheet.getCell(top + 1 + r, 1);
    label.value = `${c} = ${level.label}\n(Clinic ${level.clinic} / Non-clinic ${level.nonClinic})`;
    label.font = { bold: true };
    label.alignment = { vertical: 'middle', wrapText: true };
    sheet.getRow(top + 1 + r).height = 48;
    for (let l = 1; l <= 5; l++) {
      const count = assessments.filter(a => a.likelihood === l && a.consequence === c).length;
      const cell = sheet.getCell(top + 1 + r, 1 + l);
      cell.value = `คะแนน ${l * c}\n${count ? `${count} เหตุการณ์` : '-'}`;
      cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
      fillDegree(cell, riskDegree(l * c));
    }
  });
  const axisRow = top + 6;
  sheet.getCell(axisRow, 1).value = 'Likelihood (โอกาสเกิด/ความถี่)';
  sheet.getCell(axisRow, 1).font = { bold: true };
  LIKELIHOOD_LEVELS.forEach(l => {
    const cell = sheet.getCell(axisRow, 1 + l.value);
    cell.value = `${l.value} = ${l.label}\n${l.rule}`;
    cell.font = { bold: true };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  });
  sheet.getRow(axisRow).height = 36;
  for (let r = top; r <= axisRow; r++) for (let c = 1; c <= 6; c++) sheet.getCell(r, c).border = border;

  // Summary by degree
  const summaryTop = axisRow + 2;
  sheet.getCell(summaryTop, 1).value = 'สรุปตามระดับความเสี่ยง';
  sheet.getCell(summaryTop, 1).font = { bold: true, size: 13 };
  ['ระดับความเสี่ยง', 'ช่วงคะแนน', 'จำนวนเหตุการณ์', 'ความหมาย'].forEach((h, i) => {
    const cell = sheet.getCell(summaryTop + 1, 1 + i);
    cell.value = h;
    cell.font = { bold: true };
    cell.border = border;
  });
  sheet.mergeCells(summaryTop + 1, 4, summaryTop + 1, 6);
  (['Extreme', 'High', 'Medium', 'Low'] as RiskDegree[]).forEach((degree, i) => {
    const r = summaryTop + 2 + i;
    const d = RISK_DEGREES[degree];
    sheet.getCell(r, 1).value = `${d.th} (${degree})`;
    fillDegree(sheet.getCell(r, 1), degree);
    sheet.getCell(r, 2).value = d.range;
    sheet.getCell(r, 3).value = assessments.filter(a => a.degree === degree).length;
    sheet.mergeCells(r, 4, r, 6);
    sheet.getCell(r, 4).value = d.meaning;
    sheet.getCell(r, 4).alignment = { wrapText: true, vertical: 'middle' };
    sheet.getRow(r).height = 30;
    for (let c = 1; c <= 6; c++) sheet.getCell(r, c).border = border;
  });

  addEventSheet(workbook, 'เหตุการณ์', assessments);
  if (unassessed.length) addEventSheet(workbook, 'ยังไม่ประเมิน', unassessed);

  const buffer = await workbook.xlsx.writeBuffer();
  saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), fileName);
}

/** Renders the report element to an image and splits it over A4 landscape pages. */
export async function exportRiskMatrixPdf(element: HTMLElement, fileName: string) {
  // Bottom edges (CSS px) of blocks and table rows marked data-pdf-break: pages end only there.
  const origin = element.getBoundingClientRect().top;
  const breaks = Array.from(element.querySelectorAll<HTMLElement>('[data-pdf-break]'))
    .map(el => el.getBoundingClientRect().bottom - origin)
    .sort((a, b) => a - b);
  const cssHeight = element.getBoundingClientRect().height;
  const dataUrl = await toPng(element, { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: true });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = dataUrl;
  });

  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const margin = 8;
  const pageWidth = pdf.internal.pageSize.getWidth() - margin * 2;
  const pageHeight = pdf.internal.pageSize.getHeight() - margin * 2;
  const pxPerMm = image.width / pageWidth;
  const slicePx = Math.floor(pageHeight * pxPerMm);

  const scale = image.height / cssHeight;
  const breakPx = breaks.map(b => Math.round(b * scale));

  for (let y = 0, page = 0; y < image.height; page++) {
    let end = Math.min(y + slicePx, image.height);
    if (end < image.height) {
      const fit = breakPx.filter(b => b > y + slicePx * 0.3 && b <= end).pop();
      if (fit) end = fit;
    }
    const height = end - y;
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, y, image.width, height, 0, 0, image.width, height);
    if (page > 0) pdf.addPage();
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, pageWidth, height / pxPerMm);
    y = end;
  }
  pdf.save(fileName);
}
