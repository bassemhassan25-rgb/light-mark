import test from 'node:test';
import assert from 'node:assert/strict';
import sites from '../src/sites-worker.mjs';
import { random, verify } from '../src/auth.mjs';
const env={SESSION_SECRET:random(48),ADMIN_OWNER_ID:'test-owner-id'};
test('companion keeps canonical website links and anonymous visitors out of admin',async()=>{
  const home=await sites.fetch(new Request('https://companion.test/?campaign=one'),env);assert.equal(home.status,302);assert.equal(home.headers.get('location'),'https://basmatdaw.com/?campaign=one');
  const login=await sites.fetch(new Request('https://companion.test/admin/'),env);assert.equal(login.status,303);assert.match(login.headers.get('location'),/\/signin-with-chatgpt\?return_to=/);
  const api=await sites.fetch(new Request('https://companion.test/admin/api/session'),env);assert.equal(api.status,403);
  const other=await sites.fetch(new Request('https://companion.test/admin/',{headers:{'oai-authenticated-user-id':'different-owner'}}),env);assert.equal(other.status,403);
});
test('only authenticated owner gets an HttpOnly CSRF-bound admin session',async()=>{
  const response=await sites.fetch(new Request('https://companion.test/admin/api/session',{headers:{'oai-authenticated-user-id':'test-owner-id'}}),env);assert.equal(response.status,200);assert.ok((await response.json()).csrf);const cookie=response.headers.get('set-cookie');assert.match(cookie,/HttpOnly/);assert.match(cookie,/Secure/);assert.ok(await verify(env,cookie.split(';')[0].slice('basmat_admin='.length),'admin'));
});
test('hosted admin uses a top-level platform sign-out link',async()=>{
  const response=await sites.fetch(new Request('https://companion.test/admin/',{headers:{'oai-authenticated-user-id':'test-owner-id'}}),env);assert.equal(response.status,200);assert.match(await response.text(),/href="\/signout-with-chatgpt\?return_to=%2F" target="_top"/);
});
