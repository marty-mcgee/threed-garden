// Exercise the installer page and its actual action against an isolated PostgreSQL database.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { PGlite } = require('@electric-sql/pglite');
const { drizzle } = require('drizzle-orm/pglite');
const { eq, sql } = require('drizzle-orm');
const { isValidElement } = require('react');
const ts = require('typescript');
require('tsx/cjs');

function load(file, modules, browser) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const exports = {};
  new Function('exports', 'require', 'window', code)(
    exports,
    name => Object.hasOwn(modules, name) ? modules[name] : require(name),
    browser,
  );
  return exports;
}

function find(tree, match) {
  if (Array.isArray(tree)) return tree.map(child => find(child, match)).find(Boolean);
  if (isValidElement(tree)) return match(tree) ? tree : find(tree.props.children, match);
}

async function verify() {
  const postgres = new PGlite();
  try {
    const db = drizzle(postgres);
    const schema = require('../schema');
    const { User, userRoleAudit } = schema;
    const { bootstrapFreshDatabase } = require('../drizzle/bootstrap-fresh-database');
    await db.transaction(tx => bootstrapFreshDatabase(statement => tx.execute(statement)));
    const roleFields = load('src/libraries/auth/super-admin.ts', {
      'server-only': {},
      '@/libraries/schema/auth': schema,
    });
    const installer = load('src/libraries/auth/installation.ts', {
      'server-only': {},
      '@/libraries/auth/super-admin': roleFields,
      '@/libraries/db/client': { db },
      '@/libraries/schema/auth': schema,
      '@/libraries/schema/auth/user-role-audit': schema,
      '@/libraries/utils/input-validation': require('../utils/input-validation.ts'),
    });
    const owner = { id: 'owner', email: 'owner@example.test', role: 'user', isActive: true, isDeleted: false };
    await db.insert(User).values([owner, { ...owner, id: 'other', email: 'other@example.test', emailVerified: new Date() }]);
    const setOwner = patch => db.update(User).set(patch).where(eq(User.id, owner.id));
    const readRole = async () => (await db.select({ role: User.role }).from(User).where(eq(User.id, owner.id)))[0].role;

    delete process.env.THREED_INSTALL_ADMIN_EMAIL;
    assert.equal(await installer.readInstallationStatus(owner.id), 'disabled');
    assert.equal(await installer.completeInstallation(owner.id), false);
    process.env.THREED_INSTALL_ADMIN_EMAIL = 'invalid';
    assert.equal(await installer.completeInstallation(owner.id), false);
    process.env.THREED_INSTALL_ADMIN_EMAIL = 'OWNER@example.test';
    assert.equal(await installer.readInstallationStatus(undefined), 'sign-in');
    assert.equal(await installer.completeInstallation('other'), false);
    assert.equal(await installer.completeInstallation(owner.id), false);
    await setOwner({ emailVerified: new Date(), isActive: false });
    assert.equal(await installer.completeInstallation(owner.id), false);
    await setOwner({ isActive: true, isDeleted: true });
    assert.equal(await installer.completeInstallation(owner.id), false);
    await setOwner({ isDeleted: false, role: 'unknown' });
    assert.equal(await installer.completeInstallation(owner.id), false);
    await setOwner({ role: 'user' });
    await db.update(User).set({ role: 'super_admin', isActive: false }).where(eq(User.id, 'other'));
    assert.equal(await installer.completeInstallation(owner.id), false);
    await db.update(User).set({ role: 'user' }).where(eq(User.id, 'other'));

    let session;
    let origin = 'http://localhost:7777';
    const navigations = [];
    let completed = false;
    const { FinishSetupForm } = load('src/app/app/install/FinishSetupForm.tsx', {
      react: {
        useActionState: action => [completed, action, false],
        useEffect: effect => effect(),
      },
      '@/components/ui/button': { Button: 'button' },
    }, { location: { replace: url => navigations.push(url) } });
    const { default: page } = load('src/app/app/install/page.tsx', {
      './FinishSetupForm': { FinishSetupForm },
      'next/link': { default: 'link' },
      'next/headers': { headers: async () => new Headers(origin ? { origin } : {}) },
      'next/navigation': { redirect: destination => { throw new Error(destination); } },
      '@/components/auth/AuthBrand': { AuthBrand: 'brand' },
      '@/components/auth/AuthPageLayout': { AuthPageLayout: 'layout' },
      '@/components/ui/button': { Button: 'button' },
      '@/components/ui/card': { Card: 'card', CardContent: 'content', CardHeader: 'header' },
      '@/libraries/auth': { auth: async () => session },
      '@/libraries/auth/installation': installer,
      '@/libraries/auth/registration-policy': { registrationEnabled: true },
      '@/libraries/auth/signup-email-verification': { getSignupEmailVerification: () => ({ mode: 'enabled' }) },
      '@/libraries/auth/signup-protection': { getSignupProtection: () => ({ mode: 'protected' }) },
      '@/libraries/config/app-links': require('../config/app-links'),
    });
    const render = () => page({ searchParams: Promise.resolve({}) });
    const guest = await render();
    assert(find(guest, node => node.props.href === '/auth/sign-up?from=install'));
    assert(find(guest, node => node.props.href === '/auth/sign-in?from=install'));
    assert.equal(find(guest, node => node.type === FinishSetupForm), undefined);
    const adminLogin = node => node.props.children === 'Admin Login' && node.props.href === '/auth/sign-in';
    assert.equal(find(guest, adminLogin), undefined);
    session = { user: owner };
    const control = find(await render(), node => node.type === FinishSetupForm);
    const action = FinishSetupForm(control.props).props.action;
    assert.deepEqual(navigations, []);
    assert.equal(await readRole(), 'user');
    origin = undefined;
    await assert.rejects(action(), { message: '/app/install' });
    origin = 'http://localhost:7777';
    session = undefined;
    await assert.rejects(action(), { message: '/app/install' });
    session = { user: { ...owner, id: 'other' } };
    await assert.rejects(action(), { message: '/app/install' });
    session = { user: owner };
    await db.execute(sql`ALTER TABLE user_role_audit ADD CONSTRAINT fixture_reject_audit CHECK (false)`);
    await assert.rejects(action(), { message: '/app/install?notice=unavailable' });
    assert.equal(await readRole(), 'user');
    await db.execute(sql`ALTER TABLE user_role_audit DROP CONSTRAINT fixture_reject_audit`);
    const outcomes = await Promise.allSettled([action(), action()]);
    assert.deepEqual(outcomes.filter(outcome => outcome.status === 'fulfilled').map(outcome => outcome.value), [true]);
    assert.deepEqual(outcomes.filter(outcome => outcome.status === 'rejected').map(outcome => outcome.reason.message), ['/app/install']);
    const [audit, ...extra] = await db.select().from(userRoleAudit);
    assert.equal(extra.length, 0);
    assert.equal(audit.actorUserId, owner.id);
    assert.equal(audit.targetUserId, owner.id);
    assert.equal(audit.previousRole, 'user');
    assert.equal(audit.newRole, 'super_admin');
    assert.equal(await readRole(), 'super_admin');
    assert.deepEqual(navigations, []);
    completed = true;
    FinishSetupForm(control.props);
    assert.deepEqual(navigations, ['/admin/users']);
    session = undefined;
    const completedPage = await render();
    assert.equal(find(completedPage, node => node.type === FinishSetupForm), undefined);
    assert(find(completedPage, adminLogin));
    await setOwner({ role: 'user' });
    assert.equal(await installer.readInstallationStatus(owner.id), 'complete');
    assert.equal(await installer.completeInstallation(owner.id), false);
    console.log('PASS browser installation: authorized account, action rechecks, atomic audit rollback, one successful promotion, fresh Admin navigation after commit, completed-page login, and permanent closure (isolated PostgreSQL).');
  } finally {
    await postgres.close();
  }
}

verify().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
