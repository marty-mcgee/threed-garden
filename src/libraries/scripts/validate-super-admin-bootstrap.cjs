const assert=require('node:assert/strict');
const {bootstrap,parseArguments}=require('./bootstrap-super-admin.cjs');
const clone=value=>JSON.parse(JSON.stringify(value));
let rows,audits,failAudit,tail;
function reset(){rows=[{id:'a',email:'Admin@example.test',role:'admin',is_active:true,is_deleted:false,email_verified:'2026-12-14T00:00:00Z'},{id:'b',email:'member@example.test',role:'user',is_active:true,is_deleted:false,email_verified:'2026-12-14T00:00:00Z'}];audits=[];failAudit=false;tail=Promise.resolve();}
function client(){let before,release,readonly=false;return {async query(sql,params=[]){
 if(sql.startsWith('BEGIN')){readonly=sql.includes('READ ONLY');return {};}
 if(sql.includes('lock_timeout'))return {};
 if(sql.includes('pg_advisory_xact_lock')){const previous=tail;tail=new Promise(resolve=>release=resolve);await previous;before={rows:clone(rows),audits:clone(audits)};return {};}
 if(sql==='COMMIT'||sql==='ROLLBACK'){if(sql==='ROLLBACK'&&before){rows=before.rows;audits=before.audits;}release?.();return {};}
 if(sql.includes("WHERE role = 'super_admin'"))return {rows:rows.filter(row=>row.role==='super_admin')};
 if (sql.includes('WHERE lower(email) = $1 LIMIT 2')) {
  assert(readonly, 'Email lookup must run in a read-only transaction');
  return { rows: rows.filter(row => row.email.toLowerCase() === params[0]).slice(0, 2).map(row => ({ ...row })) };
 }
 if(sql.startsWith('SELECT id, role'))return {rows:rows.filter(row=>row.id===params[0]).map(row=>({...row}))};
 assert(!readonly,'Read-only mode must never write');
 if(sql.startsWith('UPDATE')){const row=rows.find(row=>row.id===params[1]);row.role=params[0];return {};}
 if(sql.startsWith('INSERT')){if(failAudit)throw Error('audit unavailable');audits.push(params);return {};}
 throw Error('Unexpected SQL: '+sql);
 }};}
(async()=>{
 assert.deepEqual(parseArguments(['--user-id','a']),{userId:'a',apply:false});
 assert.equal(parseArguments(['--user-id','a','--apply']).apply,true);
 for(const args of [[],['--apply'],['--user-id','a','--force'],['--user-id','']])assert.throws(()=>parseArguments(args));
 reset();await bootstrap(client(), { userId: 'a' });assert.equal(rows[0].role,'admin');assert.equal(audits.length,0);
 const emailLookup = parseArguments(['--email', ' ADMIN@example.test ']);
 assert.deepEqual(emailLookup, { email: 'admin@example.test', apply: false });
 assert.throws(() => parseArguments(['--email', 'admin@example.test', '--apply']));
 assert.throws(() => parseArguments(['--email', 'invalid']));
 assert.deepEqual(await bootstrap(client(), emailLookup), { applied: false, userId: 'a' });
 await assert.rejects(() => bootstrap(client(), { ...emailLookup, apply: true }), /reviewed User ID/);
 await assert.rejects(() => bootstrap(client(), { email: 'missing@example.test' }), /No User matches that email/);
 rows.push({ ...rows[0], id: 'legacy', email: 'ADMIN@example.test' });
 await assert.rejects(() => bootstrap(client(), emailLookup), /More than one User/);
 rows.pop();
 assert.equal(rows[0].role, 'admin');
 assert.equal(audits.length, 0);

 await assert.rejects(()=>bootstrap(client(), { userId: "missing", apply: true }),/No User/);
 rows[0].is_active=false;await assert.rejects(()=>bootstrap(client(), { userId: "a", apply: true }),/active/);rows[0].is_active=true;
 rows[0].is_deleted=true;await assert.rejects(()=>bootstrap(client(), { userId: "a", apply: true }),/deleted/);rows[0].is_deleted=false;
 rows[0].email_verified=null;await assert.rejects(() => bootstrap(client(), emailLookup), /verified email/);await assert.rejects(()=>bootstrap(client(), { userId: "a", apply: true }),/verified email/);rows[0].email_verified=rows[1].email_verified;
 rows[0].role=null;await assert.rejects(()=>bootstrap(client(), { userId: "a", apply: true }),/unrecognized/);rows[0].role='admin';
 failAudit=true;await assert.rejects(()=>bootstrap(client(), { userId: "a", apply: true }),/audit unavailable/);assert.equal(rows[0].role,'admin');assert.equal(audits.length,0);failAudit=false;
 const results=await Promise.allSettled([bootstrap(client(), { userId: "a", apply: true }),bootstrap(client(), { userId: "b", apply: true })]);assert.equal(results.filter(result=>result.status==='fulfilled').length,1);assert.equal(rows.filter(row=>row.role==='super_admin').length,1);assert.equal(audits.length,1);assert.deepEqual(audits[0],['a','admin','super_admin']);
 rows[0].is_active=false;await assert.rejects(()=>bootstrap(client(), { userId: "b", apply: true }),/already exists/);
 console.log('PASS bootstrap: explicit ID promotion, read-only email and ID lookup, duplicate-email rejection, existing active identity, unknown-role denial, serialized first promotion, repeat denial and atomic rollback (mock SQL).');
})().catch(error=>{console.error(error);process.exitCode=1});
