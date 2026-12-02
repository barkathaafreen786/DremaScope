# Evaluation protocol

No metric belongs in the UI or report until it is measured on a locked, patient-exclusive test set.

- Segmentation: Dice, IoU, pixel sensitivity/specificity, Boundary F1, clear-face false affected area.
- Classification: macro-F1, balanced accuracy, class sensitivity/specificity/precision/NPV, PR-AUC and ROC-AUC where appropriate.
- Ordinal severity: mean absolute error and macro-F1.
- Reliability: calibration error, Brier score, reliability diagram, coverage-versus-risk.
- Safety: OOD AUROC, false positives on difficult negatives, abstention rate, failure examples.
- Fairness/generalization: skin tone, device, lighting, age/sex where ethically and lawfully available; external validation reported separately.
- Product: median/P95 latency, retake rate, clinician correction and agreement.

Use bootstrap confidence intervals at the patient level. Compare EfficientNet-B0 and ConvNeXt-Tiny on identical splits; compare image-only with image-plus-symptom fusion. Select the system using calibration, latency, size, and interpretability as well as accuracy.
