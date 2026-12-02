import torch
import torch.nn.functional as F


def dice_loss(logits, targets, epsilon=1e-6):
    probabilities = logits.softmax(dim=1)
    one_hot = F.one_hot(targets.long(), logits.shape[1]).permute(0, 3, 1, 2).float()
    intersection = (probabilities * one_hot).sum((0, 2, 3))
    denominator = (probabilities + one_hot).sum((0, 2, 3))
    return 1 - ((2 * intersection + epsilon) / (denominator + epsilon)).mean()


def ordinal_targets(labels, classes):
    levels = torch.arange(classes - 1, device=labels.device).unsqueeze(0)
    return (labels.unsqueeze(1) > levels).float()


def multitask_loss(output, batch, weights):
    segmentation = dice_loss(output.mask_logits, batch["mask"]) + F.cross_entropy(output.mask_logits, batch["mask"].long())
    severity = F.binary_cross_entropy_with_logits(output.severity_logits, ordinal_targets(batch["severity"], output.severity_logits.shape[1] + 1))
    family = F.cross_entropy(output.family_logits, batch["family"].long())
    valid_leaf = batch["leaf"] >= 0
    leaf = F.cross_entropy(output.leaf_logits[valid_leaf], batch["leaf"][valid_leaf].long()) if valid_leaf.any() else output.leaf_logits.sum() * 0
    affected = output.mask_logits.softmax(1)[:, 1:].sum(1).mean((1, 2))
    clear_probability = output.family_logits.softmax(1)[:, 0]
    consistency = (clear_probability * affected).mean()
    total = weights["seg"]*segmentation + weights["severity"]*severity + weights["family"]*family + weights["leaf"]*leaf + weights["consistency"]*consistency
    return total, {"segmentation": segmentation.detach(), "severity": severity.detach(), "family": family.detach(), "leaf": leaf.detach(), "consistency": consistency.detach()}
