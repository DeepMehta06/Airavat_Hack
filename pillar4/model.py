import torch.nn as nn
from torchvision.models import MobileNet_V2_Weights, mobilenet_v2


NUM_CLASSES = 4


def create_model(num_classes: int = NUM_CLASSES, pretrained: bool = True) -> nn.Module:
    weights = MobileNet_V2_Weights.IMAGENET1K_V1 if pretrained else None
    model = mobilenet_v2(weights=weights)

    for param in model.features.parameters():
        param.requires_grad = False

    in_features = model.classifier[1].in_features
    model.classifier[1] = nn.Linear(in_features, num_classes)
    return model


def unfreeze_last_layers(model: nn.Module, num_layers: int = 2) -> None:
    if num_layers <= 0:
        return

    total_layers = len(model.features)
    start_idx = max(0, total_layers - num_layers)

    for idx in range(start_idx, total_layers):
        for param in model.features[idx].parameters():
            param.requires_grad = True
