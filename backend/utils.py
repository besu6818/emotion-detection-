"""
Backend utilities for Facial Emotion Detection — Pro
Improvements over v1:
  - Multi-pass Haar detection (3 sensitivity levels)
  - CLAHE contrast enhancement before detection AND inference
  - Histogram equalisation fallback preprocessing
  - Detects ALL faces in the image, returns per-face results
  - Ensemble prediction: averages CLAHE + histogram-eq inputs
  - Graceful fallback: if no face found, runs on full image with a warning
"""

import os
import io
import numpy as np
import cv2
from PIL import Image
from tensorflow.keras.models import load_model

# ── Config ────────────────────────────────────────────────────────────────────
IMG_SIZE = 48

EMOTION_LABELS = ["Angry", "Disgust", "Fear", "Happy", "Neutral", "Sad", "Surprise"]

EMOTION_EMOJIS = {
    "Angry": "😡", "Disgust": "🤢", "Fear": "😨", "Happy": "😄",
    "Neutral": "😐", "Sad": "😢", "Surprise": "😲",
}

EMOTION_COLORS = {
    "Angry": "#EF4444", "Disgust": "#84CC16", "Fear": "#8B5CF6",
    "Happy": "#F59E0B", "Neutral": "#6B7280", "Sad": "#3B82F6",
    "Surprise": "#F97316",
}

# ── Singletons ────────────────────────────────────────────────────────────────
_model        = None
_face_cascade = None
_clahe        = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))


# ── Model loading ─────────────────────────────────────────────────────────────
def load_emotion_model():
    global _model
    if _model is not None:
        return _model
    paths = [
        os.path.join("model", "emotion_model.keras"),
        os.path.join("model", "emotion_model.h5"),
        os.path.join("..", "model", "emotion_model.keras"),
        os.path.join("..", "model", "emotion_model.h5"),
    ]
    for p in paths:
        if os.path.exists(p):
            print(f"[INFO] Loading model: {p}")
            _model = load_model(p)
            print("[INFO] Model ready.")
            return _model
    raise FileNotFoundError(
        "Model not found. Place emotion_model.keras / .h5 inside model/"
    )


def get_face_detector():
    global _face_cascade
    if _face_cascade is None:
        _face_cascade = cv2.CascadeClassifier(
            cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
        )
    return _face_cascade


# ── Image reading ─────────────────────────────────────────────────────────────
def read_image_file(file_bytes: bytes) -> np.ndarray:
    """Decode bytes → RGB numpy array."""
    try:
        img = Image.open(io.BytesIO(file_bytes))
        if img.mode != "RGB":
            img = img.convert("RGB")
        return np.array(img)
    except Exception as e:
        raise ValueError(f"Invalid image: {e}")


# ── Face detection ────────────────────────────────────────────────────────────
def detect_all_faces(image_rgb: np.ndarray):
    """
    Multi-pass Haar detection on a contrast-enhanced grayscale image.
    Returns list of (x, y, w, h) for every face found.
    Falls back to progressively more sensitive params until at least one
    face is found.
    """
    cascade = get_face_detector()
    gray    = cv2.cvtColor(image_rgb, cv2.COLOR_RGB2GRAY)

    # Equalise histogram globally first — helps with backlit / dark faces
    gray_eq = cv2.equalizeHist(gray)

    detection_passes = [
        dict(scaleFactor=1.1,  minNeighbors=5, minSize=(40, 40)),
        dict(scaleFactor=1.05, minNeighbors=3, minSize=(30, 30)),
        dict(scaleFactor=1.05, minNeighbors=2, minSize=(24, 24)),
    ]

    for params in detection_passes:
        faces = cascade.detectMultiScale(gray_eq, **params)
        if len(faces) > 0:
            return gray, faces.tolist()

    return gray, []


# ── Face preprocessing ────────────────────────────────────────────────────────
def _crop_and_resize(gray: np.ndarray, x: int, y: int, w: int, h: int) -> np.ndarray:
    """Crop face ROI with 10 % padding, resize to 48×48."""
    pad = int(min(w, h) * 0.10)
    H, W = gray.shape
    x1 = max(0, x - pad);  y1 = max(0, y - pad)
    x2 = min(W, x + w + pad); y2 = min(H, y + h + pad)
    roi = gray[y1:y2, x1:x2]
    return cv2.resize(roi, (IMG_SIZE, IMG_SIZE))


def preprocess_face_ensemble(gray: np.ndarray, x: int, y: int, w: int, h: int):
    """
    Returns two preprocessed inputs:
      1. CLAHE-enhanced  (better local contrast)
      2. Histogram-equalised (better global contrast)
    Averaging their predictions gives a more robust result.
    """
    roi = _crop_and_resize(gray, x, y, w, h)

    clahe_roi = _clahe.apply(roi)
    heq_roi   = cv2.equalizeHist(roi)

    inp_clahe = clahe_roi.astype("float32") / 255.0
    inp_heq   = heq_roi.astype("float32")  / 255.0

    return (
        inp_clahe.reshape(1, IMG_SIZE, IMG_SIZE, 1),
        inp_heq.reshape(1, IMG_SIZE, IMG_SIZE, 1),
    )


# ── Prediction ────────────────────────────────────────────────────────────────
def predict_single(face_input: np.ndarray) -> np.ndarray:
    return load_emotion_model().predict(face_input, verbose=0)[0]


def predict_face(gray: np.ndarray, x: int, y: int, w: int, h: int) -> dict:
    """Ensemble prediction for one face ROI."""
    inp_clahe, inp_heq = preprocess_face_ensemble(gray, x, y, w, h)
    probs = (predict_single(inp_clahe) + predict_single(inp_heq)) / 2.0

    idx        = int(np.argmax(probs))
    label      = EMOTION_LABELS[idx]
    confidence = float(np.max(probs)) * 100

    return {
        "emotion":       label,
        "emoji":         EMOTION_EMOJIS[label],
        "color":         EMOTION_COLORS[label],
        "confidence":    round(confidence, 2),
        "probabilities": {l: round(float(p), 4) for l, p in zip(EMOTION_LABELS, probs)},
        "face_coords":   {"x": int(x), "y": int(y), "w": int(w), "h": int(h)},
    }


# ── Full pipeline ─────────────────────────────────────────────────────────────
def process_image(file_bytes: bytes) -> dict:
    """
    Full pipeline: decode → detect faces → ensemble predict each face.

    Returns:
        {
          face_detected: bool,
          faces: [ { emotion, emoji, color, confidence, probabilities, face_coords }, ... ],
          # top-level fields mirror the primary (highest-confidence) face for
          # backwards compatibility with the existing frontend
          emotion, emoji, color, confidence, probabilities, face_coords,
          image_shape: { width, height },
          total_faces: int,
        }
    """
    image_rgb = read_image_file(file_bytes)
    gray, face_list = detect_all_faces(image_rgb)

    image_shape = {
        "width":  int(image_rgb.shape[1]),
        "height": int(image_rgb.shape[0]),
    }

    if not face_list:
        # Fallback: run on full image (centre-cropped to square)
        H, W = gray.shape
        side  = min(H, W)
        cy, cx = H // 2, W // 2
        x = cx - side // 2; y = cy - side // 2
        fallback = predict_face(gray, x, y, side, side)
        return {
            "face_detected": False,
            "total_faces":   0,
            "faces":         [],
            "image_shape":   image_shape,
            # top-level compat fields
            **{k: fallback[k] for k in
               ("emotion", "emoji", "color", "confidence", "probabilities")},
            "face_coords": None,
        }

    # Predict every face
    results = [predict_face(gray, x, y, w, h) for x, y, w, h in face_list]

    # Primary face = highest confidence
    primary = max(results, key=lambda r: r["confidence"])

    return {
        "face_detected": True,
        "total_faces":   len(results),
        "faces":         results,
        "image_shape":   image_shape,
        # top-level compat fields (primary face)
        "emotion":       primary["emotion"],
        "emoji":         primary["emoji"],
        "color":         primary["color"],
        "confidence":    primary["confidence"],
        "probabilities": primary["probabilities"],
        "face_coords":   primary["face_coords"],
    }
