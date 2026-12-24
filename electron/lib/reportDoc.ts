import { Document, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, AlignmentType } from 'docx';

function fmtDate(iso?: string | null) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return String(iso);
  return d.toLocaleString();
}

function fmtDuration(ms?: number | null) {
  if (!ms || ms < 0) return '-';
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

export function buildAssessmentDoc(data: any): Document {
  const { assessment, student, questions, observations } = data;

  const total = questions.length;
  const completed = questions.filter((q: any) => q.status === 'completed' || (q.attempts && q.attempts.length > 0)).length;
  const unfinished = total - completed;
  const totalMs = questions.reduce((sum: number, q: any) => sum + (q.total_active_ms || 0), 0);

  const children: any[] = [];

  children.push(new Paragraph({
    heading: HeadingLevel.TITLE,
    alignment: AlignmentType.CENTER,
    children: [new TextRun({ text: 'Manovikas – Individual Assessment Report', bold: true, size: 56, color: '2F6F6A' })],
    spacing: { after: 200 },
  }));
  children.push(new Paragraph({ children: [new TextRun({ text: 'Child-friendly learning and individual assessment record', italics: true, color: '555555', size: 24 })], alignment: AlignmentType.CENTER, spacing: { after: 400 } }));

  children.push(sectionTitle('Student Details'));
  children.push(infoTable([
    ['Student name', student?.name || '-'],
    ['Student ID', student?.id || '-'],
    ['Section', student?.section || '-'],
    ['Grade / Class', student?.grade || '-'],
    ['Assessment ID', assessment?.id || '-'],
    ['Assessment date', fmtDate(assessment?.started_at || assessment?.created_at)],
    ['Status', assessment?.status || '-'],
  ]));

  children.push(sectionTitle('Question-wise Information'));
  for (const q of questions) {
    children.push(new Paragraph({
      spacing: { before: 200, after: 80 },
      children: [new TextRun({ text: `Q${q.question_number}. ${q.activity_title}`, bold: true, size: 28, color: '2E5E7A' })],
    }));
    children.push(new Paragraph({ children: [new TextRun({ text: `Category: ${q.activity_category || '-'}`, size: 22 })] }));
    children.push(new Paragraph({ children: [new TextRun({ text: `Activity description: ${q.activity_instructions || '-'}`, size: 22 })] }));
    children.push(new Paragraph({ children: [new TextRun({ text: `Number of attempts: ${(q.attempts || []).length}`, size: 22 })] }));
    children.push(new Paragraph({ children: [new TextRun({ text: `Total active time: ${fmtDuration(q.total_active_ms)}`, size: 22 })] }));
    children.push(new Paragraph({ children: [new TextRun({ text: `Completion status: ${q.status || '-'}`, size: 22 })], spacing: { after: 80 } }));

    const attempts = q.attempts || [];
    if (attempts.length > 0) {
      const rows: TableRow[] = [
        new TableRow({ children: ['Attempt', 'Started', 'Completed', 'Duration', 'Response / Note'].map(h => headerCell(h)) }),
      ];
      for (const at of attempts) {
        let response = at.response_text || '';
        if (!response && at.response_json) {
          try {
            const obj = JSON.parse(at.response_json);
            response = summarizeResponse(obj);
          } catch { response = '[response recorded]'; }
        }
        if (!response && at.drawing_path) response = '[Drawing saved]';
        rows.push(new TableRow({
          children: [
            cell(String(at.attempt_number ?? '-')),
            cell(fmtDate(at.started_at)),
            cell(fmtDate(at.completed_at)),
            cell(fmtDuration(at.duration_ms)),
            cell(response || '-'),
          ],
        }));
      }
      children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
    } else {
      children.push(new Paragraph({ children: [new TextRun({ text: 'No attempts recorded.', italics: true, color: '777777' })] }));
    }
  }

  children.push(sectionTitle('Teacher Observations'));
  if (observations && observations.length > 0) {
    const rows: TableRow[] = [
      new TableRow({ children: ['Time', 'Type', 'Assistance', 'Notes'].map(h => headerCell(h)) }),
    ];
    for (const o of observations) {
      rows.push(new TableRow({ children: [cell(fmtDate(o.created_at)), cell(o.observation_type || '-'), cell(o.assistance_level || '-'), cell(o.notes || '-')] }));
    }
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }));
  } else {
    children.push(new Paragraph({ children: [new TextRun({ text: 'No teacher observations recorded.', italics: true })] }));
  }

  children.push(sectionTitle('Overall Summary'));
  children.push(infoTable([
    ['Total activities', String(total)],
    ['Completed activities (with response/attempt)', String(completed)],
    ['Unfinished activities', String(unfinished)],
    ['Total assessment duration (active)', fmtDuration(totalMs)],
    ['General teacher observations', (observations || []).filter((o: any) => !o.assessment_question_id).map((o: any) => o.notes).filter(Boolean).join(' | ') || '-'],
  ]));

  children.push(new Paragraph({ spacing: { before: 500 }, children: [new TextRun({ text: 'This report records observed interactions and responses. It is not an automated diagnosis or judgement of ability.', italics: true, size: 20, color: '666666' })] }));

  const doc = new Document({
    sections: [{ properties: { page: { margin: { top: 720, bottom: 720, left: 720, right: 720 } } }, children }],
  });

  return doc;
}

function sectionTitle(text: string) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 350, after: 120 },
    children: [new TextRun({ text, bold: true, color: '3A7D6B', size: 32 })],
  });
}

function infoTable(rows: [string, string][]) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: rows.map(([k, v]) => new TableRow({
      children: [
        new TableCell({ width: { size: 35, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: k, bold: true })] })] }),
        new TableCell({ width: { size: 65, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [new TextRun({ text: v })] })] }),
      ],
    })),
  });
}

function headerCell(text: string) {
  return new TableCell({ shading: { fill: 'EAF4F2' }, children: [new Paragraph({ children: [new TextRun({ text, bold: true, size: 20 })] })] });
}
function cell(text: string) {
  return new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: text || '-', size: 20 })] })] });
}

function summarizeResponse(obj: any): string {
  if (!obj) return '-';
  if (typeof obj === 'string') return obj;
  if (obj.selected) return `Selected: ${obj.selected}`;
  if (obj.matched) return `Matched: ${Array.isArray(obj.matched) ? obj.matched.length : ''} pairs`;
  if (obj.ordered) return `Order: ${Array.isArray(obj.ordered) ? obj.ordered.join(', ') : obj.ordered}`;
  if (obj.clicks !== undefined) return `Clicks: ${obj.clicks}`;
  if (obj.text !== undefined) return `Text: ${obj.text}`;
  return JSON.stringify(obj).slice(0, 200);
}
