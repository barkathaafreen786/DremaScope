# System architecture

```mermaid
flowchart LR
  U[Patient or clinician] --> W[Responsive web client]
  W --> Q[Client input validation]
  Q --> A[POST /api/analyze]
  A --> C{Consent and mode valid?}
  C -- no --> X[Block with correction]
  C -- yes --> R{Validated model configured?}
  R -- no --> Z[503 abstention - no result]
  R -- yes --> S[Secure model service]
  S --> Y[YuNet alignment]
  Y --> K[Valid-skin U-Net]
  K --> M[Multi-task encoder + Attention U-Net]
  M --> O[OOD, consistency, calibration gates]
  O --> P[Measurement, ranked screening, or abstention]
  P --> W
```

The current Vercel deployment implements the web client, request validation, readiness endpoint, and mandatory no-model abstention. Raw image transfer remains disabled until the separately deployed inference service has encryption, authenticated transport, audit logs, retention controls, and validated model weights.

## Deployment boundary

Vercel hosts the public frontend and thin safety API. GPU inference belongs in a separately governed service because model artefacts, CUDA runtimes, and protected medical-image processing are not appropriate for a basic serverless frontend deployment. The browser does not store images; object URLs are revoked when the user clears the session.
