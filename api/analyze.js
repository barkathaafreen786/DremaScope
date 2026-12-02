import { randomUUID } from 'node:crypto';

export const config = { api: { bodyParser: false } };
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BODY_BYTES = 4 * 1024 * 1024;

async function readBody(request) {
  const chunks = []; let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error('Image exceeds the 4 MB gateway limit.'), { status: 413, gate: 'input' });
    chunks.push(chunk);
  }
  if (!size) throw Object.assign(new Error('No image bytes were received.'), { status: 422, gate: 'input' });
  return Buffer.concat(chunks);
}

function header(request, name) {
  const value = request.headers?.[name] ?? request.headers?.[name.toLowerCase()];
  return Array.isArray(value) ? value[0] : value;
}

function validate(request) {
  if (header(request, 'x-dermascope-consent') !== 'true') return ['consent', 'Explicit consent is required before analysis.'];
  if (header(request, 'x-dermascope-mode') !== 'focal-lesion') return ['input mode', 'This model gateway accepts close-up focal-lesion images only.'];
  const type = String(header(request, 'content-type') || '').split(';')[0];
  if (!allowedTypes.has(type)) return ['input', 'A valid JPEG, PNG, or WebP image is required.'];
  const width = Number(header(request, 'x-image-width')); const height = Number(header(request, 'x-image-height'));
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 224 || height < 224) return ['quality', 'Use a close-up image with at least 224 × 224 pixels.'];
  return null;
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  const requestId = randomUUID();
  if (request.method !== 'POST') return response.status(405).json({ title: 'Method not allowed', message: 'Use POST for analysis requests.', requestId });
  const invalid = validate(request);
  if (invalid) return response.status(422).json({ title: 'Safety gate blocked analysis', message: invalid[1], decision: 'blocked', gate: invalid[0], requestId });
  try {
    const image = await readBody(request);
    const endpoint = process.env.DERMASCOPE_MODEL_ENDPOINT;
    const version = process.env.DERMASCOPE_MODEL_VERSION;
    const apiKey = process.env.DERMASCOPE_MODEL_API_KEY;
    if (!endpoint || !version || !apiKey) {
      return response.status(503).json({ title: 'Validated model service is not configured', message: 'Frontend-to-backend image transfer is connected, but inference remains disabled until the trained checkpoint is deployed and all model environment variables are configured.', decision: 'abstain', gate: 'model readiness', requestId });
    }
    const modelResponse = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': String(header(request, 'content-type')).split(';')[0],
        'authorization': `Bearer ${apiKey}`,
        'x-request-id': requestId,
        'x-expected-model-version': version,
        'x-clinical-context': String(header(request, 'x-clinical-context') || '')
      },
      body: image,
      signal: AbortSignal.timeout(60_000)
    });
    const text = await modelResponse.text();
    let payload;
    try { payload = JSON.parse(text); } catch { throw Object.assign(new Error('Model service returned invalid JSON.'), { status: 502, gate: 'model response' }); }
    return response.status(modelResponse.status).json({ ...payload, requestId, expectedModelVersion: version });
  } catch (error) {
    console.error('DermaScope analysis failed', { requestId, message: error.message });
    return response.status(error.status || 502).json({ title: 'Analysis service unavailable', message: error.message || 'The model service could not be reached.', decision: 'abstain', gate: error.gate || 'model service', requestId });
  }
}
