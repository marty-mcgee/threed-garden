// Actual provider and Settings form with a small hook harness. No browser/database.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript'), vm = require('node:vm');
const element = (type, props) => ({ type, props });
function load(file, modules, globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText, {
    exports, Error, require: key => key === '@/components/layout/AppPageTitle' ? { PageHeadingText: 'heading-text' } : key === '@/libraries/auth/registration-policy' ? registrationPolicy : key === '@/libraries/config/app-links' ? appLinks : key === '@/libraries/utils/input-validation' ? require('../utils/input-validation.ts') : key === '@/components/settings/SettingsSection' ? {SettingsSection:'settings-section'} : modules[key] ?? require(key), ...globals,
  });
  return exports;
}
// Exercise retained creation contracts with the pause explicitly lifted in this fixture.
const registrationPolicy = {
  ...load('src/libraries/auth/registration-policy.ts', {}),
  registrationEnabled: true,
  assertRegistrationEnabled() {},
};
const appLinks = load('src/libraries/config/app-links.ts', {});
const contract = load('src/libraries/config/module-appearance.ts', {});
function harness() {
  const slots = []; let index = 0, dirty = false, component, tree;
  const changed = (a, b) => !a || a.length !== b.length || a.some((value, i) => !Object.is(value, b[i]));
  const effects = [];
  const react = {
    createContext: () => ({ Provider: 'Provider' }), useContext: () => null,
    useState(initial) {
      const i = index++; slots[i] ??= { value: typeof initial === 'function' ? initial() : initial };
      return [slots[i].value, value => { const next = typeof value === 'function' ? value(slots[i].value) : value; if (!Object.is(next, slots[i].value)) { slots[i].value = next; dirty = true; } }];
    },
    useRef(initial) { const i = index++; slots[i] ??= { current: initial }; return slots[i]; },
    useCallback(fn, deps) { const i = index++; if (!slots[i] || changed(slots[i].deps, deps)) slots[i] = { fn, deps }; return slots[i].fn; },
    useEffect(fn, deps) {
      const i = index++;
      if (!slots[i] || changed(slots[i].deps, deps)) { effects.push(() => { slots[i]?.cleanup?.(); slots[i] = { deps, cleanup: fn() }; }); }
    },
  };
  return { react, render(fn = component) {
    component = fn;
    for (let pass = 0; pass < 20; pass++) {
      dirty = false; index = 0; tree = component();
      const jobs = effects.splice(0); jobs.forEach(job => job());
      if (!dirty) return tree;
    }
    throw new Error('Render loop');
  } };
}
const flush = () => new Promise(resolve => setImmediate(resolve));
const find = (node, predicate) => {
  if (Array.isArray(node)) { for (const child of node) { const result = find(child, predicate); if (result) return result; } }
  else if (node && typeof node === 'object') return predicate(node) ? node : find(node.props?.children, predicate);
};
const text = node => Array.isArray(node) ? node.map(text).join('') : node && typeof node === 'object' ? text(node.props?.children) : typeof node === 'string' ? node : '';


const { AuthPageLayout } = load('src/components/auth/AuthPageLayout.tsx', {
  'react/jsx-runtime': { jsx: element, jsxs: element },
  'lucide-react': {},
  'next/link': { default: 'link' },
  '@/components/ui/button': { Button: 'nav-button' },
  '@/components/layout/AppHeader': { AppHeader: 'app-header' },
  '@/components/layout/PublicFooter': { PublicFooter: 'public-footer' },
});

function assertSignupNavigation(tree) {
  assert.equal(tree.type, AuthPageLayout);
  const page = AuthPageLayout(tree.props);
  assert.equal(find(page, node => node.type === 'app-header').props.surface, 'auth');
  assert.equal(find(page, node => node.type === 'public-footer').props.prefetch, false);
  assert(!find(page, node => node.type === 'nav'));
  const setup = AuthPageLayout({ navigationLabel: 'Setup navigation' });
  assert(!find(setup, node => node.type === 'app-header'));
  assert(!find(setup, node => node.type === 'public-footer'));
  assert.equal(find(setup, node => node.type === 'nav').props['aria-label'], 'Setup navigation');
}

(async()=>{
 const h=harness();let posts=[],signins=[],navigated=false, rejectChallenge=true;
 const form=load('src/components/auth/SignUpForm.tsx',{
 react:h.react,'react/jsx-runtime':{jsx:element,jsxs:element},'next/navigation':{useRouter:()=>({replace(){navigated=true},refresh(){}})},'next-auth/react':{signIn:async(provider,input)=>{signins.push(input);return {error:'failed',ok:false}}},
 '@/components/auth/AuthBrand':{AuthBrand:'auth-brand'},
 '@/components/auth/AuthPageLayout':{AuthPageLayout},
 '@/components/auth/SignupTurnstile':{SignUpTurnstile:'challenge'},
 '@/components/ui/card':{Card:'card',CardContent:'content',CardHeader:'header',CardTitle:'title'},'@/components/ui/button':{Button:'button'},'@/components/ui/input':{Input:'input'},'@/components/ui/label':{Label:'label'},'next/link':{default:'link'}
 },{fetch:async(url,init)=>{posts.push({url,init});return {ok:!rejectChallenge,status:rejectChallenge?403:JSON.parse(init.body).step==='request'?202:201,json:async()=>rejectChallenge?{error:'Try the security check again.'}:{created:true}}}});
 const render=()=>h.render(()=>form.default({siteKey:'public-site-key'}));let tree=render();
 assertSignupNavigation(tree);
 assert(find(tree,n=>n.type==='auth-brand'));
 for(const [id,value] of Object.entries({name:'New',email:'NEW@example.test',password:'password123',confirmPassword:'password123'})){find(tree,n=>n.type==='input'&&n.props.id===id).props.onChange({target:{value}});tree=render();}
 await find(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});
 assert.equal(posts.length,0);
 assert(find(tree,n=>n.type==='button').props.disabled);
 find(tree,n=>n.type==='challenge').props.onToken('first-token');
 tree=render();
 await find(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});tree=render();
 assert.equal(posts.length,1);assert.equal(signins.length,0);
 assert(find(tree,n=>n.type==='button').props.disabled);
 assert(text(tree).includes('Try the security check again.'));
 rejectChallenge=false;
 for (const id of ['password','confirmPassword']) {
   find(tree,n=>n.type==='input'&&n.props.id===id).props.onChange({target:{value:'password123'}});tree=render();
 }
 find(tree,n=>n.type==='challenge').props.onToken('fresh-token');
 tree=render();
 await find(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});tree=render();
 assert.equal(posts.length,2);assert.equal(posts[1].url,'/api/auth/register');assert(!('role' in JSON.parse(posts[1].init.body)));assert.equal(JSON.parse(posts[1].init.body).challengeToken,'fresh-token');assert.equal(signins.length,1);assert.equal(signins[0].email,'new@example.test');assert(!('action' in signins[0]));assert(!navigated);assert(text(tree).includes('account was created'));assert(find(tree,n=>n.type==='button').props.disabled);
 await find(tree,n=>n.type==='form').props.onSubmit({preventDefault(){}});assert.equal(posts.length,2);
 assert(find(tree, node => node.type === 'link' && node.props.href === '/auth/sign-in?from=dashboard'));
 registrationPolicy.registrationEnabled=false;tree=render();
 assertSignupNavigation(tree);
 assert(!find(tree,n=>n.type==='form'));assert(!find(tree,n=>n.type==='input'));assert(text(tree).includes(registrationPolicy.registrationPausedMessage));assert(find(tree,n=>n.type==='link'&&n.props.href==='/auth/sign-in'));assert.equal(posts.length,2);

 registrationPolicy.registrationEnabled = true;
 for (const install of [false, true]) {
  const initialSignIns = signins.length;
  const verifyHarness = harness();
  const destinations = [];
  const verificationForm = load('src/components/auth/SignUpForm.tsx', {
    react: verifyHarness.react,
    'react/jsx-runtime': { jsx: element, jsxs: element },
    'next/navigation': { useRouter: () => ({ replace: path => destinations.push(path), refresh() {} }) },
    'next-auth/react': { signIn: async (_, input) => { signins.push(input); return { ok: true }; } },
    '@/components/auth/AuthBrand': { AuthBrand: 'auth-brand' },
    '@/components/auth/AuthPageLayout': { AuthPageLayout },
    '@/components/auth/SignupTurnstile': { SignUpTurnstile: 'challenge' },
    '@/components/ui/card': { Card: 'card', CardContent: 'content', CardHeader: 'header', CardTitle: 'title' },
    '@/components/ui/button': { Button: 'button' },
    '@/components/ui/input': { Input: 'input' },
    '@/components/ui/label': { Label: 'label' },
    'next/link': { default: 'link' },
  }, { fetch: async (url, init) => {
    const body = JSON.parse(init.body);
    posts.push({ url, body });
    return { ok: true, status: body.step === 'request' ? 202 : 201 };
  } });
  const renderVerification = () => verifyHarness.render(() => verificationForm.default({
    siteKey: 'public-site-key',
    requireEmailVerification: true,
    firstProject: !install,
    install,
  }));
  let verificationTree = renderVerification();
  assertSignupNavigation(verificationTree);
  const getField = id => find(verificationTree, node => node.type === 'input' && node.props.id === id);
  const fill = (id, value) => {
    getField(id).props.onChange({ target: { value } });
    verificationTree = renderVerification();
  };
  const submit = async () => {
    await find(verificationTree, node => node.type === 'form').props.onSubmit({ preventDefault() {} });
    verificationTree = renderVerification();
  };
  assert(!getField('password'));
  fill('email', 'NEW@example.test');
  find(verificationTree, node => node.type === 'challenge').props.onToken('email-challenge');
  verificationTree = renderVerification();
  await submit();
  const sent = posts.at(-1).body;
  assert.equal(sent.step, 'request');
  assert.equal(sent.email, 'NEW@example.test');
  assert.equal(sent.challengeToken, 'email-challenge');
  assert.equal(Object.keys(sent).length, 3);
  assert.equal(signins.length, initialSignIns);
  assert.deepEqual(destinations, []);
  assert(getField('email').props.readOnly);
  assert(!find(verificationTree, node => node.type === 'challenge'));
  assert.match(text(verificationTree), /If this address is eligible for a new account, you’ll receive a verification code/);
  assert.match(text(verificationTree), /try another email address/);
  find(verificationTree, node => node.type === 'button' && node.props.type === 'button').props.onClick();
  verificationTree = renderVerification();
  assert(!getField('email').props.readOnly);
  assert(!getField('password'));
  assert(find(verificationTree, node => node.type === 'button' && node.props.type === 'submit').props.disabled);
  find(verificationTree, node => node.type === 'challenge').props.onToken('retry-challenge');
  verificationTree = renderVerification();
  await submit();
  for (const [id, value] of Object.entries({
    name: 'New',
    'verification-code': 'VvnEJcT6eWr_',
    password: 'password123',
    confirmPassword: 'password123',
  })) fill(id, value);
  await submit();
  assert.equal(posts.at(-1).body.step, 'complete');
  assert.equal(posts.at(-1).body.code, 'VvnEJcT6eWr_');
  assert.equal(signins.length, initialSignIns + 1);
  assert.equal(signins.at(-1).email, 'new@example.test');
  assert.deepEqual(destinations, [install ? '/app/install' : '/dashboard?start=first-project']);
 }
 console.log('PASS signup email verification UI: challenge, email-only request, resend reset, code submission, and First Project or App Setup continuation.');

 const widgetHarness = harness();
 const tokens = [];
 const removed = [];
 let widgetOptions;
 const widget = load('src/components/auth/SignupTurnstile.tsx', {
   react: widgetHarness.react,
   'react/jsx-runtime': { jsx: element, jsxs: element },
   'next/script': { default: 'turnstile-script' },
   '@/libraries/auth/signup-contract': { signupChallengeAction: 'signup' },
 }, { window: { turnstile: {
   render(container, options) { widgetOptions = options; return options.sitekey; },
   remove(id) { removed.push(id); },
 } } });
 const onToken = value => tokens.push(value);
 let widgetTree = widgetHarness.render(() => widget.SignUpTurnstile({ siteKey: 'site-key', onToken }));
 find(widgetTree, node => node.props['aria-label'] === 'Signup Security Check').props.ref.current = {};
 find(widgetTree, node => node.type === 'turnstile-script').props.onReady();
 widgetTree = widgetHarness.render();
 assert.equal(widgetOptions.action, 'signup');
 widgetOptions.callback('verified');
 widgetOptions['expired-callback']();
 widgetOptions['error-callback']();
 widgetTree = widgetHarness.render();
 assert.deepEqual(tokens, ['verified', undefined, undefined]);
 assert(text(widgetTree).includes('Reload the page'));
 const replacedWidget = widgetOptions;
 widgetHarness.render(() => widget.SignUpTurnstile({ siteKey: 'other-key', onToken }));
 assert.deepEqual(removed, ['site-key']);
 replacedWidget.callback('stale-token');
 assert.equal(tokens.length, 3);
 console.log('PASS paused signup has message/sign-in link and no creation fields or requests.');
 console.log('PASS signup form: registration precedes sign-in, role-free payload, normalized email, login-failure recovery and duplicate-submit guard (mock network/hooks).');
 console.log('PASS signup widget: callbacks clear expired or failed tokens, and replaced widgets cannot submit a stale token (mock script and hooks).');
})().catch(error=>{console.error(error);process.exitCode=1});
