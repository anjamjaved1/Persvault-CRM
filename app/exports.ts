import type { Entry, Category } from './model';
export function rows(entries: Entry[], categories: Category[]) {
  return entries.flatMap((e) => {
    const current = categories.find((c) => c.id === e.category);
    const parent = categories.find(c => c.id === current?.parentId);
    const category = [parent?.name, current?.name].filter(Boolean).join(' / ');
    const fields = e.fields.length
      ? e.fields.map((f) => [
          category,
          e.title,
          f.group ? f.group + ' / ' + f.name : f.name,
          f.value,
          e.updated,
        ])
      : [[category, e.title, '', '', e.updated]];
    return [...fields,...(e.documents||[]).map(d=>[category,e.title,'Document image (download separately)',`${d.name} (${d.type}, ${d.size} bytes)`,e.updated])];
  });
}
function file(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export function csvCell(s: string) {
  return '"' + (/^[\s]*[=+@-]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"';
}
export async function download(
  entries: Entry[],
  categories: Category[],
  name: string,
  format: string,
) {
  const filename =
    name.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 80) || 'Persvault';
  const data = [
    ['Category', 'Title', 'Field', 'Value', 'Updated'],
    ...rows(entries, categories),
  ];
  if (format === 'CSV') {
    file(
      new Blob(
        ['\uFEFF' + data.map((row) => row.map(csvCell).join(',')).join('\r\n')],
        { type: 'text/csv;charset=utf-8' },
      ),
      filename + '.csv',
    );
    return;
  }
  if (format === 'Excel') {
    const ExcelJS = (await import('exceljs')).default;
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Records');
    sheet.addRows(data);
    sheet.columns = [
      { width: 25 },
      { width: 32 },
      { width: 30 },
      { width: 65 },
      { width: 26 },
    ];
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF176B53' },
    };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.eachRow((row) => {
      row.alignment = { vertical: 'top', wrapText: true };
    });
    const buffer = await workbook.xlsx.writeBuffer();
    file(
      new Blob([new Uint8Array(buffer)], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
      filename + '.xlsx',
    );
    return;
  }
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF();
  let y = 20;
  doc.setFontSize(18);
  const heading = doc.splitTextToSize(name, 175);
  doc.text(heading, 15, y);
  y += heading.length * 8 + 6;
  for (const e of entries) {
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    const title = doc.splitTextToSize(
      (categories.find((c) => c.id === e.category)?.name || '') +
        ' / ' +
        e.title,
      175,
    );
    for (const line of title) {
      if (y > 275) {
        doc.addPage();
        y = 20;
      }
      doc.text(line, 15, y);
      y += 6;
    }
    y += 3;
    doc.setFontSize(10);
    for (const f of e.fields) {
      doc.setFont('helvetica', 'normal');
      const lines = doc.splitTextToSize(
        (f.group ? f.group + ' / ' : '') +
          f.name +
          ': ' +
          (f.value || '(not set)'),
        175,
      );
      for (const line of lines) {
        if (y > 275) {
          doc.addPage();
          y = 20;
        }
        doc.text(line, 15, y);
        y += 5;
      }
      y += 3;
    }
    y += 8;
  }
  doc.save(filename + '.pdf');
}
