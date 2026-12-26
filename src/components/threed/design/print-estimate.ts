import { dollars, unit, type EstimateReport } from '@/libraries/services/threed/design/material-estimate';

/** Use an isolated print document. Project and supplier text never becomes markup. */
export async function printEstimate(title: string, report: EstimateReport, options?: {
  brand: string;
  notes: string;
  photos: File[];
  comparison: string[];
}) {
  const images = await Promise.all((options?.photos ?? []).map(async file => {
    const image = new Image();
    image.alt = file.name;
    image.src = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    await image.decode();
    return image;
  }));
  const frame = document.createElement('iframe');
  frame.title = 'Printable materials estimate';
  frame.style.cssText = 'position:fixed;left:-10000px;width:800px;height:1000px;border:0';
  document.body.appendChild(frame);
  const view = frame.contentWindow!;
  const page = view.document;
  page.title = title;
  const style = page.createElement('style');
  style.textContent = 'body{font:11pt system-ui;color:#111}table{width:100%;border-collapse:collapse}th,td{padding:6px;text-align:left;vertical-align:top;border-bottom:1px solid #ccc;overflow-wrap:anywhere}tr{break-inside:avoid}th:last-child,td:last-child{text-align:right}';
  style.textContent += '@page{margin:16mm}body{overflow-wrap:anywhere;font-size:10pt}h1,h2{break-after:avoid;color:#164f42}h1{border-bottom:3px solid;padding-bottom:10px}h2{font-size:14pt}p{white-space:pre-wrap;break-inside:avoid}table{width:100%;table-layout:fixed;font-size:9pt}th:first-child{width:27%}img{max-width:47%;max-height:200px;margin:1%;object-fit:contain}thead{display:table-header-group}';
  page.head.appendChild(style);
  function heading(tag: 'h1' | 'h2' | 'p', text: string) {
    const element = page.createElement(tag);
    element.textContent = text;
    page.body.appendChild(element);
  }
  heading('h1', (options?.brand.trim() || 'ThreeD Garden') + ' · Materials & Estimates');
  heading('h2', title);
  heading('p', (report.valid ? 'Assigned items only' : 'Incomplete estimate · priced items only') + ' · USD');
  for (const image of images) page.body.appendChild(image);
  if (options?.notes.trim()) {
    heading('h2', 'Assumptions and exclusions');
    heading('p', options.notes);
  }
  heading('p', 'Quantities include specified layers and waste. Whole purchase units are rounded up. Tax applies to materials, overhead to direct costs, then contingency.');
  const table = page.createElement('table');
  page.body.appendChild(table);
  const header = table.createTHead().insertRow();
  for (const text of ['Material / source', 'Measurement', 'Purchase', 'Unit price', 'Cost']) {
    const cell = page.createElement('th');
    cell.textContent = text;
    header.appendChild(cell);
  }
  const body = table.createTBody();
  for (const line of report.lines) {
    const { rule, problems, measured, order, amount } = line;
    const row = body.insertRow();
    row.insertCell().textContent = [rule.assembly, rule.material, rule.supplier, rule.region, rule.sku, ...problems].filter(Boolean).join(' · ');
    const measureUnit = unit(rule.basis, rule.units);
    row.insertCell().textContent = rule.basis + ' · ' + Number(measured.toFixed(6)) + ' ' + measureUnit
      + ' · ' + rule.layers + ' layers · ' + rule.coverage + ' ' + measureUnit + '/' + rule.purchaseUnit;
    row.insertCell().textContent = order === null ? 'Review' : Number(order.toFixed(6)) + ' ' + rule.purchaseUnit + ' · ' + rule.waste + '% waste';
    row.insertCell().textContent = rule.price ? '$' + rule.price : 'Missing';
    row.insertCell().textContent = amount === null ? '—' : dollars(amount);
  }
  for (const [label, value] of Object.entries(report.totals)) {
    const row = body.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 4;
    cell.textContent = label === 'Total' && !report.valid ? 'Priced subtotal' : label;
    row.insertCell().textContent = dollars(value);
  }
  if (report.unassigned.size) heading('p', report.unassigned.size + ' objects without assignments.');
  if (options?.comparison.length) {
    heading('h2', 'Revision comparison');
    for (const text of options.comparison) heading('p', text);
  }
  view.addEventListener('afterprint', () => frame.remove(), { once: true });
  view.print();
}
