// Offline route and actual Sidebar interaction checks; no server or persistence API.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, dependencies, globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText,
    { exports, ...globals, require(name) {
      if (name === '@/libraries/utils/input-validation') return require('../utils/input-validation.ts'); if (!(name in dependencies)) throw Error(name); return dependencies[name]; } });
  return exports;
}
const icons = new Proxy({}, { get: (_, name) => name });
const contract = load('src/libraries/config/module-appearance.ts', {});
const nav = load('src/components/admin/layout/admin-navigation.ts', {
  'lucide-react': icons,
  '@/libraries/config/user-roles': load('src/libraries/config/user-roles.ts', {}),
  '@/libraries/config/module-appearance': contract,
});
const projectNav = nav.navSections.find(section => section.title === 'Projects');
assert(projectNav.items.some(item => item.href === '/admin/projects/invitations' && item.title === 'Invitations'));
assert.equal(nav.adminBreadcrumbs('/admin/projects/invitations').map(item => item.title).join('/'), 'Admin/Projects/Invitations');
assert.equal(projectNav.allowedRoles, undefined);
assert.equal(nav.adminBreadcrumbs('/admin').map(item => item.title).join('/'), 'Admin/Overview');
assert.equal(nav.navSections.find(section => section.items[0].href === '/admin').title, 'Overview');
assert.equal(nav.activeAdminHref('/admin/projects/invitations'), '/admin/projects/invitations');
const appearance = contract.defaultModuleAppearance();
appearance.styles.models = {icon:'Leaf',color:'rose'};
appearance.styles.learn = {icon:'Star',color:'violet'};
const {ModuleIcon} = load('src/components/settings/ModuleAppearanceProvider.tsx', {
  react: {createContext:()=>({}),useContext:()=>({snapshot:appearance})},
  'react/jsx-runtime':{jsx:(type,props)=>({type,props})},
  'next-auth/react':{}, '@/libraries/config/module-appearance':contract,
  './module-icons':{moduleIcons:icons},
});
for (const section of nav.navSections) {
  for (const item of [...section.items,...section.items.flatMap(item=>item.children??[])]) {
    const key = contract.moduleKeys.find(key=>contract.moduleManagementRoutes[key]===item.href) ?? contract.workspaceSurfaces.find(surface=>surface.moduleKey==='learn'&&surface.href===item.href)?.moduleKey;
    if (key) { assert.equal(item.moduleKey,key,item.href); assert.equal(item.icon,undefined,item.href); }
    else assert(item.icon,item.href);
  }
}
const destinations = nav.navSections.flatMap(section => section.items.flatMap(item => item.children ?? [item]));
// Assembly composition now belongs to the existing Admin surface, retaining old bookmarks.
const assemblyRoute = '/admin/threed/assembly-groups';
const assemblyPage = load('src/app/admin/threed/assembly-groups/page.tsx', {
  '@/components/admin/threed/assemblies/AssemblyGroupsList': { AssemblyGroupsList: 'AssemblyList' },
  'react/jsx-runtime': { jsx: (type, props) => ({ type, props }) },
});
assert.equal(assemblyPage.default().type, 'AssemblyList', 'Admin Assembly landing page hosts the records table');
let redirectedTo;
const oldAssemblyPage = load('src/app/dashboard/assembly-groups/page.tsx', {
  'next/navigation': { redirect(path) { redirectedTo = path; throw new Error('redirect'); } },
});
assert.throws(() => oldAssemblyPage.default(), /redirect/);
assert.equal(redirectedTo, assemblyRoute);
assert(destinations.some(item => item.href === assemblyRoute && item.moduleKey === 'assemblyGroups'));
assert.equal(nav.activeAdminHref(assemblyRoute + '/new'), assemblyRoute);
assert.equal(nav.activeAdminHref(assemblyRoute + '/05b3b80c-0ed3-4123-8bc0-bf388e45cbef'), assemblyRoute);
assert.equal(new Set(destinations.map(item => item.href)).size, destinations.length);
for (const item of destinations) {
  assert.equal(nav.activeAdminHref(item.href), item.href);
  assert(fs.existsSync('src/app' + item.href + '/page.tsx'), item.href);
}
for (const [route, expected] of [
  ['/admin/threed/models/builder', '/admin/threed/models/builder'],
  ['/admin/threed/models/15', '/admin/threed/models'],
  ['/admin/threed/simulation-results/4', '/admin/threed/simulation-results'],
  ['/admin/threed/simulations/4/view', '/admin/threed/simulations'],
  ['/admin/users', '/admin/users'],
  ['/admin/users/new', '/admin/users/new'],
  ['/admin/users/example-id', '/admin/users'],
  ['/admin/projects/new', '/admin/projects/new'],
  ['/admin/projects/16', '/admin/projects'],
  ['/admin/projects/walkthroughs', '/admin/projects/walkthroughs'],
  ['/admin/multimedia/speech/3', '/admin/multimedia/speech'],
  ['/admin/threed/models-extra', null],
  ['/learn', null],
  ['/learn/data-structure', null],
  ['/learn/guides/first-project', null],
  ['/admin/learn/new', '/admin/learn/new'],
  ['/admin/learn/categories', '/admin/learn/categories'],
  ['/admin/learn/4', '/admin/learn'],
  ['/learn-extra', null],
]) assert.equal(nav.activeAdminHref(route), expected);
assert(nav.navSections.find(section => section.title === 'Projects').items.some(item =>
  item.title === 'Walkthroughs' && item.href === '/admin/projects/walkthroughs'));
assert.equal(nav.adminBreadcrumbs('/admin/projects/walkthroughs').map(item => item.title).join('/'), 'Admin/Projects/Walkthroughs');
assert.equal(nav.adminBreadcrumbs('/admin/projects/32').map(item => item.title).join('/'), 'Admin/Projects/#32');
for (const value of ['broken', 'null', '[]', '{"ThreeD":"yes","unknown":true}']) assert.equal(Object.keys(nav.readSidebarToggles(value)).length, 0);
assert.equal(nav.readSidebarToggles('{"ThreeD":false,"/admin/threed/models":true}').ThreeD, false);
let states=[], cursor=0, effects=[], effectsToRun=[], pathname='/admin/threed/models/15', owner='alice';
const memory = new Map(); let blocked=false;
const storage={getItem(key){if(blocked)throw Error('blocked');return memory.get(key)??null;},setItem(key,value){if(blocked)throw Error('blocked');memory.set(key,value);}};
const listeners = new Map();
const jsx=(type,props)=>({type,props:props??{}});
const react={useState(initial){const i=cursor++;if(!(i in states))states[i]=initial;return [states[i],next=>{states[i]=typeof next==='function'?next(states[i]):next;}];},useEffect(effect,deps){const i=cursor++;if(!effects[i]||deps.some((v,j)=>v!==effects[i][j])){effects[i]=deps;effectsToRun.push(effect);}}};
const preferences={modules:{threed:true,traffic:true,multimedia:true}};
const {AdminSidebar}=load('src/components/admin/layout/AdminSidebar.tsx',{
  './AdminBrand': { AdminBrand: 'brand' },
  react,'react/jsx-runtime':{jsx,jsxs:jsx},'next/link':{default:'link'},'next/navigation':{usePathname:()=>pathname},
  'next-auth/react':{useSession:()=>({data:{user:{id:owner,role}}})},'lucide-react':icons,
  '@/components/settings/ModuleAppearanceProvider':{ModuleIcon},
  '@/components/ui/button':{Button:'button'},'@/components/settings/WorkspaceSettingsProvider':{useWorkspaceSettings:()=>({preferences})},
  '@/components/auth/SignOutButton':{SignOutButton:'signout'},'@/libraries/utils':{cn:(...values)=>values.filter(Boolean).join(' ')},'./admin-navigation':nav,
},{localStorage:storage,window:{addEventListener:(key,fn)=>listeners.set(key,fn),removeEventListener(){}}});
const props={isCollapsed:false,onToggle(){}};
function render(){cursor=0;const tree=AdminSidebar(props);const pending=effectsToRun.splice(0);pending.forEach(fn=>fn());return pending.length?render():tree;}
function all(node,predicate){if(Array.isArray(node))return node.flatMap(n=>all(n,predicate));if(!node||typeof node!=='object')return[];return [...(predicate(node)?[node]:[]),...all(node.props?.children,predicate)];}
const text=node=>typeof node==='string'?node:Array.isArray(node)?node.map(text).join(''):node&&typeof node==='object'?text(node.props?.children):'';
function button(tree,label){return all(tree,n=>n.type==='button'&&text(n)===label)[0];}
let role = 'super_admin';
let tree=render();
const originalPath = pathname;
pathname = '/admin';
for (const collapsed of [false, true]) {
  props.isCollapsed = collapsed;
  const links = all(render(), n => n.props?.href === '/admin');
  assert.equal(links.length, 1);
  assert.equal(links[0].props['aria-label'], 'Overview');
  assert.equal(links[0].props['aria-current'], 'page');
}
props.isCollapsed = false;
pathname = '/admin/billing/plans';
assert(button(render(), 'Billing'));
assert(all(render(), n => n.props?.href === '/admin/billing/plans').length);
for (role of ['admin', 'user', undefined]) {
  const sidebar = render();
  assert.equal(button(sidebar, 'Billing'), undefined);
  assert.equal(all(sidebar, n => n.props?.href?.startsWith('/admin/billing')).length, 0);
}
pathname = '/admin/settings';
for (role of ['admin', 'super_admin', 'user', undefined]) {
  const sidebar = render();
  const allowed = role === 'admin' || role === 'super_admin';
  assert.equal(Boolean(button(sidebar, 'Settings')), allowed);
  assert.equal(Boolean(all(sidebar, n => n.props?.href === '/admin/settings').length), allowed);
}
pathname = '/admin/users/new';
for (role of ['super_admin']) {
  const sidebar = render();
  assert(button(sidebar, 'Users'));
  assert(all(sidebar, n => n.props?.href === '/admin/users/new').length);
}
for (role of ['admin', 'user', 'unknown', undefined]) {
  const sidebar = render();
  assert.equal(button(sidebar, 'Users'), undefined);
  assert.equal(all(sidebar, n => n.props?.href?.startsWith('/admin/users')).length, 0);
}
pathname = originalPath;
role = 'super_admin';
tree = render();
function renderedIcons(tree) {
  return all(tree,n=>typeof n.type==='function'&&n.type.name==='NavigationModuleIcon').map(node=>{
    const icon=node.type(node.props);
    return icon?.type===ModuleIcon?ModuleIcon(icon.props):icon;
  });
}
assert(renderedIcons(tree).some(icon=>icon?.type==='Leaf'&&icon.props.className.includes('text-rose-500')));
appearance.styles.models={icon:'Drone',color:'cyan'};
assert(renderedIcons(render()).some(icon=>icon?.type==='Drone'&&icon.props.className.includes('text-cyan-500')));
assert(renderedIcons(tree).some(icon=>icon?.type==='Plus')); // Create remains a utility action.
assert(button(tree,'Users'));assert.equal(button(tree,'ThreeD').props['aria-expanded'],true);
button(tree,'ThreeD').props.onClick();tree=render();assert.equal(button(tree,'ThreeD').props['aria-expanded'],false);
pathname='/admin/threed/models/builder';tree=render();assert.equal(button(tree,'ThreeD').props['aria-expanded'],false);
states=[];effects=[];tree=render();assert.equal(button(tree,'ThreeD').props['aria-expanded'],false); // reload
button(tree,'ThreeD').props.onClick();tree=render();button(tree,'Models').props.onClick();tree=render();assert.equal(button(tree,'Models').props['aria-expanded'],false);
pathname='/admin/threed/model-files';tree=render();assert.equal(button(tree,'Models').props['aria-expanded'],false);
owner='bob';tree=render();assert.equal(button(tree,'Models').props['aria-expanded'],true);
owner='alice';tree=render();assert.equal(button(tree,'Models').props['aria-expanded'],false);
blocked=true;button(tree,'ThreeD').props.onClick();tree=render();assert.equal(button(tree,'ThreeD').props['aria-expanded'],false);blocked=false;
listeners.get('storage')({key:'threed:admin-sidebar:v1:alice',newValue:'{"ThreeD":true}'});tree=render();assert.equal(button(tree,'ThreeD').props['aria-expanded'],true);
preferences.modules.threed=false;tree=render();assert.equal(button(tree,'ThreeD'),undefined);preferences.modules.threed=true;
props.isMobile=true;props.isOpen=false;tree=render();assert.equal(tree.props.hidden,true);props.isOpen=true;tree=render();assert.equal(tree.props.hidden,false);
props.isMobile=false;props.isCollapsed=true;tree=render();assert(all(tree,n=>n.props?.['aria-label']==='Open ThreeD navigation').length===1);
assert(renderedIcons(tree).some(icon=>icon?.type===appearance.styles.threed.icon&&icon.props.className.includes(contract.moduleColors[appearance.styles.threed.color])));
props.isCollapsed=false;pathname='/admin/users/new';owner='new-user-menu-check';tree=render();
const addUser=all(tree,n=>n.type==='link'&&text(n)==='Add User')[0];
assert.equal(addUser.props.href,'/admin/users/new');assert.equal(addUser.props['aria-current'],'page');
assert.equal(all(tree,n=>n.type==='link'&&text(n)==='All Users')[0].props['aria-current'],undefined);
assert.equal(button(tree,'Users').props['aria-expanded'],true);
assert.equal(nav.navSections.find(section=>section.title==='Users').items[1].icon,'Plus');
const creationItems=nav.navSections.flatMap(section=>section.items.flatMap(item=>[item,...(item.children??[])])).filter(item=>item.action==='create');
assert.equal(creationItems.map(item=>item.title).join(','),'Add User,Add Project,Add Model,Add Simulation,Add Speech,Add Guide');
for(const item of creationItems)assert.equal(nav.activeAdminHref(item.href),item.href);
const selectedButton=all(tree,n=>n.type==='button'&&text(n)==='Add User')[0];
assert.equal(selectedButton.props.variant,'secondary');assert(selectedButton.props.className.includes('before:bg-green-700'));
assert(selectedButton.props.className.includes('dark:before:bg-green-400'));
pathname='/admin/users';tree=render();
assert.equal(all(tree,n=>n.type==='button'&&text(n)==='Add User')[0].props.variant,'ghost');
assert.equal(all(tree,n=>n.type==='link'&&text(n)==='Add User')[0].props['aria-current'],undefined);
button(tree,'ThreeD').props.onClick();tree=render();
if(button(tree,'Models').props['aria-expanded']!==true){button(tree,'Models').props.onClick();tree=render();}
assert.equal(all(tree,n=>n.type==='button'&&text(n)==='Add Model')[0].props.variant,'ghost');
pathname='/admin/threed/models/new';tree=render();
assert.equal(all(tree,n=>n.type==='link'&&text(n)==='Add Model')[0].props['aria-current'],'page');
assert.equal(all(tree,n=>n.type==='button'&&text(n)==='Add Model')[0].props.variant,'secondary');
pathname='/admin/learn';owner='learn-menu-check';tree=render();
assert.equal(all(tree,n=>n.type==='a'&&text(n)==='All Guides')[0].props.href,'/admin/learn');
assert.equal(all(tree,n=>n.type==='a'&&text(n)==='Add Guide')[0].props.href,'/admin/learn/new');
assert.equal(all(tree,n=>n.type==='a'&&text(n)==='Categories')[0].props.href,'/admin/learn/categories');
assert.equal(button(tree,'Learn').props['aria-expanded'],true);
assert.equal(all(tree,n=>n.props?.href==='/learn').length,0,'Public Learn is reached through the App surfaces, not the Admin sidebar');
assert(renderedIcons(tree).some(icon=>icon?.type==='Star'&&icon.props.className.includes('text-violet-500')));
button(tree,'Learn').props.onClick();tree=render();assert.equal(button(tree,'Learn').props['aria-expanded'],false);
states=[];effects=[];tree=render();assert.equal(button(tree,'Learn').props['aria-expanded'],false);
props.isCollapsed=true;tree=render();assert(all(tree,n=>n.props?.['aria-label']==='Open Learn navigation').length===1);

// The public App menu keeps a single Learn destination with the same saved identity.
pathname='/learn';
const {default:NavDropdown}=load('src/components/navigation/NavDropdown.tsx',{
  'react/jsx-runtime':{jsx,jsxs:jsx},'next/link':{default:'link'},'next/navigation':{usePathname:()=>pathname},'lucide-react':icons,
  '@/components/settings/ModuleAppearanceProvider':{ModuleIcon},
  '@/components/settings/WorkspaceSettingsProvider':{useWorkspaceSettings:()=>({preferences})},
  '@/libraries/config/navigation.client':{buildNavigationClient:()=>[]},
  '@/components/ui/button':{Button:'button'},
  '@/components/ui/dropdown-menu':new Proxy({},{get:(_,key)=>key}),
  '@/libraries/utils':{cn:(...values)=>values.filter(Boolean).join(' ')},
});
let menu=NavDropdown();
const learnLinks=all(menu,n=>n.type==='link'&&n.props.href==='/learn');assert.equal(learnLinks.length,1);assert.equal(learnLinks[0].props['aria-current'],'page');
const learnIcon=all(learnLinks[0],n=>n.type===ModuleIcon)[0];assert.equal(learnIcon.props.moduleKey,'learn');
assert.equal(ModuleIcon(learnIcon.props).type,'Star');assert(ModuleIcon(learnIcon.props).props.className.includes('text-violet-500'));
pathname='/learn-extra';menu=NavDropdown();assert.equal(all(menu,n=>n.type==='link'&&n.props.href==='/learn')[0].props['aria-current'],undefined);
console.log('PASS: Saved module icons/colors, explicit module ownership, collapsed icons, utility icons, Admin route inventory, specific active matching, persistent section/subgroup choices, account isolation, optional storage, storage events, module filtering and mobile visibility.');

// Surface buttons resolve all three saved identities through the actual ModuleIcon.
const surface=load('src/components/layout/WorkspaceSurfaceNav.tsx',{
 react: { Fragment: 'fragment' },
 'lucide-react': { DollarSign: 'dollar-sign' },
 '@/components/ui/separator': { Separator: 'separator' },
 '@/libraries/config/module-appearance':contract,
 'react/jsx-runtime':{jsx,jsxs:jsx},'next/link':{default:'link'},'next/navigation':{usePathname:()=>pathname},
 '@/components/ui/button':{Button:'button'},'@/components/settings/ModuleAppearanceProvider':{ModuleIcon},
 '@/libraries/utils':{cn:(...values)=>values.filter(Boolean).join(' ')},
});
appearance.styles.dashboard={icon:'Sun',color:'amber'};
appearance.styles.admin={icon:'Leaf',color:'cyan'};
for(const [path,active] of [
 ['/auth/sign-in', 'Admin'],
 ['/auth/sign-up', 'Admin'],
 ['/auth/sign-out', null],
 ['/auth/error', null],
 ['/dashboard/scene','Dashboard'],['/admin/learn','Admin'],['/learn/guides/draw-room','Learn'],['/plans','Plans + Pricing'],['/plans-extra',null],['/dashboard-extra',null],['/administrator',null],['/learning',null]]) {
 pathname=path;const view=surface.WorkspaceSurfaceNav();const links=all(view,n=>n.type==='link');
 assert.equal(all(view,n=>n.type===surface.HeaderSeparator).length,2);
 assert.deepEqual(links.map(n=>n.props['aria-label']),['Dashboard','Admin','Learn']);
 const plans = all(surface.PlansHeaderLink(), n => n.type === 'link')[0];
 assert.equal(plans.props.href, '/plans');
 assert.equal(all(plans,n=>n.type==='dollar-sign').length,1);
 assert.equal(all(plans,n=>n.type==='span')[0].props.children, 'Plans + Pricing');
 assert.equal(plans.props.title, 'Plans + Pricing');
 links.push(plans);
 assert.deepEqual(links.filter(n=>n.props['aria-current']==='page').map(n=>n.props['aria-label']),active?[active]:[]);
 for(const [index,key] of ['dashboard','admin','learn'].entries()) {
  assert.equal(links[index].props.title, links[index].props['aria-label']);
  const label = all(links[index], n => n.type === 'span')[0];
  assert.equal(label.props.children, links[index].props['aria-label']);
  const node=all(links[index],n=>n.type===ModuleIcon)[0];assert.equal(node.props.moduleKey,key);
  const icon=ModuleIcon(node.props);assert.equal(icon.type,appearance.styles[key].icon);
  assert.equal(node.props.inheritColor,true);
  assert(icon.props.className.includes('text-inherit'));
  assert(!icon.props.className.includes(contract.moduleColors[appearance.styles[key].color]));
 }
}
console.log('PASS: Dashboard/Admin/Learn shared surface buttons use saved Module icons with inherited color and Admin highlighted on Sign In and Sign Up.');

(async () => {
  let session;
  const layout = load('src/app/admin/users/layout.tsx', {
    '@/libraries/auth': { auth: async () => session },
    'next/navigation': {
      redirect: url => { throw Error('Redirect ' + url); },
      notFound: () => { throw Error('Not Found'); },
    },
  }).default;
  await assert.rejects(layout({ children: 'Users editor' }), /Redirect \/auth\/sign-in/);
  for (const role of ['admin', 'user', undefined]) {
    session = { user: { id: 'viewer', role } };
    await assert.rejects(layout({ children: 'Users editor' }), /Not Found/);
  }
  session = { user: { id: 'viewer', role: 'super_admin' } };
  assert.equal(await layout({ children: 'Users editor' }), 'Users editor');
  console.log('PASS Admin Users sidebar and route allow Super Admin only.');
})().catch(error => { console.error(error); process.exitCode = 1; });
