import { dollars, type EstimateReport } from '@/libraries/services/threed/design/material-estimate';

export type Options = {
  brand: string;
  photos: Array<{
    file: File;
    caption: string;
  }>;
  materials: boolean;
  totals: boolean;
};

export async function encodeReviewImage({ file, caption }: Options['photos'][number]) {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image unavailable');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return {
      caption,
      src: canvas.toDataURL('image/jpeg', 0.84),
    };
  } finally {
    bitmap.close();
  }
}

function option(report: EstimateReport, settings: Options) {
  return {
    materials: settings.materials ? Array.from(new Set(report.lines.map(line => line.rule.material))) : [],
    total: settings.totals && report.valid ? dollars(report.totals.Total) : null,
  };
}

// Build a separate document from approved display fields. Never copy editor markup.
export async function previewProposal(report: EstimateReport, before: EstimateReport | undefined, settings: Options) {
  const proposal = option(report, settings);
  const baseline = before && option(before, settings);
  const tab = window.open('about:blank', '_blank');
  if (!tab) throw new Error('Preview unavailable');
  tab.opener = null;
  try {
    const doc = tab.document;
    doc.title = 'Design proposal';
    function add<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, text = '') {
      const node = doc.createElement(tag);
      node.textContent = text;
      parent.append(node);
      return node;
    }
    const viewport = add(doc.head, 'meta');
    viewport.name = 'viewport';
    viewport.content = 'width=device-width, initial-scale=1';
    add(doc.head, 'style', `
      * { box-sizing: border-box }
      body { margin: 0; background: #f3f6f1; color: #163932; font: 1.1rem/1.55 system-ui; overflow-wrap: anywhere }
      main { max-width: 70rem; margin: auto; padding: clamp(1rem,5vw,4rem) }
      h1 { font: 500 clamp(2rem,6vw,4rem)/1.1 Georgia,serif; margin: .3em 0 }
      h2 { margin-top: 0 }
      section { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,20rem),1fr)); gap: 1rem }
      article, figure { margin: 1rem 0; background: white; border-radius: 1rem; padding: 1.5rem; break-inside: avoid }
      strong { font-size: 1.5rem }
      img { display: block; width: 100%; max-height: 70vh; object-fit: contain }
      nav { display: flex; gap: 1rem; flex-wrap: wrap }
      button { color: inherit; padding: .5rem; background: none; border: 1px solid; border-radius: .5rem; font: inherit; cursor: pointer }
      @media print { nav { display: none } }
    `);
    const main = add(doc.body, 'main');
    main.id = 'overview';
    if (settings.brand.trim()) add(main, 'b', settings.brand);
    add(main, 'h1', 'Design proposal');
    const nav = add(main, 'nav');
    if (settings.materials || settings.totals) {
      const cards = add(main, 'section');
      function card(label: string, data: typeof proposal) {
        const panel = add(cards, 'article');
        add(panel, 'h2', label);
        if (data.total) add(panel, 'strong', 'Estimate ' + data.total);
        if (data.materials.length) {
          const list = add(panel, 'ul');
          for (const material of data.materials) add(list, 'li', material);
        }
      }
      if (baseline) card('Before', baseline);
      card(baseline ? 'After' : 'Proposed materials and scope', proposal);
      if (baseline?.total && proposal.total && before) {
        add(main, 'p', 'Estimated change ' + dollars(report.totals.Total - before.totals.Total));
      }
    }
    for (const [index, { file, caption }] of settings.photos.entries()) {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      try {
        const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
        canvas.width = Math.max(1, Math.round(bitmap.width * scale));
        canvas.height = Math.max(1, Math.round(bitmap.height * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Image unavailable');
        context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      } finally {
        bitmap.close();
      }
      const label = 'View ' + (index + 1);
      const figure = add(main, 'figure');
      figure.id = 'view-' + index;
      add(nav, 'button', label).onclick = () => figure.scrollIntoView();
      add(figure, 'figcaption', caption ? label + ' · ' + caption : label);
      const image = add(figure, 'img');
      image.alt = caption || 'Design view ' + (index + 1);
      image.src = canvas.toDataURL('image/png');
      add(figure, 'button', 'Back to overview').onclick = () => main.scrollIntoView();
    }
  } catch (error) {
    tab.close();
    throw error;
  }
}
