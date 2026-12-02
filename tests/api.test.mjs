import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import analyze from '../api/analyze.js';
import status from '../api/status.js';

function response() {
  return { code: 200, headers: {}, payload: null, setHeader(k,v){this.headers[k]=v}, status(code){this.code=code;return this}, json(value){this.payload=value;return this} };
}

function request({ consent='true', mode='focal-lesion', type='image/jpeg', width='800', height='600', bytes=Buffer.from('image') } = {}) {
  const req = Readable.from([bytes]); req.method = 'POST'; req.headers = { 'x-dermascope-consent':consent, 'x-dermascope-mode':mode, 'content-type':type, 'x-image-width':width, 'x-image-height':height };
  return req;
}

test('status exposes disabled analysis when weights are absent', () => {
  const res = response(); status({},res); assert.equal(res.code,200); assert.equal(res.payload.analysisEnabled,false);
});

test('analyze requires consent', async () => {
  const res=response(); await analyze(request({consent:'false'}),res); assert.equal(res.code,422); assert.equal(res.payload.gate,'consent');
});

test('analyze validates focal-lesion mode', async () => {
  const res=response(); await analyze(request({mode:'facial'}),res); assert.equal(res.code,422); assert.equal(res.payload.gate,'input mode');
});

test('analyze receives image and abstains when model is absent', async () => {
  const res=response(); await analyze(request(),res); assert.equal(res.code,503); assert.equal(res.payload.decision,'abstain');
});
