// Actual Markdown renderer and public hooks/components with deferred offline HTTP boundaries.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load(file, modules, globals = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  vm.runInNewContext(source, { exports, URLSearchParams, AbortController, ...globals, require(name) {
    assert(Object.hasOwn(modules, name), `Unexpected dependency ${name} in ${file}`);
    return modules[name];
  } });
  return exports;
}
const jsx = (type, props) => ({ type, props: props ?? {} });
const runtime = { jsx, jsxs: jsx };
const icons = new Proxy({}, { get: (_, key) => key });
const text = node => Array.isArray(node) ? node.map(text).join(' ') : node && typeof node === 'object' ? text(node.props?.children) : typeof node === 'string' || typeof node === 'number' ? String(node) : '';
function all(node, predicate) {
  if (Array.isArray(node)) return node.flatMap(child => all(child, predicate));
  if (!node || typeof node !== 'object') return [];
  return [...(predicate(node) ? [node] : []), ...all(node.props?.children, predicate)];
}
const one = (node, predicate) => { const matches = all(node, predicate); assert.equal(matches.length, 1); return matches[0]; };
const button = (node, label) => one(node, item => item.type === 'button' && text(item).trim() === label);
const flush = () => new Promise(resolve => setImmediate(resolve));

function harness() {
  const slots = []; let cursor = 0, dirty = false, component, tree;
  const jobs = [];
  const changed = (a, b) => !a || a.length !== b.length || a.some((value, index) => !Object.is(value, b[index]));
  const react = {
    useState(initial) { const index = cursor++; slots[index] ??= { value: typeof initial === 'function' ? initial() : initial }; return [slots[index].value, value => {
      const next = typeof value === 'function' ? value(slots[index].value) : value;
      if (!Object.is(next, slots[index].value)) { slots[index].value = next; dirty = true; }
    }]; },
    useRef(initial) { const index = cursor++; slots[index] ??= { current: initial }; return slots[index]; },
    useEffect(effect, deps) { const index = cursor++; if (!slots[index] || changed(slots[index].deps, deps)) jobs.push(() => {
      slots[index]?.cleanup?.(); slots[index] = { deps, cleanup: effect() };
    }); },
  };
  const requests = [];
  let session = { status: 'unauthenticated', data: null };
  const fetch = (url, options) => new Promise((resolve, reject) => requests.push({ url, options, resolve, reject }));
  const hook = load('src/components/learn/use-public-learn.ts', { react, 'next-auth/react': { useSession: () => session } }, { fetch });
  return { react, hook, requests,
    setSession(status, userId) { session = { status, data: userId ? { user: { id: userId } } : null }; },
    render(fn = component) { component = fn; for (let pass = 0; pass < 30; pass++) {
      dirty = false; cursor = 0; tree = component(); jobs.splice(0).forEach(job => job()); if (!dirty) return tree;
    } throw Error('Render loop'); },
    unmount() { slots.forEach(slot => slot?.cleanup?.()); },
  };
}

const contracts = load('src/components/learn/learn-public-data.ts', {});
const navigation = load('src/components/learn/learn-guide-navigation.ts', {
  '@/libraries/services/learn/contracts': load('src/libraries/services/learn/contracts.ts', {}),
});
const row = slug => ({ slug, title: `Guide ${slug}`, summary: `Summary ${slug}`, updatedAt: '2026-10-27T00:00:00.000Z' });
const page = (slugs, total = slugs.length, offset = 0, limit = 20) => ({
  success: true,
  data: slugs.map(row),
  pagination: {
    total,
    limit,
    offset,
  },
});
const detail = slug => ({ success: true, data: { ...row(slug), content: `Private-to-response body ${slug}` } });
const respond = (request, body, status = 200) => request.resolve({ ok: status >= 200 && status < 300, status, json: async () => body });

(async () => {
  const markdownLibrary = await import('react-markdown');
  const gfm = await import('remark-gfm');
  const markdown = load('src/components/learn/LearnMarkdown.tsx', {
    'react-markdown': { default: markdownLibrary.default }, 'remark-gfm': { default: gfm.default }, 'react/jsx-runtime': require('react/jsx-runtime'),
    './LearnMultimediaVideo': { LearnMultimediaVideo: ({ mediaId, poster, label }) => React.createElement('span', { 'data-media-id': mediaId, 'data-poster': poster }, label) },
  });
  const content = '# Heading\n\nOrdinary **strong** text.\n\n1. First\n2. Second\n\n- [x] Done\n\n| Name | Value |\n| --- | --- |\n| Safe | Yes |\n\n```html\n<script>literal code</script>\n```\n\n'
    + '<script>alert("executed")</script>\n\n<img src="x" onerror="alert(1)">\n\n'
    + '[Script](javascript:alert%281%29) [Encoded](jav&#x61;script:alert%281%29) [Data](data:text/html,evil) [File](file:///private) [Network](//evil.example/path)\n\n'
    + '[Guide](/learn/guides/draw-room) [Web](https://example.test/guide) [Mail](mailto:reader@example.test)\n\n'
    + '![Unsafe image](data:image/svg+xml;base64,PHN2Zz4=) ![Preview](/images/preview.png)';
  const html = renderToStaticMarkup(React.createElement(markdown.LearnMarkdown, { content }));
  const directory = 'docs/users/materials-estimates/';
  const estimates = JSON.parse(fs.readFileSync(directory + 'guides.json', 'utf8'));
  assert.equal(new Set(estimates.map(guide => guide.slug)).size, 5);
  for (const guide of estimates) {
    const source = fs.readFileSync(directory + guide.slug + '.md', 'utf8');
    const appContent = source.replaceAll('../../../public/learn/', '/learn/');
    const imagePath = '/learn/screenshots/' + guide.slug + '.png';
    const png = fs.readFileSync('public' + imagePath);
    const rendered = renderToStaticMarkup(React.createElement(markdown.LearnMarkdown, { content: appContent }));
    assert(rendered.includes('<a href="' + imagePath + '"'));
    assert(rendered.includes('src="' + imagePath + '"'));
    assert(rendered.includes('width="' + png.readUInt32BE(16) + '"'));
    assert(rendered.includes('height="' + png.readUInt32BE(20) + '"'));
    assert.match(rendered, /<img [^>]*alt="[^"]+"/);
    assert(rendered.includes('<ol>') && !rendered.includes('<h1>'));
  }
  assert.match(html, /<strong>strong<\/strong>/); assert.match(html, /<ol>/); assert.match(html, /<table/); assert.match(html, /<input[^>]*type="checkbox"/);
  assert.match(html, /&lt;script&gt;literal code&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script|onerror=|href="(?:javascript|data|file|\/\/)|src="data:|alert\(&quot;executed/);
  for (const href of ['/learn/guides/draw-room', 'https://example.test/guide', 'mailto:reader@example.test']) assert(html.includes(`href="${href}"`));
  assert.match(html, /src="\/images\/preview\.png"/);
  for (const url of ['javascript:alert(1)', 'java\nscript:alert(1)', '\\evil.example', '//evil.example', 'data:text/html,evil', 'vbscript:evil']) assert.equal(markdown.safeLearnUrl(url), undefined);
  assert.equal(markdown.safeLearnUrl('mailto:reader@example.test', 'src'), undefined);

  const walkthrough = fs.readFileSync('docs/help/project-video-walkthroughs.md', 'utf8')
    .replaceAll('../../public/learn/videos/', '/learn/videos/');
  const walkthroughHtml = renderToStaticMarkup(React.createElement(markdown.LearnMarkdown, { content: walkthrough }));
  assert.equal((walkthroughHtml.match(/<video\b/g) ?? []).length, 3);
  for (const clip of [
    'inglenook-design-to-3d',
    'inglenook-exterior',
    'soccer-run-and-kick',
  ]) {
    assert(walkthroughHtml.includes(`src="/learn/videos/${clip}.mp4"`));
    assert(walkthroughHtml.includes(`poster="/learn/videos/${clip}.webp"`));
    assert(fs.readFileSync(`public/learn/videos/${clip}.mp4`).length > 0);
    assert(fs.readFileSync(`public/learn/videos/${clip}.webp`).length > 0);
  }
  assert.match(walkthroughHtml, /<video[^>]*aria-label="[^"]+"[^>]*controls=""[^>]*preload="none"/);
  const ordinaryLinks = [
    '[Download](/learn/videos/soccer-run-and-kick.mp4)',
    '[![Different poster](/learn/videos/inglenook-design-to-3d.webp)](/learn/videos/soccer-run-and-kick.mp4)',
    '[![Remote video](/learn/videos/inglenook-design-to-3d.webp)](https://example.test/learn/videos/inglenook-design-to-3d.mp4)',
    '<video src="/learn/videos/soccer-run-and-kick.mp4" autoplay></video>',
  ].join('\n\n');
  const ordinaryHtml = renderToStaticMarkup(React.createElement(markdown.LearnMarkdown, { content: ordinaryLinks }));
  assert.doesNotMatch(ordinaryHtml, /<video\b/);
  assert.match(ordinaryHtml, /<a href="\/learn\/videos\/soccer-run-and-kick\.mp4"/);
  const multimedia = '[![Soccer Run + Kick](/learn/videos/soccer-run-and-kick.webp)](/api/multimedia/playback/media?mediaId=23)';
  const multimediaHtml = renderToStaticMarkup(React.createElement(markdown.LearnMarkdown, { content: multimedia }));
  assert.match(multimediaHtml, /data-media-id="23" data-poster="\/learn\/videos\/soccer-run-and-kick.webp">Soccer Run \+ Kick/);
  for (const invalid of [
    multimedia.replace('mediaId=23', 'mediaId=2147483648'),
    multimedia.replace('mediaId=23', 'mediaId=23&mediaId=24'),
    multimedia.replace('/api/multimedia/playback', 'https://example.test/api/multimedia/playback'),
    multimedia.replace('/learn/videos/soccer-run-and-kick.webp', 'https://example.test/poster.webp'),
    multimedia.replace('Soccer Run + Kick', ''),
  ]) {
    const invalidHtml = renderToStaticMarkup(React.createElement(markdown.LearnMarkdown, { content: invalid }));
    assert.doesNotMatch(invalidHtml, /data-media-id=/);
  }

  const starters = load('src/libraries/data/learn/starter-guides.ts', {}).starterLearnGuides;
  const illustrations = load('src/components/learn/guide-illustrations.ts', {});
  const visual = load('src/components/learn/LearnGuideIllustration.tsx', {
    './guide-illustrations': illustrations,
    'react/jsx-runtime': require('react/jsx-runtime'),
  });
  for (const topic of Object.keys(illustrations.guideIllustrations)) {
    const illustration = illustrations.getGuideIllustration(topic);
    const svg = fs.readFileSync(`public/learn/illustrations/${topic}.svg`, 'utf8');
    assert.match(svg, /<title id="title">[^<]+<\/title>/);
    assert.match(svg, /<desc id="description">[^<]+<\/desc>/);
    assert.match(svg, /viewBox="0 0 1200 640"/);
    assert.doesNotMatch(svg, /<script|<foreignObject|\bon\w+=|(?:href|src)="(?:https?:|\/\/|data:)/i);
    const figure = renderToStaticMarkup(React.createElement(visual.LearnGuideIllustration, { topic }));
    assert(figure.includes(`src="${illustration.src}"`));
    if (topic === 'first-project') {
      assert(fs.existsSync(`public${illustration.src}`));
      assert(figure.includes('width="842" height="545"'));
      assert(figure.includes('Dashboard, captured'));
    } else if (['draw-room', 'view-modes', 'project-multimedia'].includes(topic)) {
      const capture = fs.readFileSync("public" + illustration.src);
      assert.equal(capture.toString('ascii', 8, 12), 'WEBP');
      assert(figure.includes('width="2152" height="1351"'));
      assert(figure.includes('Hero Project #20'));
    } else {
      assert(figure.includes('width="1200" height="640"'));
      assert.match(figure, /<figcaption[^>]*>.*Conceptual illustration/);
    }
    assert.equal(renderToStaticMarkup(React.createElement(visual.LearnGuideIllustration, {
      topic,
      content: `![Author-provided diagram](${illustration.src})`,
    })), '', 'An explicitly referenced built-in image is not added a second time');
  }
  for (const topic of ['custom-guide', '__proto__', 'constructor', '../private']) {
    assert.equal(illustrations.getGuideIllustration(topic), null);
    assert.equal(renderToStaticMarkup(React.createElement(visual.LearnGuideIllustration, { topic })), '');
  }
  assert.equal(starters.length, 14); assert.equal(new Set(starters.map(guide => guide.slug)).size, 14);
  for (const [index, guide] of starters.entries()) {
    assert(illustrations.getGuideIllustration(guide.slug), `Missing illustration for ${guide.slug}`);
    assert(contracts.isLearnGuideSlug(guide.slug)); assert(guide.summary.length <= 500); assert(guide.content.includes('## Expected result'));
    assert(guide.content.includes('https://github.com/marty-mcgee/threed-garden/blob/main/docs/')); assert.equal(guide.sortOrder, (index + 1) * 10);
    assert.equal(guide.isActive, true); assert.equal(guide.isPublished, true);
    assert(renderToStaticMarkup(React.createElement(markdown.LearnMarkdown, { content: guide.content })).includes('<ol>'));
  }
  assert(starters.find(guide => guide.slug === 'design-json').content.includes('Replacement replaces architectural content only'));
  const projected = contracts.readPublicLearnPage({ ...page(['public']), data: [{ ...row('public'), content: 'not a list field', createdBy: 'private attribution' }] });
  assert.deepEqual(Object.keys(projected.data[0]).sort(), ['slug', 'summary', 'title', 'updatedAt']);

  // Exercise the actual request hook, including old completions that ignore abort.
  const h = harness(); let url = '/api/learn/public/guides?search=old';
  const render = () => h.render(() => h.hook.usePublicLearn(url, contracts.readPublicLearnPage));
  assert.equal(render().status, 'loading'); const old = h.requests.shift(); assert.equal(old.options.cache, 'no-store');
  url = '/api/learn/public/guides?search=new'; render(); const latest = h.requests.shift(); assert(old.options.signal.aborted);
  respond(latest, page(['new'])); await flush(); assert.equal(render().data.data[0].slug, 'new');
  respond(old, page(['old'])); await flush(); assert.equal(render().data.data[0].slug, 'new');
  h.setSession('loading'); assert.equal(render().data, null); assert.equal(h.requests.length, 0);
  h.setSession('authenticated', 'owner'); assert.equal(render().data, null);
  respond(h.requests.shift(), page(['owner-only'])); await flush();
  assert.equal(render().data.data[0].slug, 'owner-only');
  render().retry(); render(); const oldOwner = h.requests.shift();
  h.setSession('authenticated', 'different-user'); assert.equal(render().data, null);
  assert(oldOwner.options.signal.aborted);
  respond(oldOwner, page(['owner-only'])); await flush(); assert.equal(render().data, null);
  respond(h.requests.shift(), page(['next-user'])); await flush(); assert.equal(render().data.data[0].slug, 'next-user');
  h.setSession('unauthenticated'); assert.equal(render().data, null);
  respond(h.requests.shift(), page(['public'])); await flush(); assert.equal(render().data.data[0].slug, 'public');
  render().retry(); assert.equal(render().data, null); const failed = h.requests.shift(); failed.reject(Error('private diagnostic')); await flush();
  assert.equal(render().status, 'error'); assert.equal(render().data, null);
  render().retry(); render(); respond(h.requests.shift(), { success: true, data: 'bad' }); await flush(); assert.equal(render().status, 'error');
  render().retry(); render(); respond(h.requests.shift(), page([])); await flush(); assert.equal(render().status, 'success'); assert.equal(render().data.data.length, 0);
  url = null; assert.equal(render().status, 'idle'); assert.equal(render().data, null); assert.equal(h.requests.length, 0);
  url = '/api/learn/public/guides?search=unmounted'; render(); const cancelled = h.requests.shift(); h.unmount(); assert(cancelled.options.signal.aborted);

  // Render the real public library with mocked icons/UI and the real request hook.
  const libraryHarness = harness(), listeners = new Map();
  let location = new URL('https://fixture.test/learn#draw-room');
  const browser = {
    get location() { return location; },
    history: { replaceState: (_, __, href) => { location = new URL(href, location); } },
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name),
  };
  const library = load('src/components/learn/LearnGuideLibrary.tsx', {
    react: libraryHarness.react, 'react/jsx-runtime': runtime, 'next/link': { default: 'link' }, 'lucide-react': icons,
    'next/image': { default: 'img' },
    'next/navigation': { useSearchParams: () => location.searchParams },
    '@/components/settings/ModuleAppearanceProvider': { ModuleIcon: 'module-icon' },
    '@/components/ui/button': { Button: 'button' }, '@/components/ui/card': { Card: 'card', CardContent: 'content' },
    './LearnGuideReader': { LearnGuideReader: 'reader' }, './guide-illustrations': illustrations, './learn-public-data': contracts, './learn-guide-navigation': navigation, './use-public-learn': libraryHarness.hook,
  }, { window: browser });
  const draw = () => libraryHarness.render(() => library.LearnGuideLibrary());
  let tree = draw(); assert.match(text(tree), /Loading Learn guides/); assert.equal(one(tree, node => node.type === 'reader').props.slug, 'draw-room');
  assert.equal(libraryHarness.requests.length, 1, 'The list request never fetches every guide body');
  assert.match(libraryHarness.requests[0].url, /limit=20&offset=0/);
  respond(libraryHarness.requests.shift(), page(['project-video-walkthroughs', ...starters.map(guide => guide.slug)])); await flush(); tree = draw();
  assert.equal(all(tree, node => node.type === 'link' && node.props.href.startsWith('/learn/guides/')).length, 15, 'All starter guides and the walkthrough fit on the first page');
  assert.equal(all(tree, node => node.type === 'img').length, 15, 'Every current public Guide has a featured capture');
  assert.equal(all(tree, node => node.props.id === 'soccer-scenarios-and-simulations').length, 0, 'A capture cannot create a card for an omitted Guide');
  for (const slug of ['project-video-walkthroughs', ...starters.map(guide => guide.slug)]) {
    const card = one(tree, node => node.type === 'card' &&
      all(node, child => child.type === 'link' && child.props.href === `/learn/guides/${slug}`).length === 1);
    const image = one(card, node => node.type === 'img');
    assert.match(image.props.src, /^\/learn\/screenshots\/[a-z0-9-]+\.webp$/);
    assert(fs.existsSync(`public${image.props.src}`));
    assert(image.props.alt);
    assert(image.props.width > 0 && image.props.height > 0);
    assert.equal(one(card, node => node.type === 'a').props.href, image.props.src);
  }
  for (const [slug, filename] of [
    ['project-video-walkthroughs', 'project-21-scenario-06-sequential.webp'],
    ['scenarios-simulations', 'project-21-scenario-07-simultaneously.webp'],
  ]) {
    const card = one(tree, node => node.type === 'card' && node.props.id === slug);
    const image = one(card, node => node.type === 'img');
    assert.equal(image.props.src, `/learn/screenshots/${filename}`);
  }
  assert.equal(all(tree, node => node.props['aria-label'] === 'Guide pages').length, 0, 'A single page needs no paging controls');
  one(tree, node => node.type === 'select').props.onChange({ target: { value: '40' } }); draw();
  const largerPage = libraryHarness.requests.shift(); assert.match(largerPage.url, /limit=40&offset=0/);
  respond(largerPage, page(['draw-room', 'second', 'how-to', 'soccer-scenarios-and-simulations'], 25, 0, 40)); await flush(); tree = draw();
  const soccerGuide = one(tree, node => node.type === 'card' && node.props.id === 'soccer-scenarios-and-simulations');
  const soccerScreenshot = one(soccerGuide, node => node.type === 'img');
  assert.equal(soccerScreenshot.props.src, '/learn/screenshots/guide-soccer-goal-tracking.webp');
  assert(fs.existsSync(`public${soccerScreenshot.props.src}`));
  one(tree, node => node.type === 'select').props.onChange({ target: { value: '20' } }); draw();
  respond(libraryHarness.requests.shift(), page(['draw-room', 'second', 'how-to'], 25)); await flush(); tree = draw();
  assert.equal(all(tree, node => node.type === 'img').length, 1, 'Only the recognized Guide in the current results gets artwork');
  assert.equal(one(tree, node => node.type === 'link' && node.props.href === '/learn/guides/draw-room').props['aria-label'], 'Read Guide draw-room');
  assert.equal(all(tree, node => node.props.id === 'draw-room').length, 0, 'Legacy reader owns its anchor without a duplicate card ID');
  assert.equal(all(tree, node => node.props.id === 'how-to').length, 0, 'A custom guide slug must not duplicate a static landing-section anchor');
  button(tree, 'Next').props.onClick(); tree = draw(); const secondPage = libraryHarness.requests.shift(); assert.match(secondPage.url, /offset=20/);
  one(tree, node => node.type === 'input').props.onChange({ target: { value: 'walls' } }); tree = draw();
  one(tree, node => node.type === 'form').props.onSubmit({ preventDefault() {} }); tree = draw(); const searched = libraryHarness.requests.shift();
  assert.match(searched.url, /search=walls/); assert.match(searched.url, /offset=0/); assert(secondPage.options.signal.aborted);
  respond(searched, page(['walls'])); await flush(); respond(secondPage, page(['stale-page'], 25, 20)); await flush(); tree = draw();
  assert.match(text(tree), /Guide walls/); assert.doesNotMatch(text(tree), /stale-page/);
  assert.equal(location.search, '?search=walls');
  assert.equal(location.hash, '#draw-room');
  button(tree, 'Clear').props.onClick(); draw(); respond(libraryHarness.requests.shift(), { error: 'private storage error' }, 503); await flush(); tree = draw();
  assert.match(text(tree), /could not be loaded/); assert.doesNotMatch(text(tree), /private storage error|Guide walls/);
  button(tree, 'Retry guides').props.onClick(); draw(); respond(libraryHarness.requests.shift(), page([])); await flush(); tree = draw();
  assert.match(text(tree), /No Guides are available/); assert.doesNotMatch(text(tree), /Prepare Model Files/);
  for (const anchor of [
    '#building-standards',
    '#standards-title',
    '#how-to',
  ]) {
    browser.location.hash = anchor;
    listeners.get('hashchange')();
    tree = draw();
    assert.equal(all(tree, node => node.type === 'reader').length, 0, anchor);
  }
  // Simulate landing again from a standalone guide with the earlier search and page.
  const returnQuery = '?search=walls+%26+roofs&limit=40&offset=40';
  location = new URL('/learn' + returnQuery + '#how-to', location);
  tree = draw();
  const restored = libraryHarness.requests.shift();
  assert.match(restored.url, /limit=40&offset=40&search=walls\+%26\+roofs/);
  assert.equal(one(tree, node => node.type === 'input').props.value, 'walls & roofs');
  respond(restored, page(['draw-room'], 60, 40, 40)); await flush(); tree = draw();
  assert.match(text(tree), /Page\s+2\s+of\s+2/);
  const reopenedGuide = one(tree, node => node.type === 'link' && node.props.href.startsWith('/learn/guides/'));
  assert.equal(reopenedGuide.props.href, '/learn/guides/draw-room' + returnQuery);
  libraryHarness.unmount(); assert.equal(listeners.size, 0);

  const readerHarness = harness(); let slug = 'published';
  const reader = load('src/components/learn/LearnGuideReader.tsx', {
    react: readerHarness.react, 'react/jsx-runtime': runtime, 'next/link': { default: 'link' }, 'lucide-react': icons,
    '@/components/settings/ModuleAppearanceProvider': { ModuleIcon: 'module-icon' }, '@/components/ui/button': { Button: 'button' },
    './LearnMarkdown': { LearnMarkdown: 'markdown' }, './LearnGuideIllustration': { LearnGuideIllustration: 'illustration' }, './learn-guide-navigation': navigation,
    './learn-public-data': contracts, './use-public-learn': readerHarness.hook,
  });
  const read = () => readerHarness.render(() => reader.LearnGuideReader({ slug }));
  assert.match(text(read()), /Loading guide/); respond(readerHarness.requests.shift(), detail('published')); await flush();
  tree = read(); assert.equal(one(tree, node => node.type === 'markdown').props.content, 'Private-to-response body published');
  const guideParams = new URL(reopenedGuide.props.href, location).searchParams;
  const guideRoute = load('src/app/learn/guides/[slug]/page.tsx', {
    'react/jsx-runtime': runtime, '@/components/learn/LearnGuideReader': { LearnGuideReader: 'reader' },
    '@/components/learn/learn-guide-navigation': navigation,
  });
  const guidePage = await guideRoute.default({ params: Promise.resolve({ slug: 'draw-room' }), searchParams: Promise.resolve(Object.fromEntries(guideParams)) });
  const readerParams = one(guidePage, node => node.type === 'reader').props;
  tree = readerHarness.render(() => reader.LearnGuideReader(readerParams));
  assert.equal(one(tree, node => node.type === 'link').props.href, '/learn' + returnQuery + '#how-to');
  assert.deepEqual(navigation.readLearnGuideNavigation(key => ({ search: ['ambiguous'], limit: '5', offset: '1000001' })[key]),
    navigation.readLearnGuideNavigation(() => undefined));
  slug = 'draw-room';
  tree = read();
  assert.equal(all(tree, node => node.type === 'illustration').length, 0, 'Loading cannot reveal a stale guide illustration');
  respond(readerHarness.requests.shift(), detail('draw-room')); await flush(); tree = read();
  assert.equal(one(tree, node => node.type === 'illustration').props.topic, 'draw-room');
  assert.equal(one(tree, node => node.type === 'markdown').props.content, 'Private-to-response body draw-room', 'Illustrations do not replace database content');
  slug = 'unpublished'; tree = read(); assert.equal(all(tree, node => node.type === 'markdown').length, 0);
  respond(readerHarness.requests.shift(), { success: false, error: 'Guide not found.' }, 404); await flush(); tree = read();
  assert.match(text(tree), /Guide not found/); assert.equal(all(tree, node => node.type === 'markdown').length, 0);
  assert.equal(all(tree, node => node.type === 'illustration').length, 0, 'Unpublished or missing content gets no guide illustration');
  slug = 'temporary-error'; read(); respond(readerHarness.requests.shift(), null, 503); await flush(); tree = read(); assert.match(text(tree), /could not be loaded/);
  button(tree, 'Retry guide').props.onClick(); read(); respond(readerHarness.requests.shift(), detail('temporary-error')); await flush(); assert.equal(all(read(), node => node.type === 'markdown').length, 1);
  slug = '../invalid'; assert.match(text(read()), /Guide not found/); assert.equal(readerHarness.requests.length, 0); readerHarness.unmount();
  console.log('PASS Learn public: safe GFM, fourteen illustrated starter topics, accessible local SVG assets, authored-image preservation, summary paging/search and guide return, legacy anchors, stale loads, retry/empty/error states and publication gating (mock HTTP; no server).');
})().catch(error => { console.error(error); process.exitCode = 1; });
