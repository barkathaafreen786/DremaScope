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

test('status exposes the connected Hugging Face model', () => {
  const res = response(); status({},res); assert.equal(res.code,200); assert.equal(res.payload.analysisEnabled,true); assert.equal(res.payload.model.provider,'hugging-face-gradio');
});

test('analyze requires consent', async () => {
  const res=response(); await analyze(request({consent:'false'}),res); assert.equal(res.code,422); assert.equal(res.payload.gate,'consent');
});

test('analyze validates focal-lesion mode', async () => {
  const res=response(); await analyze(request({mode:'facial'}),res); assert.equal(res.code,422); assert.equal(res.payload.gate,'input mode');
});

test('analyze adapts the Hugging Face Gradio response', async () => {
  const originalFetch = global.fetch; let call = 0;
  global.fetch = async () => {
    call += 1;
    if (call === 1) return new Response(JSON.stringify(['/tmp/lesion.jpg']), { status: 200, headers: { 'content-type': 'application/json' } });
    if (call === 2) return new Response(JSON.stringify({ event_id: 'evt-1' }), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response('event: complete\ndata: [{"label":"Melanoma-like","confidences":[{"label":"Melanoma-like","confidence":0.81}]},"Research screening result"]\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  try {
    const res=response(); await analyze(request(),res); assert.equal(res.code,200); assert.equal(res.payload.decision,'predict'); assert.equal(res.payload.screening[0].label,'Melanoma-like');
  } finally { global.fetch = originalFetch; }
});
