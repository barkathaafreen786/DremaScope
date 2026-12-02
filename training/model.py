"""Reference multi-task network. Train only with licensed, clinician-reviewed data."""
from dataclasses import dataclass
import torch
from torch import nn
import torch.nn.functional as F

try:
    import timm
except ImportError as exc:
    raise RuntimeError("Install training/requirements.txt before importing the model") from exc


@dataclass
class DermaOutput:
    mask_logits: torch.Tensor
    severity_logits: torch.Tensor
    family_logits: torch.Tensor
    leaf_logits: torch.Tensor
    embedding: torch.Tensor


class AttentionGate(nn.Module):
    def __init__(self, channels: int):
        super().__init__()
        self.score = nn.Sequential(nn.Conv2d(channels, channels // 2, 1), nn.ReLU(), nn.Conv2d(channels // 2, 1, 1), nn.Sigmoid())

    def forward(self, x):
        return x * self.score(x)


class SegmentationDecoder(nn.Module):
    def __init__(self, in_channels: int, classes: int):
        super().__init__()
        widths = [256, 128, 64, 32]
        blocks = []
        current = in_channels
        for width in widths:
            blocks += [nn.Conv2d(current, width, 3, padding=1), nn.BatchNorm2d(width), nn.GELU(), AttentionGate(width), nn.Upsample(scale_factor=2, mode="bilinear", align_corners=False)]
            current = width
        self.body = nn.Sequential(*blocks)
        self.head = nn.Conv2d(current, classes, 1)

    def forward(self, features, output_size):
        return F.interpolate(self.head(self.body(features)), size=output_size, mode="bilinear", align_corners=False)


class DermaScopeMultiTask(nn.Module):
    def __init__(self, encoder="efficientnet_b0", mask_classes=2, severity_classes=4, family_classes=3, leaf_classes=3):
        super().__init__()
        self.encoder = timm.create_model(encoder, pretrained=True, features_only=True, out_indices=(-1,))
        channels = self.encoder.feature_info.channels()[-1]
        self.decoder = SegmentationDecoder(channels, mask_classes)
        self.pool = nn.AdaptiveAvgPool2d(1)
        self.dropout = nn.Dropout(.25)
        self.severity = nn.Linear(channels, severity_classes - 1)  # CORAL cumulative logits
        self.family = nn.Linear(channels, family_classes)
        self.leaf = nn.Linear(channels, leaf_classes)

    def forward(self, image):
        feature = self.encoder(image)[-1]
        embedding = self.dropout(self.pool(feature).flatten(1))
        return DermaOutput(
            mask_logits=self.decoder(feature, image.shape[-2:]),
            severity_logits=self.severity(embedding),
            family_logits=self.family(embedding),
            leaf_logits=self.leaf(embedding),
            embedding=embedding,
        )
