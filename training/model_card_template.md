# DermaScope model card

> Do not enable production analysis until every bracketed field is completed and reviewed.

## Identity

- Model version: [required]
- Dataset version: [required]
- Calibration version: [required]
- Preprocessing version: [required]
- Intended input mode: facial photograph

## Enabled outputs

- [ ] Valid facial-skin mask
- [ ] Acne-like affected-region mask
- [ ] Clear/minimal recognition
- [ ] Ordinal severity
- [ ] Acne-like screening
- [ ] Unknown/OOD rejection

## Data governance

- Dataset licences verified: [evidence]
- Patient-exclusive split verified: [evidence]
- Pixel masks clinician reviewed: [evidence]
- Label ontology approved by: [name/role/date]

## Locked test results

| Metric | Estimate | 95% CI | Target | Pass? |
|---|---:|---:|---:|---|
| Segmentation Dice | | | ≥ 0.70 | |
| Clear-face median false affected area | | | ≤ 1% | |
| Macro-F1 | | | ≥ 0.75 | |
| Expected calibration error | | | ≤ 0.10 | |
| OOD AUROC | | | predefined | |

## Thresholds

- Pixel threshold: [required]
- Screening threshold: [required]
- Abstention threshold: [required]
- OOD threshold: [required]

## Limitations and subgroup evaluation

[Document skin-tone, device, lighting, age/sex where lawful, external validation, failure modes, and prohibited uses.]
