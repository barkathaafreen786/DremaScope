# DermaScope Clinical

An uncertainty-aware, research-use dermatology screening prototype for Sai University CDS301. The repository implements a responsive capture/upload interface, explicit consent and input gates, a documented Vercel API, a safety-preserving model-readiness gate, tests, reference multi-task deep-learning code, evaluation requirements, system architecture, and commercialization documentation.

## Current safety state

Clinical analysis is intentionally disabled unless genuine validated weights and a governed inference service are configured. The app never substitutes redness rules, random values, or synthetic predictions. This is required by the product specification and prevents an attractive demo from becoming a false medical claim.

## Features

- Webcam capture and JPEG/PNG/WebP upload up to 10 MB
- Local preview and basic resolution/file validation
- Optional symptom and red-flag context
- `GET /api/status` readiness endpoint
- `POST /api/analyze` validation and abstention contract
- Responsive, accessible interface with explicit research positioning
- Reference EfficientNet-B0 multi-task model with attention decoder and ordinal severity head
- Dice + cross-entropy segmentation, ordinal, family, leaf, and consistency losses
- Patient-exclusive split utility and model-card template
- Architecture, evaluation, and Business Model Canvas documents

## Run locally

Prerequisite: Node.js 20+.

```bash
npm run dev
```

Open the displayed local URL. Run tests separately:

```bash
npm test
npm run check
```

## API contract

`GET /api/status` returns service and model readiness without exposing secrets.

`POST /api/analyze` accepts JSON metadata in this safe public prototype:

```json
{
  "consent": true,
  "mode": "facial",
  "image": { "mimeType": "image/jpeg", "bytes": 123456, "width": 1280, "height": 960 },
  "symptoms": { "duration": "1–4 weeks", "worsening": "on" }
}
```

When weights are absent, the endpoint returns HTTP 503 with `decision: "abstain"`. Image bytes are not uploaded in this deployment.

## Train a genuine model

1. Obtain lawfully licensed data and clinician-reviewed pixel masks.
2. Create a CSV manifest with `patient_id`, image/mask paths, severity, family, and leaf labels.
3. Create patient-exclusive splits with `training/split_manifest.py`.
4. Train and evaluate the architecture in `training/model.py` using the objective in `training/losses.py`.
5. Calibrate on validation data, freeze thresholds, evaluate once on the locked test set, and complete `training/model_card_template.md`.
6. Deploy an authenticated inference service with image encryption, retention controls, audit logs, and monitoring.
7. Configure `DERMASCOPE_MODEL_ENDPOINT`, `DERMASCOPE_MODEL_VERSION`, and a secret API key in Vercel. The public API intentionally requires additional secure-transport implementation before sending images.

## Deployment

The repository is Vercel-ready:

```bash
vercel
vercel --prod
```

For a production-grade clinical workflow, the frontend deployment and GPU inference service must be separately secured and validated. See `docs/ARCHITECTURE.md`.

The deployable Hugging Face Docker Space is in `huggingface-space/`. Upload the
real Colab checkpoint there as `best_model.pt`; without it, readiness fails closed
with HTTP 503. See `huggingface-space/README.md` for the endpoint and Vercel
environment configuration.

The exact private inference-service contract and required environment variables are documented in `docs/MODEL_API.md`.

## Submission map

| CDS301 requirement | Evidence in this repository |
|---|---|
| Problem and market | PRD plus Business Model Canvas |
| Model development | `training/`, model card, evaluation protocol |
| Frontend | `public/` responsive capture/upload workflow |
| Backend/integration | `api/` documented safety and analysis contract |
| Deployment/testing | `vercel.json`, automated tests, deployment instructions |
| Commercialization | `docs/BUSINESS_MODEL_CANVAS.md` |
| Architecture | `docs/ARCHITECTURE.md` |

## Important limitation

This repository is a complete software scaffold and deployable safety-first prototype, not evidence of a trained or clinically validated model. The assignment's live-prediction criterion cannot honestly be claimed until licensed data, training, a checkpoint, and locked-test evaluation are supplied.

## Licence

Source code is provided for academic evaluation. Dataset and pretrained-model licences remain separate and must be verified before use. Do not use this prototype for diagnosis, treatment, or emergency decisions.
