import test from 'node:test';
import assert from 'node:assert/strict';
import analyze from '../api/analyze.js';
import status from '../api/status.js';

function mock(method = 'GET', body = null) {
  const req = { method, body };
  const res = { code: 200, headers: {}, payload: null, setHeader(k,v){this.headers[k]=v}, status(code){this.code=code;return this}, json(value){this.payload=value;return this} };
  return [req,res];
}

test('status exposes disabled analysis when weights are absent', () => {
  const [req,res] = mock(); status(req,res);
  assert.equal(res.code, 200); assert.equal(res.payload.analysisEnabled, false);
});

test('analyze requires consent', async () => {
  const [req,res] = mock('POST', { consent:false }); await analyze(req,res);
  assert.equal(res.code, 422); assert.equal(res.payload.gate, 'consent');
});

test('analyze abstains when model is absent', async () => {
  const [req,res] = mock('POST', { consent:true, mode:'facial', image:{ mimeType:'image/jpeg', bytes:1024, width:800, height:600 } }); await analyze(req,res);
  assert.equal(res.code, 503); assert.equal(res.payload.decision, 'abstain');
});
