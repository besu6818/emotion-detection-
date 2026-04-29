"""
Backend utilities for Facial Emotion Detection
- Multi-pass Haar detection (2 sensitivity levels — removed the over-sensitive 3rd pass)
- CLAHE + histogram-equalisation ensemble preprocessing
- Detects ALL faces, returns per-face results
- NO fallback prediction on the full frame — if no face is found, returns face_detected=False
  with a clear message instead of predicting on background noise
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
    Two-pass Haar detection on a histogram-equalised grayscale image.

    Pass 1 — strict  (scaleFactor=1.1, minNeighbors=5): high precision, low false positives
    Pass 2 — relaxed (scaleFactor=1.05, minNeighbors=3): catches smaller / darker faces

    The old 3rd pass (minNeighbors=2) was removed — it caused false detections on
    background objects, walls, and random patterns.

    Returns: (gray_image, list_of_(x,y,w,h))
    """
    cascade = get_face_detector()
    gray    = cv2.cvtColor(image_rgb, cv2.COLOR_RGB2GRAY)
    gray_eq = cv2.equalizeHist(gray)   # global contrast boost before detection

    for params in [
        dict(scaleFactor=1.1,  minNeighbors=5, minSize=(40, 40)),   # strict
        dict(scaleFactor=1.05, minNeighbors=3, minSize=(30, 30)),   # relaxed
    ]:
        faces = cascade.detectMultiScale(gray_eq, **params)
        if len(faces) > 0:
            return gray, faces.tolist()

    return gray, []   # no face found — caller must handle this cleanly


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
    Two preprocessed inputs from the same face ROI:
      1. CLAHE-enhanced  — better local contrast
      2. Histogram-equalised — better global contrast
    Averaging their softmax outputs gives a more robust prediction.
    """
    roi       = _crop_and_resize(gray, x, y, w, h)
    clahe_roi = _clahe.apply(roi)
    heq_roi   = cv2.equalizeHist(roi)
    return (
        clahe_roi.astype("float32").reshape(1, IMG_SIZE, IMG_SIZE, 1) / 255.0,
        heq_roi.astype("float32").reshape(1, IMG_SIZE, IMG_SIZE, 1)   / 255.0,
    )


# ── Prediction ────────────────────────────────────────────────────────────────
def predict_single(face_input: np.ndarray) -> np.ndarray:
    return load_emotion_model().predict(face_input, verbose=0)[0]


def predict_face(gray: np.ndarray, x: int, y: int, w: int, h: int) -> dict:
    """Ensemble prediction for one detected face ROI."""
    inp_clahe, inp_heq = preprocess_face_ensemble(gray, x, y, w, h)
    probs = (predict_single(inp_clahe) + predict_single(inp_heq)) / 2.0

    idx        = int(np.argmax(probs))
    label      = EMOTION_LABELS[idx]
    confidence = float(np.max(probs)) * 100
    uncertain  = float(np.max(probs)) < CONFIDENCE_THRESHOLD

    return {
        "emotion":       "Uncertain" if uncertain else label,
        "raw_emotion":   label,                          # always the top label
        "emoji":         EMOTION_EMOJIS.get(label, "🎭"),
        "color":         EMOTION_COLORS.get(label, "#6B7280"),
        "confidence":    round(confidence, 2),
        "uncertain":     uncertain,
        "probabilities": {l: round(float(p), 4) for l, p in zip(EMOTION_LABELS, probs)},
        "face_coords":   {"x": int(x), "y": int(y), "w": int(w), "h": int(h)},
    }


# ── No-face response ──────────────────────────────────────────────────────────
CONFIDENCE_THRESHOLD = 0.50   # below this → mark as uncertain / low confidence


def _no_face_response(image_shape: dict) -> dict:
    """
    Returned when no face is detected.
    Does NOT run prediction — avoids assigning emotions to background noise.
    The frontend already shows a warning banner when face_detected=False.
    """
    neutral_probs = {l: round(1 / len(EMOTION_LABELS), 4) for l in EMOTION_LABELS}
    return {
        "face_detected": False,
        "total_faces":   0,
        "faces":         [],
        "image_shape":   image_shape,
        # Neutral placeholder — clearly marked as unreliable
        "emotion":       "Neutral",
        "emoji":         EMOTION_EMOJIS["Neutral"],
        "color":         EMOTION_COLORS["Neutral"],
        "confidence":    0.0,          # 0 % signals "don't trust this"
        "probabilities": neutral_probs,
        "face_coords":   None,
        "message":       "No face detected. Please ensure your face is clearly visible.",
    }


# ── Full pipeline ─────────────────────────────────────────────────────────────
def process_image(file_bytes: bytes) -> dict:
    """
    Full pipeline: decode → detect faces → ensemble predict each face.

    If no face is detected, returns face_detected=False with confidence=0
    instead of predicting on the full frame.
    """
    image_rgb = read_image_file(file_bytes)
    gray, face_list = detect_all_faces(image_rgb)

    image_shape = {
        "width":  int(image_rgb.shape[1]),
        "height": int(image_rgb.shape[0]),
    }

    # ── No face found — return clean "no face" response ───────────────────────
    if not face_list:
        return _no_face_response(image_shape)

    # ── Predict every detected face ───────────────────────────────────────────
    results = [predict_face(gray, x, y, w, h) for x, y, w, h in face_list]

    # Primary face = highest confidence
    primary = max(results, key=lambda r: r["confidence"])

    return {
        "face_detected": True,
        "total_faces":   len(results),
        "faces":         results,
        "image_shape":   image_shape,
        # Top-level fields mirror the primary face (backwards compat)
        "emotion":       primary["emotion"],
        "emoji":         primary["emoji"],
        "color":         primary["color"],
        "confidence":    primary["confidence"],
        "probabilities": primary["probabilities"],
        "face_coords":   primary["face_coords"],
    }
