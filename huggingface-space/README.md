---
title: DermaScope Clinical Model API
emoji: 🔬
colorFrom: green
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
license: mit
---

# DermaScope Clinical — Hugging Face model service

Research-only EfficientNet-B0 inference service for the PAD-UFES-20 six-class
skin-lesion experiment. This service is not a diagnosis or a medical device.

## Required checkpoint

Upload the genuine Colab output as `best_model.pt` in this Space. The service
returns HTTP 503 until that checkpoint is present and passes validation.

## Endpoints

- `GET /health` — readiness and model metadata
- `POST /v1/analyze` — raw JPEG/PNG/WebP bytes; optional Bearer token
- `GET /docs` — interactive OpenAPI documentation

Set the optional Space secret `DERMASCOPE_MODEL_API_KEY` and use the same value
in the Vercel environment. Set `DERMASCOPE_MODEL_ENDPOINT` in Vercel to:

`https://YOUR-HF-USERNAME-YOUR-SPACE.hf.space/v1/analyze`

