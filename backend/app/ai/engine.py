from __future__ import annotations

import hashlib
import io
import time
from pathlib import Path
from typing import Any

from PIL import Image, ImageOps

MODEL_NAME = "SSDLite320_MobileNet_V3_Large"


class ObjectDetector:
    def __init__(self, confidence_threshold: float = 0.70) -> None:
        self.confidence_threshold = confidence_threshold
        self.model = None
        self.categories: dict[int, str] = {}

    def load(self) -> bool:
        try:
            import torch
            from torchvision.models.detection import ssdlite320_mobilenet_v3_large, SSDLite320_MobileNet_V3_Large_Weights

            weights = SSDLite320_MobileNet_V3_Large_Weights.DEFAULT
            self.model = ssdlite320_mobilenet_v3_large(weights=weights)
            self.model.eval()
            self.categories = weights.meta["categories"]
            return True
        except Exception as exc:
            print(f"AI model unavailable: {exc}")
            return False

    def hashes(self, raw: bytes) -> tuple[str, str]:
        sha256 = hashlib.sha256(raw).hexdigest()
        image = Image.open(io.BytesIO(raw)).convert("RGB")
        image = ImageOps.exif_transpose(image)
        image = image.resize((32, 32), Image.Resampling.BILINEAR)
        pixel_bytes = image.tobytes()
        normalized = hashlib.sha256(pixel_bytes).hexdigest()
        return sha256, normalized

    def detect(self, raw: bytes) -> dict[str, Any]:
        started = time.perf_counter()
        sha256, normalized = self.hashes(raw)
        if self.model is None:
            return {
                "status": "review",
                "reason": "AI model is not loaded",
                "detected_objects": [],
                "target_detected": False,
                "confidence": None,
                "sha256": sha256,
                "normalized_hash": normalized,
                "processing_ms": round((time.perf_counter() - started) * 1000, 1),
                "model": MODEL_NAME,
            }

        import torch
        import torchvision.transforms as transforms

        image = Image.open(io.BytesIO(raw)).convert("RGB")
        image = ImageOps.exif_transpose(image)
        tensor = transforms.functional.to_tensor(image)
        with torch.inference_mode():
            output = self.model([tensor])[0]

        detections = []
        for label, score, box in zip(output["labels"], output["scores"], output["boxes"]):
            index = int(label.item())
            confidence = float(score.item())
            if confidence >= max(0.50, self.confidence_threshold * 0.5):
                category = self.categories[index] if index < len(self.categories) else str(index)
                detections.append({
                    "category": category,
                    "confidence": confidence,
                    "box": [round(float(v.item()), 2) for v in box],
                })

        detections.sort(key=lambda item: item["confidence"], reverse=True)
        elapsed = round((time.perf_counter() - started) * 1000, 1)
        return {
            "status": "pending",
            "detected_objects": detections,
            "sha256": sha256,
            "normalized_hash": normalized,
            "processing_ms": elapsed,
            "model": MODEL_NAME,
        }
