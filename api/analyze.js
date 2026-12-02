import { randomUUID } from 'node:crypto';

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);

function validate(body) {
  if (!body?.consent) return ['consent', 'Explicit consent is required before analysis.'];
  if (body?.mode !== 'facial') return ['input mode', 'This endpoint accepts the facial-photograph mode only.'];
  if (!body?.image || !allowedTypes.has(body.image.mimeType)) return ['input', 'A valid JPEG, PNG, or WebP image is required.'];
  if (body.image.bytes > 10 * 1024 * 1024) return ['input', 'The image exceeds the 10 MB limit.'];
  if (body.image.width < 640 || body.image.height < 480) return ['quality', 'Use an image with at least 640 × 480 pixels.'];
  return null;
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  const requestId = randomUUID();
  if (request.method !== 'POST') return response.status(405).json({ title: 'Method not allowed', message: 'Use POST for analysis requests.', requestId });
  const invalid = validate(request.body);
  if (invalid) return response.status(422).json({ title: 'Safety gate blocked analysis', message: invalid[1], decision: 'blocked', gate: invalid[0], requestId });

  const endpoint = process.env.DERMASCOPE_MODEL_ENDPOINT;
  const version = process.env.DERMASCOPE_MODEL_VERSION;
  if (!endpoint || !version) {
    return response.status(503).json({
      title: 'Validated model weights are not configured',
      message: 'The interface and safety workflow are operational, but clinical analysis is disabled. Configure a validated model endpoint and version after locked-test-set evaluation. No heuristic or synthetic prediction was generated.',
      decision: 'abstain', gate: 'model readiness', requestId
    });
  }

  return response.status(501).json({
    title: 'Secure model transport not enabled in this academic deployment',
    message: 'A model endpoint is declared, but raw image transfer is intentionally disabled until encrypted upload, authentication, retention, and audit controls are configured.',
    decision: 'abstain', gate: 'secure transport', requestId, modelVersion: version
  });
}
