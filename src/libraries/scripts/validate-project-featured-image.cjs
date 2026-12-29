const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const sharp = require('sharp');

function load(file, mocks = {}) {
  const output = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  const exports = {};
  new Function('exports', 'require', output.outputText)(exports, name => {
    assert(Object.hasOwn(mocks, name), name);
    return mocks[name];
  });
  return exports;
}

let user, failure, writes = 0, uploads = 0;
const deleted = [];
const url = 'https://example.public.blob.vercel-storage.com/new.jpg';
const project = {
  id: 'id',
  userId: 'userId',
  metadata: 'metadata',
};
const db = {
  select: () => ({
    from: () => ({
      where: scope => ({
        limit: () => scope.id === 12 && scope.userId === 'owner' ? [{ previous: '/old.jpg' }] : [],
      }),
    }),
  }),
  update: () => ({
    set: values => ({
      where: scope => ({
        returning() {
          assert.equal(scope.userId, 'owner');
          assert.equal(scope.id, 12);
          assert(scope.args.includes('/old.jpg'));
          assert(values.metadata.args.includes(JSON.stringify({ featured_image: url })));
          assert.deepEqual(Object.keys(values).sort(), ['metadata', 'updatedAt']);
          writes++;
          if (failure === 'database') throw Error();
          return failure === 'conflict' ? [] : [{ id: 12 }];
        },
      }),
    }),
  }),
};
const { POST } = load('src/app/api/project/featured-image/route.ts', {
  sharp,
  '@/libraries/auth': { auth: async () => ({ user: { id: user } }) },
  '@/libraries/db/client': { db },
  '@/libraries/schema/project': { project },
  '@/libraries/services/project/featured-image': load('src/libraries/services/project/featured-image.ts'),
  '@/libraries/services/threed/models/model-blob-paths': load('src/libraries/services/threed/models/model-blob-paths.ts'),
  'drizzle-orm': {
    sql: (_, ...args) => ({ args }),
    eq: (field, value) => ({ [field]: value }),
    and: (...items) => Object.assign({}, ...items),
  },
  '@vercel/blob': {
    put: async (path, bytes, options) => {
      uploads++;
      assert.match(path, /^threed\/users\/owner\/previews\/project-12--/);
      assert.equal(options.access, 'public');
      const info = await sharp(bytes).metadata();
      assert.equal(info.width, 1280);
      assert.equal(info.height, 720);
      if (failure === 'upload') throw Error();
      return { url };
    },
    del: async value => deleted.push(value),
  },
});

(async () => {
  const jpeg = await sharp({ create: { width: 1280, height: 720, channels: 3, background: 'navy' } }).jpeg().toBuffer();
  const send = async (body = jpeg) => (await POST(new Request('https://example.com/api/project/featured-image?id=12', {
    method: 'POST',
    headers: {
      'Content-Length': String(body.length),
      'Content-Type': 'image/jpeg',
    },
    body,
  }))).status;
  assert.equal(await send(), 401);
  user = 'editor';
  assert.equal(await send(), 404);
  user = 'owner';
  assert.equal(await send(Buffer.from('invalid')), 422);
  assert.equal(await send(Buffer.alloc(2097153)), 413);
  assert.equal(uploads, 0);
  failure = 'upload';
  assert.equal(await send(), 502);
  assert.equal(writes, 0);
  failure = 'conflict';
  assert.equal(await send(), 409);
  failure = 'database';
  assert.equal(await send(), 503);
  failure = null;
  assert.equal(await send(), 204);
  assert.equal(await send(await sharp(jpeg).resize(480, 600).toBuffer()), 422);
  assert.equal(await send(await sharp(jpeg).resize(1921, 400).toBuffer()), 422);
  assert.equal(writes, 3);
  assert.deepEqual(deleted, [url]);
  console.log('PASS Featured Image ownership, JPEG validation, Blob failures, conflict cleanup and metadata assignment (mock DB and Blob).');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
