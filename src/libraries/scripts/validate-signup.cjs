// Offline: real contracts, service, routes and navigation; in-memory DB/HTTP adapters.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const orm = require('drizzle-orm');
const pg = require('drizzle-orm/pg-core');
function load(file, modules, globals = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  vm.runInNewContext(code, { exports, require: name => name === '@/libraries/auth/registration-policy' ? registrationPolicy : name === '@/libraries/utils/input-validation' ? require('../utils/input-validation.ts') : name in modules ? modules[name] : require(name), console, Request, Response, URL, ...globals });
  return exports;
}


// Exercise retained creation contracts with the pause explicitly lifted in this fixture.
const registrationPolicy = {
  ...load('src/libraries/auth/registration-policy.ts', {}),
  registrationEnabled: true,
  assertRegistrationEnabled() {},
};
const contract=load('src/libraries/auth/signup-contract.ts',{}, {TextEncoder});
const roles=load('src/libraries/config/user-roles.ts',{});
const schema=load('src/libraries/schema/auth/index.ts',{});
let rows=[],accounts=[],fail=false,queue=Promise.resolve();

function select(){return {from(){return {where(condition){
 const email=new pg.PgDialect().sqlToQuery(condition).params[0];
 return {limit:async()=>rows.filter(row=>row.email.toLowerCase()===email)};
}};}};}
function insert(table){return {values(value){
 if(table===schema.User)return {returning:async()=>{const row={...value,id:String(rows.length+1)};rows.push(row);return [{id:row.id}];}};
 if(fail)throw Error('private SQL error');accounts.push(value);return Promise.resolve();
}};}
const db={transaction(fn){
 const run=queue.then(async()=>{const before=JSON.parse(JSON.stringify({rows,accounts}));
 try{return await fn({execute:async()=>{},select,insert});}
 catch(error){rows=before.rows;accounts=before.accounts;throw error;}});
 queue=run.catch(()=>{});return run;
}};
const calls = [];
const service=load('src/libraries/auth/register.ts',{'server-only':{},bcryptjs:{default:{hash:async(password,cost)=>{calls.push('hash');assert.equal(cost,12);return 'hashed:'+password}}},'@/libraries/db/client':{db},'@/libraries/schema/auth':schema,'@/libraries/config/user-roles':roles,'./signup-contract':contract});
const config = {
  NODE_ENV: 'production',
  VERCEL: '1',
  TURNSTILE_SITE_KEY: 'test-site',
  TURNSTILE_SECRET_KEY: 'test-secret',
  TURNSTILE_HOSTNAME: 'example.test',
  UPSTASH_REDIS_REST_URL: 'https://redis.example.test',
  UPSTASH_REDIS_REST_TOKEN: 'test-token',
};
const env = { ...config };
const counters = new Map();
const tokens = new Set();
let redisDown = false;
async function fetchStub(url, init) {
  if (url === config.UPSTASH_REDIS_REST_URL) {
    assert.equal(init.headers.Authorization, 'Bearer test-token');
    assert.equal(init.redirect, 'error');
    if (redisDown) return new Response(null, { status: 503 });
    const [command, arg1, arg2, arg3, arg4, arg5] = JSON.parse(init.body);
    if (command === 'SET') {
      assert.match(arg1, /^threed:signup:challenge:[a-f0-9]{64}$/);
      assert.deepEqual([arg2, arg3, arg4, arg5], ['1', 'EX', '300', 'NX']);
      const claimed = tokens.has(arg1);
      tokens.add(arg1);
      calls.push('claim');
      return Response.json({ result: claimed ? null : 'OK' });
    }
    assert.equal(command, 'EVAL');
    assert.match(arg1, /INCR[\s\S]*EXPIRE[\s\S]*TTL/);
    assert.equal(arg2, '1');
    assert.match(arg3, /^threed:signup:(ip|email):[a-f0-9]{64}$/);
    calls.push(arg3.includes(':ip:') ? 'ip' : 'email');
    const count = (counters.get(arg3) ?? 0) + 1;
    counters.set(arg3, count);
    return Response.json({ result: count > Number(arg5) ? Number(arg4) : 0 });
  }
  assert.equal(url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify');
  const token = init.body.get('response');
  assert.equal(init.body.get('secret'), 'test-secret');
  assert.equal(init.redirect, 'error');
  calls.push('verify');
  if (token === 'outage') return new Response(null, { status: 502 });
  return Response.json({ success: token !== 'expired', action: token === 'wrong-action' ? 'login' : 'signup',
    hostname: token === 'wrong-host' ? 'other.example.test' : 'example.test' });
}
const protection=load('src/libraries/auth/signup-protection.ts', {'server-only':{},'./signup-contract':contract},
  { process:{env}, fetch:fetchStub, URLSearchParams, AbortSignal });
const route=load('src/app/api/auth/register/route.ts',{'@/libraries/auth/signup-contract':contract,'@/libraries/auth/register':service,
  '@/libraries/auth/signup-protection':protection, '@/libraries/auth/signup-email-verification':{getSignupEmailVerification:()=>({mode:'disabled'}),SignupCodeInvalid:class extends Error {}}},{Buffer});
const input={name:' New User ',email:'NEW@example.test',password:'safe-password'};
const request=(body,origin='https://example.test',ip='192.0.2.1',host='https://example.test')=>new Request(host+'/api/auth/register',{
  method:'POST',headers:{origin,'x-vercel-forwarded-for':ip,'x-forwarded-for':'ignored'},body:JSON.stringify(body)});
(async()=>{
 assert.equal((await route.POST(request(input,'https://evil.test'))).status,403);
 assert.equal((await route.POST(request(input,'https://other.example.test','192.0.2.1','https://other.example.test'))).status,503);
 assert.equal(calls.length,0);
 for(const bad of [{...input,role:'super_admin'},{...input,password:'short'},{...input,password:'x'.repeat(73)},{...input,name:' '},{...input,email:'bad'}])assert.equal((await route.POST(request(bad))).status,400);
 assert.equal((await route.POST(request({...input,name:'x'.repeat(5000)}))).status,413);assert.equal(rows.length,0);
 assert.equal((await route.POST(request(input))).status,403);
 for (const challengeToken of ['expired','wrong-action','wrong-host']) {
   assert.equal((await route.POST(request({...input,challengeToken}))).status,403);
 }
 assert.equal((await route.POST(request({...input,challengeToken:'outage'}))).status,503);
 redisDown = true;
 assert.equal((await route.POST(request({...input,challengeToken:'provider-down'}))).status,503);
 redisDown = false;
 assert(!calls.includes('hash'));
 assert(!calls.includes('email'));
 fail=true;assert.equal((await route.POST(request({...input,challengeToken:'db-failure'}))).status,503);assert.equal(rows.length,0);assert.equal(accounts.length,0);fail=false;
 assert.deepEqual(calls.slice(-5),['ip','verify','claim','email','hash']);
 const results=await Promise.all([route.POST(request({...input,challengeToken:'first'})),route.POST(request({...input,email:'new@example.test',challengeToken:'second'}))]);assert.deepEqual(results.map(r=>r.status),[201,409]);assert.equal(rows.length,1);assert.equal(rows[0].role,'user');assert.equal(rows[0].isActive,true);assert.equal(rows[0].email,'new@example.test');assert.equal(accounts[0].password,'hashed:safe-password');assert.equal(accounts[0].userId,rows[0].id);assert.equal(accounts[0].provider,'credentials');
 assert.deepEqual(await results[0].json(),{created:true});
 const replays = await Promise.all([
   route.POST(request({...input,email:'new-a@example.test',challengeToken:'same'},undefined,'192.0.2.2')),
   route.POST(request({...input,email:'new-b@example.test',challengeToken:'same'},undefined,'192.0.2.3')),
 ]);
 assert.deepEqual(replays.map(result => result.status).sort(), [201,403]);
 for (const index of [0,1]) {
   assert.equal((await route.POST(request({...input,challengeToken:'duplicate-'+index},undefined,'192.0.2.4'))).status,409);
 }
 const emailLimited = await route.POST(request({...input,challengeToken:'email-limit'},undefined,'192.0.2.5'));
 assert.equal(emailLimited.status,429);
 assert.equal(emailLimited.headers.get('retry-after'),'3600');
 for (let index=0;index<20;index++) assert.equal((await route.POST(request(input,undefined,'192.0.2.6'))).status,403);
 const ipLimited = await route.POST(request({...input,challengeToken:'ip-limit'},undefined,'192.0.2.6'));
 assert.equal(ipLimited.status,429);
 assert.equal(ipLimited.headers.get('retry-after'),'600');
 assert.equal(calls.at(-1),'ip');
 assert.equal(rows.length,2);
 assert.equal(protection.signupClientIp(new Headers({'x-forwarded-for':'192.0.2.1'})),'unattributed');
 assert.equal(protection.signupClientIp(new Headers({'x-vercel-forwarded-for':'192.0.2.1, 192.0.2.2'})),'unattributed');
 delete env.VERCEL;
 assert.equal(protection.signupClientIp(new Headers({'x-vercel-forwarded-for':'192.0.2.1'})),'unattributed');
 delete env.TURNSTILE_SECRET_KEY;
 assert.equal((await route.POST(request(input))).status,503);
 assert.equal((await route.POST(request(input,'http://localhost:4444','192.0.2.1','http://localhost:4444'))).status,503);
 for(const key of Object.keys(env)) delete env[key];
 env.NODE_ENV = 'development';
 assert.equal((await route.POST(request(input,'http://localhost:4444','192.0.2.1','http://localhost:4444'))).status,503);
 env.THREED_SIGNUP_ALLOW_UNPROTECTED_LOCAL = '1';
 assert.equal((await route.POST(request(input))).status,503);
 assert.equal((await route.POST(request({...input,email:'local@example.test'},'http://localhost:4444','192.0.2.1','http://localhost:4444'))).status,201);
 console.log('PASS signup: strict role-free input, origin/body bounds, Public User default, hash boundary, atomic rollback and duplicate case-insensitive registration (mock DB/hash).');
 console.log('PASS public signup protection: configuration, both quotas, Siteverify checks, concurrent replay rejection and loopback-only development opt-in (mock providers).');
})().catch(error=>{console.error(error);process.exitCode=1});
