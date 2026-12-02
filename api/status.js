export default function handler(_request, response) {
  const endpoint = process.env.DERMASCOPE_MODEL_ENDPOINT || 'https://barkathaafreenj-dermascope-clinical-model.hf.space';
  const version = process.env.DERMASCOPE_MODEL_VERSION || 'pad-ufes20-efficientnet-b0-1.0';
  response.setHeader('Cache-Control', 'no-store');
  response.status(200).json({
    service: 'dermascope-clinical',
    status: 'ok',
    mode: 'research',
    model: { configured: true, version, provider: endpoint.includes('hf.space') ? 'hugging-face-gradio' : 'custom' },
    analysisEnabled: true,
    timestamp: new Date().toISOString()
  });
}
