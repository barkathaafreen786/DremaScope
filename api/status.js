export default function handler(_request, response) {
  const modelConfigured = Boolean(process.env.DERMASCOPE_MODEL_ENDPOINT && process.env.DERMASCOPE_MODEL_VERSION);
  response.setHeader('Cache-Control', 'no-store');
  response.status(200).json({
    service: 'dermascope-clinical',
    status: 'ok',
    mode: 'research',
    model: { configured: modelConfigured, version: process.env.DERMASCOPE_MODEL_VERSION || null },
    analysisEnabled: modelConfigured,
    timestamp: new Date().toISOString()
  });
}
