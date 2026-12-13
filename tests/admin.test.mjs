import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAdminService } from '../admin.mjs';

test('administrative access is granted only by a true response from the server', async () => {
  for (const value of [null, false, 'true', 1]) {
    const service = makeAdminService({ rpc: async () => ({data:value, error:null}) });
    assert.equal(await service.isAdmin(), false);
  }
  const service = makeAdminService({ rpc: async () => ({data:true,error:null}) });
  assert.equal(await service.isAdmin(), true);
});

test('authorization normalizes and validates input before asking the server', async () => {
  const calls = [];
  const service = makeAdminService({rpc: async (...args) => { calls.push(args); return {data:true,error:null}; }});
  await assert.rejects(service.authorizeStudent('A', 'wrong'), /nome/);
  await assert.rejects(service.authorizeStudent('Ana', 'wrong'), /e-mail/);
  assert.equal(calls.length, 0);
  await service.authorizeStudent('  Ana Silva  ', ' ANA@EXEMPLO.COM ');
  assert.deepEqual(calls, [['training_admin_authorize_student', {p_name:'Ana Silva',p_email:'ana@exemplo.com'}]]);
});

test('server errors and unexpected student data are surfaced', async () => {
  const failed = makeAdminService({rpc:async () => ({data:null,error:{message:'Acesso negado'}})});
  await assert.rejects(failed.students(), /Acesso negado/);
  const malformed = makeAdminService({rpc:async () => ({data:{},error:null})});
  await assert.rejects(malformed.students(), /carregar/);
});

