const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createRequire } = require('node:module');
const { resolve } = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const { eq, sql } = require('drizzle-orm');
const { drizzle } = require('drizzle-orm/pglite');
const { generateDrizzleJson, generateMigration } = require('drizzle-kit/api');
const ts = require('typescript');
const { isValidElement } = require('react');
require('tsx/cjs');

function load(file, modules) {
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  const exports = {};
  const requireFromFile = createRequire(resolve(file));
  new Function('exports', 'require', code)(exports, name => Object.hasOwn(modules, name) ? modules[name] : requireFromFile(name));
  return exports;
}

function findElements(tree, match) {
  if (Array.isArray(tree)) return tree.flatMap(child => findElements(child, match));
  if (!isValidElement(tree)) return [];
  return [...(match(tree) ? [tree] : []), ...findElements(tree.props.children, match)];
}

async function verify() {
  const postgres = new PGlite();
  try {
    const db = drizzle(postgres);
    const schema = require('../schema');
    const { User, project, projectSupportSessions, threed, threedScenarios, threedSimulations, threedSimulationResults, threedGroundMaps } = schema;
    const { bootstrapFreshDatabase } = require('../drizzle/bootstrap-fresh-database');
    await db.transaction(tx => bootstrapFreshDatabase(statement => tx.execute(statement)));
    const migration = await generateMigration(generateDrizzleJson({}), generateDrizzleJson({ projectSupportSessions }));
    assert(migration.some(statement => statement.includes('CREATE TABLE "project_support_sessions"')));

    const authorize = load('src/libraries/auth/super-admin.ts', {
      'server-only': {},
      '@/libraries/schema/auth': schema,
    });
    const admin = load('src/libraries/services/users/admin.ts', {
      'server-only': {},
      './contracts': {},
      './content': {},
      '@/libraries/db/client': { db },
      '@/libraries/auth/super-admin': authorize,
      '@/libraries/auth/register': {},
      '@/libraries/auth/registration-policy': {},
      '@/libraries/config/user-roles': require('../config/user-roles'),
      '@/libraries/schema/auth': schema,
      '@/libraries/schema/auth/user-role-audit': {},
    });
    const support = load('src/libraries/services/project/support-view.ts', {
      'server-only': {},
      '@/libraries/auth/super-admin': authorize,
      '@/libraries/db/client': { db },
      '@/libraries/schema/auth': schema,
      '@/libraries/schema/project': schema,
      '@/libraries/schema/threed': schema,
      '@/libraries/services/users/admin': admin,
    });

    const verified = new Date('2026-12-01T00:00:00Z');
    for (const [id, role, emailVerified] of [
      ['actor', 'super_admin', verified],
      ['other-super', 'super_admin', verified],
      ['unverified', 'super_admin', null],
      ['owner', 'user', verified],
      ['admin', 'admin', verified],
    ]) {
      await db.insert(User).values({ id, email: id + '@example.test', emailVerified, role, isDeleted: false });
    }
    const [privateProject, otherProject, publicProject] = await db.insert(project).values([
      { name: 'Support Test', userId: 'owner', slug: 'support-test' },
      { name: 'Other Private', userId: 'owner', slug: 'other-private' },
      { name: 'Public', userId: 'owner', slug: 'public', isPublic: true },
    ]).returning({ id: project.id });
    const id = privateProject.id;
    const [module] = await db.insert(threed).values({ userId: 'owner', projectId: id, name: 'ThreeD', slug: 'support-module' }).returning();
    const [simulation] = await db.insert(threedSimulations).values({
      userId: 'owner', projectId: id, threedId: module.id, name: 'Run and Kick', slug: 'run-and-kick',
    }).returning();
    await db.insert(threedScenarios).values([
      { userId: 'owner', projectId: id, threedId: module.id, name: 'Starter', slug: 'starter', setup: { version: 1, kind: 'outline',
        environmentMarkerId: null, sensorGroupId: null, simulationIds: [simulation.id] } },
      { userId: 'owner', projectId: otherProject.id, threedId: module.id, name: 'Other Scenario', slug: 'other-scenario' },
    ]);

    await assert.rejects(support.startProjectSupportView('actor', 'owner', id, '  '), { status: 400 });
    await assert.rejects(support.startProjectSupportView('actor', 'owner', id, 'a'.repeat(501)), { status: 400 });
    await assert.rejects(support.startProjectSupportView('actor', 'owner', publicProject.id, 'Check Scene'), { status: 404 });
    for (const actor of ['unverified', 'admin', 'owner']) {
      await assert.rejects(support.startProjectSupportView(actor, 'owner', id, 'Check Scene'), { status: actor === 'owner' ? 404 : 403 });
    }
    assert.deepEqual(await db.select().from(projectSupportSessions), []);
    let viewer = 'actor';
    const routeModules = {
      '@/libraries/auth': { auth: async () => viewer ? { user: { id: viewer } } : null },
      '@/libraries/db/client': { db },
      '@/libraries/services/project/support-view': support,
    };
    const pageModules = {
      ...routeModules,
      '@/libraries/services/users/admin': admin,
      '@/components/ui/button': { Button: 'button' },
      'next/link': 'a',
      'next/navigation': {
        notFound() { throw Error('Page not found'); },
        redirect(destination) { throw Object.assign(Error('Page redirected'), { destination }); },
      },
    };
    const pages = 'src/app/admin/users/[id]/projects';
    const userPage = load(pages + '/page.tsx', pageModules).default;
    const pageProps = { params: Promise.resolve({ id: 'owner' }), searchParams: Promise.resolve({}) };
    viewer = 'admin';
    await assert.rejects(userPage(pageProps), /Page not found/);
    viewer = 'actor';
    const [openForm] = findElements(await userPage(pageProps), element => element.type === 'form');
    const form = new FormData();
    form.set('project', String(id));
    form.set('reason', '  Check Scene  ');
    let session;
    await assert.rejects(openForm.props.action(form), error => {
      const prefix = '/admin/users/owner/projects/' + id + '/support/';
      assert(error.destination.startsWith(prefix));
      session = error.destination.slice(prefix.length);
      return true;
    });
    const read = (actor = 'actor') => support.readProjectSupportView(actor, session, id);
    assert.equal((await read()).projectName, 'Support Test');
    const [audit] = await db.select().from(projectSupportSessions);
    assert.equal(audit.id, session);
    assert.equal(audit.actorUserId, 'actor');
    assert.equal(audit.projectOwnerId, 'owner');
    assert.equal(audit.projectId, id);
    assert.equal(audit.reason, 'Check Scene');
    assert.equal(audit.expiresAt.getTime() - audit.createdAt.getTime(), 30 * 60 * 1000);
    const choices = await support.listProjectsForSupport('actor', 'owner');
    assert.deepEqual(choices.projects.map(row => row.id), [otherProject.id, id]);
    assert.equal(choices.history[0].reason, 'Check Scene');

    await db.insert(threedSimulationResults).values({
      userId: 'owner', projectId: id, threedId: module.id, simulationId: simulation.id,
      runId: crypto.randomUUID(), simulationRevision: 1, clientStartedAt: verified,
      snapshot: { simulationId: simulation.id, name: simulation.name, revision: 1,
        projectName: 'Support Test', threedName: module.name, definition: simulation.definition },
    });
    const records = await support.readProjectSupportRecords('actor', session, id, 'owner', 1);
    assert.deepEqual(records.scenarios.map(item => item.name), ['Starter']);
    assert.deepEqual(records.simulations.map(item => item.name), ['Run and Kick']);
    assert.deepEqual(records.results.map(item => item.name), ['Run and Kick']);
    assert.equal(await support.readProjectSupportView(undefined, session, id), null);
    for (const actor of ['admin', 'other-super', 'unverified', 'owner']) assert.equal(await read(actor), null);
    assert.equal(await support.readProjectSupportView('actor', session, otherProject.id), null);
    assert.equal(await support.readProjectSupportView('actor', session, id, 'other-super'), null);
    assert.equal(await support.readProjectSupportView('actor', 'invalid-uuid', id), null);

    const detailsPage = load(pages + '/[projectId]/support/[sessionId]/page.tsx', pageModules).default;
    const detailsProps = { ...pageProps, params: Promise.resolve({ id: 'owner', projectId: String(id), sessionId: session }) };
    const [openScene] = findElements(await detailsPage(detailsProps), element => element.type === 'a' && element.props.children === 'Open Scene');
    assert.equal(openScene.props.href, '/dashboard/scene?projectId=' + id + '&support=' + session);
    viewer = 'other-super';
    await assert.rejects(detailsPage(detailsProps), /Page not found/);
    viewer = 'actor';

    const sceneRead = load('src/app/api/map/threed/route.ts', {
      ...routeModules,
      '@/libraries/services/threed/models/read-model-categories': { readModelCategories: async () => new Map() },
      '@/libraries/services/threed/farmbot/sanitize': load('src/libraries/services/threed/farmbot/sanitize.ts', { 'server-only': {} }),
      '@/libraries/services/project/scene-character-animations': load('src/libraries/services/project/scene-character-animations.ts', routeModules),
    });
    const query = '/api/map/threed?projectId=' + id;
    assert.equal((await sceneRead.GET(new Request('http://fixture.test' + query))).status, 404);
    const sceneResult = await sceneRead.GET(new Request('http://fixture.test' + query + '&support=' + session));
    assert.equal(sceneResult.status, 200);
    assert.equal(sceneResult.headers.get('Cache-Control'), 'private, no-store');
    const { projectContext } = await sceneResult.json();
    assert.equal(projectContext.canEdit, false);
    assert.equal(projectContext.canEditModelPlacement, false);

    await db.insert(threedGroundMaps).values({
      userId: 'owner', projectId: id, name: 'Fixture Ground Map', fileName: 'ground.png',
      filePath: 'https://example.test/ground.png', fileSize: 10, mimeType: 'image/png', width: 100, height: 100,
    });
    const ground = load('src/app/api/threed/ground-maps/route.ts', {
      ...routeModules,
      '@/libraries/services/project/read-access': load('src/libraries/services/project/read-access.ts', routeModules),
      '@/libraries/services/threed/ground-maps/project-ground-map-storage': {
        lockGroundMapProject: async () => null,
        detachGroundMap: () => { throw Error('Ground Map mutation must be denied'); },
        releaseGroundMapImage: async () => {},
      },
    });
    const groundPath = 'http://fixture.test/api/threed/ground-maps?projectId=' + id;
    assert.equal((await ground.GET(new Request(groundPath))).status, 404);
    const supportGround = groundPath + '&support=' + session;
    const loadedGround = await ground.GET(new Request(supportGround));
    assert.equal(loadedGround.status, 200);
    assert.equal((await loadedGround.json()).data.name, 'Fixture Ground Map');
    assert.equal((await ground.DELETE(new Request(supportGround, { method: 'DELETE' }))).status, 404);
    viewer = 'other-super';
    assert.equal((await ground.GET(new Request(supportGround))).status, 404);
    assert.equal((await sceneRead.GET(new Request('http://fixture.test' + query + '&support=' + session))).status, 404);
    viewer = 'actor';

    for (const fields of [{ role: 'admin' }, { isActive: false }, { isDeleted: true }, { emailVerified: null }]) {
      await db.update(User).set(fields).where(eq(User.id, 'actor'));
      assert.equal(await read(), null);
      await db.update(User).set({ role: 'super_admin', isActive: true, isDeleted: false, emailVerified: verified }).where(eq(User.id, 'actor'));
    }
    await db.update(project).set({ isPublic: true }).where(eq(project.id, id));
    assert.equal(await read(), null);
    await db.update(project).set({ isPublic: false, userId: 'other-super' }).where(eq(project.id, id));
    assert.equal(await read(), null);
    await db.update(project).set({ userId: 'owner' }).where(eq(project.id, id));

    await support.endProjectSupportView('other-super', session, id, 'owner');
    assert(await read());
    await support.endProjectSupportView('actor', session, id, 'owner');
    assert.equal(await read(), null);

    const expired = await support.startProjectSupportView('actor', 'owner', id, 'Expiry check');
    await db.update(projectSupportSessions).set({
      createdAt: sql`now() - interval '31 minutes'`,
      expiresAt: sql`now() - interval '1 minute'`,
    }).where(eq(projectSupportSessions.id, expired));
    assert.equal(await support.readProjectSupportView('actor', expired, id), null);

    const grantHelpers = load('src/libraries/services/project/project-grants.ts', {
      '@/libraries/schema/auth': schema,
      '@/libraries/schema/project': schema,
    });
    const sharing = load('src/libraries/services/project/sharing.ts', {
      'server-only': {},
      '@/libraries/db/client': { db },
      '@/libraries/schema/auth': schema,
      '@/libraries/schema/project': schema,
      './project-grants': grantHelpers,
    });
    const { readableProject } = load('src/libraries/services/project/read-access.ts', {
      ...routeModules,
      '@/libraries/schema/project': schema,
      './project-grants': grantHelpers,
    });
    const sharingPageModules = {
      ...pageModules,
      '@/libraries/services/project/sharing': sharing,
      '@/components/project/CopyProjectInvitation': { CopyProjectInvitation: 'copy-invitation' },
      '@/components/admin/projects/ProjectInvitationsHeader': { ProjectShareHeader: 'project-share-header' },
    };
    const ownerPage = load('src/app/admin/projects/[id]/share/page.tsx', sharingPageModules).default;
    const legacyShare = load('src/app/dashboard/projects/[projectId]/share/page.tsx', pageModules).default;
    const legacyInbox = load('src/app/dashboard/project-invitations/page.tsx', pageModules).default;
    const inboxComponent = load('src/components/admin/projects/ProjectInvitationsInbox.tsx', {
      ...sharingPageModules,
      '@/components/admin/projects/ProjectInvitationsHeader': { ProjectInvitationsHeader: 'admin-invitations-header' },
    });
    const { default: inboxPage, metadata } = load('src/app/admin/projects/invitations/page.tsx', {
      '@/components/admin/projects/ProjectInvitationsInbox': inboxComponent,
    });
    assert.equal(metadata.title, undefined);
    assert.deepEqual(metadata.robots, { index: false, follow: false });
    assert.equal(metadata.referrer, 'no-referrer');
    const adminInbox = props => {
      const inbox = inboxPage(props);
      return inbox.type(inbox.props);
    };
    const adminShareHref = '/admin/projects/' + id + '/share';
    const adminInboxHref = '/admin/projects/invitations';
    const ownerProps = { params: Promise.resolve({ id: String(id) }), searchParams: Promise.resolve({}) };
    await assert.rejects(legacyShare({
      params: Promise.resolve({ projectId: String(id) }),
      searchParams: Promise.resolve({ status: 'invited' }),
    }), { destination: adminShareHref + '?status=invited' });
    await assert.rejects(legacyInbox({ searchParams: Promise.resolve({}) }), { destination: adminInboxHref });
    await assert.rejects(legacyInbox({ searchParams: Promise.resolve({ invite: '//elsewhere.test' }) }), { destination: adminInboxHref });
    viewer = null;
    await assert.rejects(adminInbox({ searchParams: Promise.resolve({}) }), { destination: '/auth/sign-in?from=admin-project-invitations' });
    const inviteInput = (email, role, reason = '') => {
      const form = new FormData();
      form.set('operation', 'invite');
      form.set('email', email);
      form.set('role', role);
      form.set('reason', reason);
      return form;
    };

    await db.insert(User).values({ id: 'helper', email: 'helper@example.test', emailVerified: verified, role: 'user', isDeleted: false });
    await db.update(User).set({ displayName: 'Starter Owner' }).where(eq(User.id, 'owner'));
    viewer = 'other-super';
    await assert.rejects(ownerPage(ownerProps), /Page not found/);
    viewer = 'owner';
    const [inviteForm] = findElements(await ownerPage(ownerProps), element => element.type === 'form');
    const supportInput = inviteInput(' Helper@EXAMPLE.TEST ', 'support', ' Check the starter scene ');
    await assert.rejects(inviteForm.props.action(supportInput), {
      destination: adminShareHref + '?status=invited',
    });
    const [pending] = (await sharing.readProjectSharing('owner', id)).pending;
    assert.equal(pending.email, 'helper@example.test');
    const sentItems = await sharing.readSentProjectInvitations('owner');
    assert.deepEqual(sentItems.map(item => [item.id, item.status]), [[pending.id, 'pending']]);
    assert.deepEqual(await sharing.readSentProjectInvitations('other-super'), []);
    const sentTree = await adminInbox({ searchParams: Promise.resolve({}) });
    assert.equal(findElements(sentTree, element => element.props.href === adminShareHref).length, 1);
    const shareTree = await ownerPage(ownerProps);
    const [shareHeader] = findElements(shareTree, element => element.type === 'project-share-header');
    assert.deepEqual(shareHeader.props, { projectName: 'Support Test', sceneHref: '/dashboard/scene?projectId=' + id });
    const inviteHref = adminInboxHref + '?invite=' + pending.id + '#invite-' + pending.id;
    assert.equal(findElements(shareTree, element => element.type === 'copy-invitation' && element.props.href === inviteHref).length, 1);
    await assert.rejects(legacyInbox({ searchParams: Promise.resolve({ invite: pending.id }) }), { destination: inviteHref });
    assert.equal(findElements(sentTree, element => element.type === 'form').length, 0);
    assert.equal(await sharing.createProjectInvitation('owner', id, supportInput), pending.id);
    await assert.rejects(sharing.createProjectInvitation('owner', id, inviteInput('helper@example.test', 'editor')), { code: 'conflict' });
    await assert.rejects(sharing.createProjectInvitation('owner', publicProject.id, supportInput), { code: 'invalid' });
    assert.deepEqual(await sharing.readProjectInvitations('other-super'), []);
    viewer = 'other-super';
    const linkedInvite = { searchParams: Promise.resolve({ invite: pending.id }) };
    const foreignInbox = await adminInbox(linkedInvite);
    assert.equal(findElements(foreignInbox, element => element.type === 'form').length, 0);
    assert.equal(findElements(foreignInbox, element => element.props.role === 'alert').length, 1);
    await assert.rejects(sharing.acceptProjectInvitation('other-super', pending.id), { code: 'missing' });
    viewer = null;
    await assert.rejects(adminInbox(linkedInvite), { destination: '/auth/sign-in?from=admin-project-invitations&invite=' + pending.id });
    assert.equal(await readableProject(id, 'helper'), null);

    viewer = 'helper';
    const inboxProps = { searchParams: Promise.resolve({ invite: pending.id }) };
    const receivedTree = await adminInbox(inboxProps);
    assert.equal(findElements(receivedTree, element => element.type === 'p' &&
      Array.isArray(element.props.children) && element.props.children.join('') === 'From Starter Owner').length, 1);
    const [acceptForm] = findElements(receivedTree, element => element.type === 'form');
    const sessionCheck = load('src/app/api/project/support-session/route.ts', routeModules);
    const acceptInput = new FormData();
    acceptInput.set('invitation', pending.id);
    let invitedSession;
    await assert.rejects(acceptForm.props.action(acceptInput), error => {
      const prefix = '/dashboard/projects/' + id + '/support/';
      assert(error.destination.startsWith(prefix));
      invitedSession = error.destination.slice(prefix.length);
      return true;
    });
    assert.deepEqual((await sharing.readSentProjectInvitations('owner')).map(item => [item.id, item.status]), [[pending.id, 'accepted']]);
    assert.deepEqual((await sharing.readProjectSharing('owner', id)).pending, []);
    viewer = 'owner';
    const ownerInbox = await adminInbox({ searchParams: Promise.resolve({}) });
    assert.equal(findElements(ownerInbox, element => element.type === 'span' && element.props.children === 'accepted').length, 1);
    assert.equal(findElements(ownerInbox, element => element.props.href === adminShareHref).length, 1);
    viewer = 'helper';
    const duplicateAccepts = await Promise.all([
      sharing.acceptProjectInvitation('helper', pending.id),
      sharing.acceptProjectInvitation('helper', pending.id),
    ]);
    assert(duplicateAccepts.every(result => result.sessionId === invitedSession));
    const invitedAudit = (await db.select().from(projectSupportSessions))
      .filter(row => row.invitationId === pending.id);
    assert.equal(invitedAudit.length, 1);
    assert.equal(invitedAudit[0].expiresAt - invitedAudit[0].createdAt, 30 * 60 * 1000);
    assert.equal(invitedAudit[0].reason, 'Check the starter scene');
    assert.equal((await support.readProjectSupportView('helper', invitedSession, id)).projectName, 'Support Test');
    assert.equal(await support.readProjectSupportView('other-super', invitedSession, id), null);
    assert.equal(await support.readProjectSupportView('helper', invitedSession, otherProject.id), null);
    assert.equal(await readableProject(id, 'helper'), null);
    const statusUrl = 'http://fixture.test/api/project/support-session?projectId=' + id + '&session=' + invitedSession;
    const activeStatus = await sessionCheck.GET(new Request(statusUrl));
    assert.equal(activeStatus.status, 204);
    assert.equal(activeStatus.headers.get('Cache-Control'), 'private, no-store');
    viewer = 'other-super';
    assert.equal((await sessionCheck.GET(new Request(statusUrl))).status, 404);
    viewer = 'helper';
    const readOnly = await sceneRead.GET(new Request('http://fixture.test' + query + '&support=' + invitedSession));
    assert.equal(readOnly.status, 200);
    assert.equal((await readOnly.json()).projectContext.canEdit, false);
    assert.equal((await ground.GET(new Request(groundPath + '&support=' + invitedSession))).status, 200);
    assert.equal((await ground.DELETE(new Request(groundPath + '&support=' + invitedSession, { method: 'DELETE' }))).status, 404);
    await db.update(User).set({ emailVerified: null }).where(eq(User.id, 'helper'));
    assert.equal(await support.readProjectSupportView('helper', invitedSession, id), null);
    assert.deepEqual(await sharing.readProjectInvitations('helper'), []);
    await db.update(User).set({ emailVerified: verified }).where(eq(User.id, 'helper'));
    await sharing.closeInvitedSupport('other-super', invitedSession, { projectId: id });
    assert(await support.readProjectSupportView('helper', invitedSession, id));
    await sharing.closeInvitedSupport('owner', invitedSession, { projectId: id, owner: true });
    assert.equal(await support.readProjectSupportView('helper', invitedSession, id), null);
    assert.equal((await sessionCheck.GET(new Request(statusUrl))).status, 404);
    await assert.rejects(sharing.acceptProjectInvitation('helper', pending.id), { code: 'missing' });

    const unverified = await sharing.createProjectInvitation('owner', id, inviteInput('unverified@example.test', 'editor'));
    assert.deepEqual(await sharing.readProjectInvitations('unverified'), []);
    await assert.rejects(sharing.acceptProjectInvitation('unverified', unverified), { code: 'missing' });
    await db.update(schema.projectShareInvitations).set({
      createdAt: sql`now() - interval '8 days'`, expiresAt: sql`now() - interval '1 day'`,
    }).where(eq(schema.projectShareInvitations.id, unverified));
    await db.update(User).set({ emailVerified: verified }).where(eq(User.id, 'unverified'));
    await assert.rejects(sharing.acceptProjectInvitation('unverified', unverified), { code: 'missing' });
    assert.deepEqual(new Map((await sharing.readSentProjectInvitations('owner')).map(item => [item.id, item.status])),
      new Map([[pending.id, 'revoked'], [unverified, 'expired']]));
    assert.deepEqual((await sharing.readProjectSharing('owner', id)).pending, []);
    assert.deepEqual(await sharing.readSentProjectInvitations('other-super'), []);

    const cancelled = await sharing.createProjectInvitation('owner', id, inviteInput('helper@example.test', 'editor'));
    await sharing.cancelProjectInvitation('owner', id, cancelled);
    assert.equal((await sharing.readSentProjectInvitations('owner')).find(item => item.id === cancelled)?.status, 'cancelled');
    assert.deepEqual((await sharing.readProjectSharing('owner', id)).pending, []);
    await assert.rejects(sharing.acceptProjectInvitation('helper', cancelled), { code: 'missing' });
    const collaboration = await sharing.createProjectInvitation('owner', id, inviteInput('helper@example.test', 'contributor'));
    assert.equal((await sharing.readProjectInvitations('helper'))[0].id, collaboration);
    assert.equal(await readableProject(id, 'helper'), null);
    const adminProps = { searchParams: Promise.resolve({ invite: collaboration }) };
    const adminTree = await adminInbox(adminProps);
    const [adminHeader] = findElements(adminTree, element => element.type === 'admin-invitations-header');
    assert.equal(adminHeader.props.count, 1);
    const [adminAcceptForm] = findElements(adminTree, element => element.type === 'form');
    const adminAcceptInput = new FormData();
    adminAcceptInput.set('invitation', cancelled);
    await assert.rejects(adminAcceptForm.props.action(adminAcceptInput), {
      destination: '/admin/projects/invitations?status=unavailable',
    });
    adminAcceptInput.set('invitation', collaboration);
    await assert.rejects(adminAcceptForm.props.action(adminAcceptInput), {
      destination: '/dashboard/scene?projectId=' + id,
    });
    await db.update(schema.projectShareInvitations).set({
      createdAt: sql`now() - interval '8 days'`,
      expiresAt: sql`now() - interval '1 day'`,
    }).where(eq(schema.projectShareInvitations.id, collaboration));
    const recipientInbox = await adminInbox(adminProps);
    assert.equal(findElements(recipientInbox, element => element.type === 'form' || element.props.role === 'alert').length, 0);
    assert.equal(findElements(recipientInbox, element => element.type === 'span' && element.props.children === 'Accepted').length, 1);
    assert.equal(findElements(recipientInbox, element => element.props.href === '/dashboard/scene?projectId=' + id).length, 1);
    assert.deepEqual(await sharing.readProjectInvitations('other-super'), []);
    const hasAccess = async (projectId, editorOnly) => (await db.select({ allowed: grantHelpers.hasProjectGrant('helper', editorOnly) })
      .from(project).where(eq(project.id, projectId)))[0].allowed;
    const collaborators = async (viewer, projectId = id) => (await db.select({
      count: grantHelpers.directCollaboratorCount(viewer),
    }).from(project).where(eq(project.id, projectId)))[0].count;
    assert.equal(await collaborators('owner'), 1);
    assert.equal(await collaborators('helper'), null);
    await db.update(User).set({ isActive: false }).where(eq(User.id, 'helper'));
    assert.equal(await collaborators('owner'), 0);
    await db.update(User).set({ isActive: true }).where(eq(User.id, 'helper'));
    assert.equal(await hasAccess(id, false), true);
    assert.equal(await hasAccess(id, true), false);
    assert.equal(await readableProject(otherProject.id, 'helper'), null);
    await sharing.changeProjectCollaborator('owner', id, 'helper', 'editor');
    assert.equal(await collaborators('owner'), 1);
    assert.equal(await hasAccess(id, true), true);
    await db.insert(schema.projectUserPermissions).values({ userId: 'helper', projectId: null, role: 'editor' });
    await sharing.changeProjectCollaborator('owner', id, 'helper', 'blocked');
    assert.equal(await collaborators('owner'), 0);
    assert.equal(await readableProject(id, 'helper'), null);
    assert.equal(await hasAccess(id, true), false);
    assert.equal(await hasAccess(otherProject.id, true), true);
    assert.equal(await collaborators('owner', otherProject.id), 0);
    assert.deepEqual(await sharing.readProjectInvitations('helper'), []);
    await assert.rejects(sharing.acceptProjectInvitation('helper', collaboration), { code: 'missing' });

    await db.delete(project).where(eq(project.id, id));
    assert.equal((await db.select().from(projectSupportSessions)).length, 3);
    assert.deepEqual(await db.select().from(schema.projectShareInvitations), []);
    console.log('PASS: Admin invitation routing, legacy deep links, staff and owner-invited Support Views, invitation acceptance, expiry, revocation, and Project grant scope.');
  } finally {
    await postgres.close();
  }
}

verify().catch(error => { console.error(error); process.exitCode = 1; });
