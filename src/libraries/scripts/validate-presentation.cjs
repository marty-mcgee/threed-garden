// Server-render actual presentation components with mocked UI boundaries. No HTTP server or writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const root = path.resolve(__dirname, '../../..');
function load(file, overrides = {}) {
  const exports = {};
  const block = ({ children, ...props }) => React.createElement('div', props, children);
  const Link = ({ children, prefetch, ...props }) => React.createElement('a', props, children);
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText, {
    exports, process: { env: { NODE_ENV: 'production' } }, require(name) {
      if (Object.hasOwn(overrides, name)) return overrides[name];
      if (name === '@/components/layout/AppPageTitle') return { PageHeadingText: ({ children }) => children };
      if (name === '@/libraries/config/app-links') return require('../config/app-links.ts');
      if (name === '@/libraries/utils/input-validation') return require('../utils/input-validation.ts');
      if (name === 'next/navigation') return {usePathname:()=>'/admin/threed'};
      if (name === '@/components/settings/ModuleAppearanceProvider') return {useModuleAppearance:()=>null,ModuleIcon:({moduleKey,...props})=>React.createElement('svg',{'data-module':moduleKey,...props})};
      if (name === '@/components/settings/module-icons') return {moduleIcons:{}};
      if (name === '@/libraries/config/module-appearance') return {moduleForPath:()=>undefined,moduleColors:{green:'text-green-500'}};
      if (name === 'next/link') return { default: Link };
      if (name === 'next/image') return { default: ({ preload, unoptimized, fill, ...props }) => React.createElement('img', props) };
      if (name === 'react') return React;
      if (name === '@/components/home/WhyThreeDApp') return load('src/components/home/WhyThreeDApp.tsx');
      if (name === '@/components/learn/guide-illustrations') return load('src/components/learn/guide-illustrations.ts');
      if (name === '@/components/learn/LearnPreview') return load('src/components/learn/LearnPreview.tsx');
      if (name === '@/components/learn/LearnGuideLibrary') return { LearnGuideLibrary: () => React.createElement('div', {'data-learn-library': true}, 'Published guide library') };
      if (name === '@/components/admin/layout/AdminWorkspaceHeader') return load('src/components/admin/layout/AdminWorkspaceHeader.tsx');
      if (name === '@/libraries/utils') return { cn: (...values) => require('tailwind-merge').twMerge(require('clsx').clsx(...values)) };
      if (name.includes('/ui/card')) return { Card: block, CardContent: block };
      if (name.includes('/ui/button')) return { Button: ({ children, asChild, ...props }) => asChild ? React.cloneElement(children, props) : React.createElement('button', props, children) };
      if (name === 'lucide-react') return new Proxy({}, { get: () => () => React.createElement('svg') });
      if (name === 'react/jsx-runtime') return require(name);
      throw Error(`Unexpected dependency: ${name}`);
    },
  });
  return exports;
}
const { DashboardWelcome, DashboardStartingPaths } = load('src/components/home/DashboardWelcome.tsx');
const render = props => renderToStaticMarkup(React.createElement(DashboardWelcome, props));
for (const props of [{ loading: true, failed: false }, { loading: false, failed: true }, { loading: false, failed: false }]) {
  const html = render({ ...props, onCreate: () => {} });
  assert.match(html, /Create Project/); assert.match(html, /href="\/learn"/);
  assert.doesNotMatch(html, /projectId=|Continue Project|Open Sample Project/);
}
assert.match(render({ loading: false, failed: false, creationPending: true, onCreate: () => {} }), /disabled=""/);
assert.equal((render({ loading: false, failed: false, onCreate: () => {} }).match(/<button/g) || []).length, 1, 'Only one primary action');
const signedIn = render({ loading: false, failed: false, signedIn: true, onCreate: () => {} });
assert.match(signedIn, /ThreeD Starter template.*My Projects/);
assert.doesNotMatch(signedIn, /sign in/i);
const paths = renderToStaticMarkup(React.createElement(DashboardStartingPaths));
for (const anchor of ['draw-room', 'add-model', 'view-modes']) assert.ok(paths.includes('/learn#' + anchor));
const dashboardSource = ts.createSourceFile('page.tsx', fs.readFileSync(path.join(root, 'src/app/dashboard/page.tsx'), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let create;
(function walk(node) { if (ts.isVariableDeclaration(node) && node.name.getText(dashboardSource) === 'createProject') create = node.initializer; ts.forEachChild(node, walk); })(dashboardSource);
assert.ok(create);
for (const status of ['loading','unauthenticated','authenticated']) {
 const calls=[];
 const callback=vm.runInNewContext(create.getText(dashboardSource),{status,router:{push: value=>calls.push(value)},setCreating:value=>calls.push(value)});
 callback(); assert.deepEqual(calls, status==='loading'?[]:status==='authenticated'?[true]:['/auth/sign-in?from=dashboard']);
}
const learnLayout=fs.readFileSync(path.join(root, 'src/app/learn/layout.tsx'),'utf8');
assert.match(learnLayout, /import DashboardLayout from/); assert.doesNotMatch(learnLayout, /redirect\(|useSession\(/);
const dashboardLayout=fs.readFileSync(path.join(root,'src/app/dashboard/layout.tsx'),'utf8');
assert.doesNotMatch(dashboardLayout,/redirect\(|useSession\(/);
function renderWorkspace(pathname) {
  const navigation = { usePathname: () => pathname };
  const footer = load('src/components/layout/PublicFooter.tsx', {
    'next/navigation': navigation,
    './AppPageTitle': {
      useHeaderName: () => 'Studio Garden',
      useHeaderIcon: () => ({ icon: 'Leaf' }),
    },
    '@/components/settings/AppIcon': { AppIcon: ({ value }) => React.createElement('svg', { 'data-icon': value.icon }) },
    '@/components/ui/separator': { Separator: () => null },
  });
  const manifest = require('../../../package.json');
  const { AdminFooter } = load('src/components/admin/layout/AdminFooter.tsx', {
    '../../../../package.json': manifest,
    './AdminBrand': { AdminBrand: () => 'Studio Garden' },
  });
  const adminBar = renderToStaticMarkup(React.createElement(AdminFooter));
  assert(adminBar.includes('Studio Garden') && adminBar.includes('v' + manifest.version));
  assert(adminBar.includes('href="/learn"') && !adminBar.includes('href="/plans"'));
  const { default: Standalone } = load('src/components/layout/StandalonePageLayout.tsx', {
    './PublicFooter': footer,
  });
  assert.equal(renderToStaticMarkup(React.createElement(Standalone)).split('<footer')[1].split('</footer>')[0],
    renderToStaticMarkup(React.createElement(footer.PublicFooter)).split('<footer')[1].split('</footer>')[0]);
  const { default: Layout } = load('src/app/dashboard/layout.tsx', {
    'next/navigation': navigation,
    '@/components/layout/AppHeader': { AppHeader: () => null },
    '@/components/layout/PublicFooter': footer,
    '@/components/map/presentation/ThreeDProjectLoadingPresentation': load('src/components/map/presentation/ThreeDProjectLoadingPresentation.tsx'),
  });
  return renderToStaticMarkup(React.createElement(Layout));
}
for (const route of ['/dashboard', '/dashboard/scene', '/dashboard/account', '/dashboard/billing']) {
  const html = renderWorkspace(route);
  assert.equal((html.match(/<footer/g) || []).length, 1);
  assert.match(html, /data-icon="Leaf"/);
  assert.match(html, /Studio Garden/);
  assert.doesNotMatch(html, /Built by|Drizzle ORM/);
  const nav = html.split('aria-label="Footer"')[1].split('</nav>')[0];
  assert.deepEqual(Array.from(nav.matchAll(/href="([^"]+)"/g), match => match[1]), [
    '/plans',
    '/dashboard',
    '/dashboard/multimedia',
    '/dashboard/traffic',
    '/learn',
  ]);
  assert.doesNotMatch(html, /100dvh-var\(--threed-app-header-height\)-\d+px/);
}
const learn = renderToStaticMarkup(React.createElement(load('src/app/learn/page.tsx').default));
for (const id of ['first-project', 'how-to', 'troubleshooting', 'about']) assert.match(learn, new RegExp(`id="${id}"`));
assert.equal(learn.split('href="https://github.com/marty-mcgee/threed-garden"').length, 2);
assert.match(learn, /View source on GitHub/);
assert.match(learn, /Sign in and open a Project you own/);
assert.match(learn, /href="\/learn\/first-project"/);
assert.match(learn, /data-learn-library="true"/);
const starters = fs.readFileSync(path.join(root, 'src/libraries/data/learn/starter-guides.ts'), 'utf8');
for (const anchor of ['draw-room', 'add-model', 'view-modes']) assert(starters.includes(`"slug": "${anchor}"`), `Legacy guide ${anchor} is retained as explicit starter content`);
// Check every static internal link from these pages and the revised landing page.
const files = ['src/components/home/DashboardWelcome.tsx', 'src/app/learn/page.tsx', 'src/app/page.tsx'];
for (const file of files) {
  const source = fs.readFileSync(path.join(root, file), 'utf8');
  for (const match of source.matchAll(/href="(\/[^"?]*)"/g)) {
    const [route, anchor] = match[1].split('#');
    const target = path.join(root, 'src/app', route, 'page.tsx');
    assert.ok(fs.existsSync(target), `${file}: ${route} exists`);
    if (anchor) assert.ok(fs.readFileSync(target, 'utf8').includes(`id="${anchor}"`), `${match[1]} anchor exists`);
  }
}
assert.ok(!fs.existsSync(path.join(root, 'src/app/services/page.tsx')), 'Unapproved services remain draft-only');
console.log('PASS: actual welcome/Learn server rendering, loading/error/empty actions, authenticated creation callback and public shared layout, guide anchors and internal destinations; services remain draft-only. No visual browser verification.');
