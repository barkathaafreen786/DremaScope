"""CPU-only Render inference service for the trained DermaScope checkpoint."""
from __future__ import annotations

import io
import math
import os
import time
import uuid
from pathlib import Path

import timm
import torch
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image, UnidentifiedImageError
from torchvision import transforms

CHECKPOINT_PATH = Path(__file__).with_name("dermascope_pad_ufes20_best.pt")
EXPECTED_CLASSES = ["ACK", "BCC", "MEL", "NEV", "SCC", "SEK"]
DESCRIPTIONS = {
    "ACK": "Actinic-keratosis-like",
    "BCC": "Basal-cell-carcinoma-like",
    "MEL": "Melanoma-like",
    "NEV": "Melanocytic-nevus-like",
    "SCC": "Squamous-cell-carcinoma-like",
    "SEK": "Seborrheic-keratosis-like",
}
MAX_IMAGE_BYTES = 4 * 1024 * 1024
DEVICE = torch.device("cpu")

app = FastAPI(
    title="DermaScope Clinical Model API",
    version="1.0.0",
    description="Academic skin-lesion screening experiment; not a diagnosis.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

model = None
checkpoint = None
inference_transform = None
load_error = None


def load_model() -> None:
    global model, checkpoint, inference_transform, load_error
    try:
        checkpoint = torch.load(CHECKPOINT_PATH, map_location=DEVICE, weights_only=False)
        required = {"model_state_dict", "classes", "image_size", "mean", "std", "model_version"}
        missing = required - checkpoint.keys()
        if missing:
            raise ValueError(f"Checkpoint missing keys: {sorted(missing)}")
        if list(checkpoint["classes"]) != EXPECTED_CLASSES:
            raise ValueError("Checkpoint class order does not match the training notebook")
        model = timm.create_model(
            "efficientnet_b0", pretrained=False,
            num_classes=len(EXPECTED_CLASSES), drop_rate=0.30,
        )
        model.load_state_dict(checkpoint["model_state_dict"], strict=True)
        model.to(DEVICE).eval()
        size = int(checkpoint["image_size"])
        inference_transform = transforms.Compose([
            transforms.Resize((size, size)),
            transforms.ToTensor(),
            transforms.Normalize(checkpoint["mean"], checkpoint["std"]),
        ])
        load_error = None
    except Exception as exc:
        model, checkpoint, inference_transform = None, None, None
        load_error = f"{type(exc).__name__}: {exc}"


load_model()


def require_authorization(authorization: str | None) -> None:
    expected = os.getenv("DERMASCOPE_MODEL_API_KEY", "").strip()
    if expected and authorization != f"Bearer {expected}":
        raise HTTPException(status_code=401, detail="Invalid or missing API key")


@app.get("/")
def root():
    return {
        "service": "DermaScope Clinical model API",
        "ready": model is not None,
        "health": "/health",
        "docs": "/docs",
        "notice": "Research prototype only; not for diagnosis or emergencies.",
    }


@app.get("/health")
def health():
    if model is None:
        raise HTTPException(status_code=503, detail={"status": "not_ready", "reason": load_error})
    return {
        "status": "ready",
        "modelVersion": checkpoint["model_version"],
        "datasetVersion": "PAD-UFES-20",
        "calibrationVersion": "uncalibrated",
        "device": "cpu",
        "validationMacroF1": checkpoint.get("validation_macro_f1"),
    }


@app.post("/v1/analyze")
async def analyze(
    request: Request,
    authorization: str | None = Header(default=None),
    x_request_id: str | None = Header(default=None),
    x_expected_model_version: str | None = Header(default=None),
):
    started = time.perf_counter()
    require_authorization(authorization)
    if model is None:
        raise HTTPException(status_code=503, detail={"decision": "abstain", "reason": load_error})
    if x_expected_model_version and x_expected_model_version != checkpoint["model_version"]:
        raise HTTPException(status_code=409, detail="Model version mismatch")
    content_type = request.headers.get("content-type", "").split(";", 1)[0].lower()
    if content_type not in {"image/jpeg", "image/png", "image/webp"}:
        raise HTTPException(status_code=415, detail="Send raw JPEG, PNG, or WebP image bytes")
    payload = await request.body()
    if not payload or len(payload) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image must be between 1 byte and 4 MB")
    try:
        image = Image.open(io.BytesIO(payload)).convert("RGB")
        image.load()
    except (UnidentifiedImageError, OSError) as exc:
        raise HTTPException(status_code=422, detail="Invalid image") from exc

    tensor = inference_transform(image).unsqueeze(0).to(DEVICE)
    with torch.inference_mode():
        probabilities = model(tensor).softmax(1)[0].cpu()
    order = torch.argsort(probabilities, descending=True).tolist()
    ranked = [
        {
            "label": DESCRIPTIONS[EXPECTED_CLASSES[index]],
            "code": EXPECTED_CLASSES[index],
            "probability": float(probabilities[index]),
        }
        for index in order
    ]
    confidence = float(probabilities[order[0]])
    entropy = float(
        -(probabilities * probabilities.clamp_min(1e-12).log()).sum()
        / math.log(len(EXPECTED_CLASSES))
    )
    abstained = confidence < 0.50 or entropy > 0.80
    return {
        "requestId": x_request_id or str(uuid.uuid4()),
        "decision": "abstain" if abstained else "predict",
        "reason": "low_confidence_or_high_entropy" if abstained else None,
        "mode": "focal-lesion",
        "model": {
            "version": checkpoint["model_version"],
            "datasetVersion": "PAD-UFES-20",
            "calibrationVersion": "uncalibrated",
        },
        "screening": ranked[:3],
        "uncertainty": {
            "entropy": entropy, "confidence": confidence, "abstained": abstained,
        },
        "triage": {"category": "dermatologist-review", "redFlags": []},
        "latencyMs": round((time.perf_counter() - started) * 1000),
        "message": "Research screening only—not a diagnosis. Seek dermatologist assessment for concerning lesions.",
    }
