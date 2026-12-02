import { randomUUID } from 'node:crypto';

export const config = { api: { bodyParser: false } };
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const DEFAULT_HF_SPACE = 'https://barkathaafreenj-dermascope-clinical-model.hf.space';
const DEFAULT_MODEL_VERSION = 'pad-ufes20-efficientnet-b0-1.0';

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

async function fetchChecked(url, options, gate) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(180_000) });
  if (!response.ok) {
    const detail = await response.text();
    throw Object.assign(new Error(`${gate} failed (${response.status}): ${detail.slice(0, 300)}`), { status: 502, gate });
  }
  return response;
}

async function callGradio(space, image, mimeType, requestId) {
  const base = space.replace(/\/$/, '');
  const form = new FormData();
  form.append('files', new Blob([image], { type: mimeType }), 'lesion.jpg');
  const uploadResponse = await fetchChecked(`${base}/gradio_api/upload`, { method: 'POST', body: form }, 'Hugging Face upload');
  const uploaded = await uploadResponse.json();
  const path = Array.isArray(uploaded) ? uploaded[0] : null;
  if (!path) throw Object.assign(new Error('Hugging Face did not return an uploaded file path.'), { status: 502, gate: 'Hugging Face upload' });

  const startResponse = await fetchChecked(`${base}/gradio_api/call/v2/predict`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ image: { path, meta: { _type: 'gradio.FileData' } } })
  }, 'Hugging Face prediction');
  const started = await startResponse.json();
  const eventId = started.event_id;
  if (!eventId) throw Object.assign(new Error('Hugging Face did not return a prediction event ID.'), { status: 502, gate: 'Hugging Face prediction' });

  const eventResponse = await fetchChecked(`${base}/gradio_api/call/predict/${eventId}`, { headers: { accept: 'text/event-stream' } }, 'Hugging Face result');
  const eventText = await eventResponse.text();
  const dataLines = eventText.split(/\r?\n/).filter((line) => line.startsWith('data: '));
  if (!dataLines.length) throw Object.assign(new Error('Hugging Face returned no prediction data.'), { status: 502, gate: 'Hugging Face result' });
  let output;
  for (const line of dataLines.reverse()) {
    try { output = JSON.parse(line.slice(6)); if (Array.isArray(output)) break; } catch { /* ignore non-JSON status events */ }
  }
  if (!Array.isArray(output)) throw Object.assign(new Error('Hugging Face returned an unexpected prediction format.'), { status: 502, gate: 'Hugging Face result' });
  const [labels, message = 'Research screening complete.'] = output;
  const screening = Array.isArray(labels?.confidences)
    ? labels.confidences.map((item) => ({ label: String(item.label), probability: Number(item.confidence) }))
    : [];
  const confidence = screening[0]?.probability ?? 0;
  const abstained = /abstain|uncertain/i.test(message) || confidence < 0.50;
  return {
    requestId,
    decision: abstained ? 'abstain' : 'predict',
    reason: abstained ? 'low_confidence' : null,
    mode: 'focal-lesion',
    model: { version: DEFAULT_MODEL_VERSION, datasetVersion: 'PAD-UFES-20', calibrationVersion: 'uncalibrated' },
    screening: screening.slice(0, 3),
    uncertainty: { confidence, abstained },
    message
  };
}

async function callRaw(endpoint, version, apiKey, image, mimeType, requestId, context) {
  const headers = {
    'content-type': mimeType,
    'x-request-id': requestId,
    'x-expected-model-version': version,
    'x-clinical-context': context
  };
  if (apiKey) headers.authorization = `Bearer ${apiKey}`;
  const response = await fetch(endpoint, { method: 'POST', headers, body: image, signal: AbortSignal.timeout(180_000) });
  const text = await response.text();
  let payload;
  try { payload = JSON.parse(text); } catch { throw Object.assign(new Error('Model service returned invalid JSON.'), { status: 502, gate: 'model response' }); }
  return { status: response.status, payload };
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  const requestId = randomUUID();
  if (request.method !== 'POST') return response.status(405).json({ title: 'Method not allowed', message: 'Use POST for analysis requests.', requestId });
  const invalid = validate(request);
  if (invalid) return response.status(422).json({ title: 'Safety gate blocked analysis', message: invalid[1], decision: 'blocked', gate: invalid[0], requestId });
  try {
    const image = await readBody(request);
    const configured = process.env.DERMASCOPE_MODEL_ENDPOINT;
    const version = process.env.DERMASCOPE_MODEL_VERSION || DEFAULT_MODEL_VERSION;
    const mimeType = String(header(request, 'content-type')).split(';')[0];
    if (configured?.includes('/v1/analyze')) {
      const raw = await callRaw(configured, version, process.env.DERMASCOPE_MODEL_API_KEY, image, mimeType, requestId, String(header(request, 'x-clinical-context') || ''));
      return response.status(raw.status).json({ ...raw.payload, requestId, expectedModelVersion: version });
    }
    const payload = await callGradio(configured || DEFAULT_HF_SPACE, image, mimeType, requestId);
    return response.status(200).json(payload);
  } catch (error) {
    console.error('DermaScope analysis failed', { requestId, message: error.message });
    return response.status(error.status || 502).json({ title: 'Analysis service unavailable', message: error.message || 'The model service could not be reached.', decision: 'abstain', gate: error.gate || 'model service', requestId });
  }
}
