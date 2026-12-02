# Model inference API contract

The Vercel web API is the public safety gateway. The trained model should run in a separate private service with GPU/CPU resources appropriate to the selected checkpoint. Do not expose the model service directly to browsers.

## Required environment variables

| Variable | Example | Purpose |
|---|---|---|
| `DERMASCOPE_MODEL_ENDPOINT` | `https://model.example.com/v1/analyze` | Private HTTPS inference endpoint |
| `DERMASCOPE_MODEL_VERSION` | `facial-acne-1.0.0` | Auditable validated model version |
| `DERMASCOPE_MODEL_API_KEY` | secret value | Server-to-server authentication; never put this in frontend code |

These variables belong in Vercel Project Settings → Environment Variables and in a local `.env` file that is not committed.

## Model service endpoints

### `GET /health`

Response:

```json
{
  "status": "ready",
  "modelVersion": "facial-acne-1.0.0",
  "datasetVersion": "acne-reviewed-2026-01",
  "calibrationVersion": "temp-scale-1",
  "device": "cuda"
}
```

Return HTTP 503 until every required checkpoint has loaded successfully.

### `POST /v1/analyze`

The gateway sends the normalized JPEG as the raw request body (`Content-Type: image/jpeg`). It resizes the browser upload to a maximum dimension of 1,600 pixels and enforces a 4 MB payload limit because Vercel Functions cap request bodies at 4.5 MB.

Required request headers:

```text
Authorization: Bearer <DERMASCOPE_MODEL_API_KEY>
X-Request-ID: <uuid>
X-Expected-Model-Version: pad-ufes20-efficientnet-b0-1.0
X-Clinical-Context: <URL-encoded JSON symptoms>
```

Successful response:

```json
{
  "requestId": "uuid",
  "decision": "predict",
  "mode": "facial",
  "model": {
    "version": "facial-acne-1.0.0",
    "datasetVersion": "acne-reviewed-2026-01",
    "calibrationVersion": "temp-scale-1"
  },
  "quality": {
    "accepted": true,
    "scores": { "blur": 0.03, "exposure": 0.08, "pose": 0.06 },
    "reasons": []
  },
  "ood": { "accepted": true, "score": 0.09, "threshold": 0.32 },
  "segmentation": {
    "maskPngBase64": "<base64 PNG>",
    "affectedPercent": 4.8,
    "threshold": 0.54,
    "zones": { "forehead": 1.2, "leftCheek": 7.1, "rightCheek": 5.4, "nose": 2.0, "chin": 6.8 }
  },
  "severity": {
    "label": "mild",
    "probabilities": { "clear": 0.08, "mild": 0.71, "moderate": 0.18, "severe": 0.03 }
  },
  "screening": [
    { "label": "acne-like", "probability": 0.78 }
  ],
  "uncertainty": { "entropy": 0.42, "abstained": false },
  "triage": { "category": "routine-review", "redFlags": [] },
  "latencyMs": 482
}
```

Abstention response (also a successful safety outcome):

```json
{
  "requestId": "uuid",
  "decision": "abstain",
  "reason": "out_of_distribution",
  "message": "Unsupported or uncertain presentation—professional review required.",
  "model": { "version": "facial-acne-1.0.0" }
}
```

## What must exist before enabling the endpoint

1. YuNet weights and tested face-alignment preprocessing.
2. Valid-skin U-Net checkpoint.
3. Attention U-Net/multi-task checkpoint trained with genuine pixel masks.
4. Temperature-scaling parameters and frozen thresholds.
5. Model card with locked-test and external-validation results.
6. HTTPS, API authentication, rate limiting, payload-size limits, encrypted temporary storage, deletion policy, audit logging, and monitoring.
7. A deployment platform for Python inference, such as a GPU-capable container service. Vercel continues to host only the public UI and thin gateway.

Do not use an OpenAI, Gemini, or generic vision API as a substitute for the validated dermatology model. Those services may help with non-clinical text workflows, but they do not supply the required pixel masks, calibrated medical outputs, or validated checkpoint.
