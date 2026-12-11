import test from 'node:test';
import assert from 'node:assert/strict';
import { isMaxAdminLaunch, makeAdminStorage } from '../src/lib/max-admin-storage.ts';

const scoped = () => {
  const data = new Map();
  return { getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),data };
};
const local = (data=new Map()) => ({
  async getItem(k){ return {value:data.get(k)??null}; },
  async setItem(k,v){ data.set(k,v); return {status:'updated'}; },
  async removeItem(k){ data.delete(k);return {status:'removed'}; },
  data,
});
const admin='nedelko-secure-admin';

test('enable only for native MAX admin launch',()=>{
  let h='#WebAppData=sample&WebAppPlatform=ios';
  assert.equal(isMaxAdminLaunch({pathname:'/admin/prices',hash:h}),true);
  assert.equal(isMaxAdminLaunch({pathname:'/login',hash:h}),true);
  assert.equal(isMaxAdminLaunch({pathname:'/admin/prices',hash:h.replace('ios','web')}),false);
  assert.equal(isMaxAdminLaunch({pathname:'/admin',hash:'#telegram'}),false);
  assert.equal(isMaxAdminLaunch({pathname:'/',hash:h}),false);
});
test('new tab restores the native session; logout removes it',async()=>{
  let oldTab=scoped(), newTab=scoped(), native=local();
  let first=makeAdminStorage(oldTab,Promise.resolve(native));
  await first.setItem(admin,'initial');
  assert.equal(oldTab.getItem(admin),null);
  const reopened=makeAdminStorage(newTab,Promise.resolve(native));
  assert.equal(await reopened.getItem(admin),'initial');
  await reopened.setItem(admin,'refreshed');
  assert.equal(await makeAdminStorage(scoped(),Promise.resolve(native)).getItem(admin),'refreshed');
  await reopened.removeItem(admin);
  assert.equal(await makeAdminStorage(scoped(),Promise.resolve(native)).getItem(admin),null);
});
test('web only uses current tab',async()=>{
  const a=scoped(), first=makeAdminStorage(a,Promise.resolve(null));
  await first.setItem(admin,'token');
  assert.equal(a.getItem(admin),'token');
  assert.equal(await makeAdminStorage(scoped(),Promise.resolve(null)).getItem(admin),null);
});
test('failed bridge does not prevent sign-in in current tab',async()=>{
  const b=local();
  b.setItem=async()=>{throw new Error('test bridge unavailable');};
  const stor=scoped(), a=makeAdminStorage(stor,Promise.resolve(b));
  await a.setItem(admin,'token');
  assert.equal(await a.getItem(admin),'token');
  assert.equal(stor.getItem(admin),'token');
});
test('an unresponsive bridge does not block the user indefinitely',async()=>{
  const b=local();
  b.getItem=()=>new Promise(()=>{});
  const a=makeAdminStorage(scoped(),Promise.resolve(b),20);
  assert.equal(await a.getItem(admin),null);
});
