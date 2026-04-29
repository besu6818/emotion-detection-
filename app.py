"""
Facial Emotion Detection — Desktop App
Fixes applied:
  - Predict ONLY on detected face ROI, never on full frame
  - Confidence threshold: < 50% → show "Uncertain" instead of a label
  - Majority-vote smoother over last 10 frames (replaces simple average)
  - Skip prediction frames to improve FPS (predict every N-th frame)
  - "No Face Detected" overlay when no face is in frame
  - CLAHE preprocessing for better detection in dark/backlit conditions
"""

import cv2
import numpy as np
import os
import time
import threading
from collections import deque, Counter
from tkinter import Tk, Label, Button, Frame, StringVar, font as tkfont
from PIL import Image, ImageTk

os.environ['TF_ENABLE_ONEDNN_OPTS'] = '0'
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '2'

# ── Constants ─────────────────────────────────────────────────────────────────
EMOTION_LABELS = ["Angry", "Disgust", "Fear", "Happy", "Neutral", "Sad", "Surprise"]

COLORS = {
    "Angry":    (0,   0,   239),
    "Disgust":  (22,  204, 132),
    "Fear":     (235, 91,  139),
    "Happy":    (11,  158, 245),
    "Neutral":  (128, 114, 107),
    "Sad":      (246, 130, 59),
    "Surprise": (22,  115, 249),
}

MODEL_PATHS = [
    os.path.join("model", "emotion_model.keras"),
    os.path.join("model", "emotion_model.h5"),
]

CONFIDENCE_THRESHOLD = 0.50   # below this → "Uncertain"
SMOOTH_WINDOW        = 10     # majority vote over last N predictions
PREDICT_EVERY        = 2      # run model every N-th frame (skip frames for FPS)

# ── OpenCV helpers ────────────────────────────────────────────────────────────
face_cascade = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
)
clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))


def load_model():
    from tensorflow.keras.models import load_model as keras_load
    for path in MODEL_PATHS:
        if os.path.exists(path):
            print(f"[INFO] Loading model: {path}")
            m = keras_load(path)
            print("[INFO] Model loaded.")
            return m
    raise FileNotFoundError("Model not found. Place emotion_model.keras in model/")


def detect_faces(gray_eq: np.ndarray):
    """Two-pass Haar — strict first, relaxed second. No 3rd pass (avoids false positives)."""
    for params in [
        dict(scaleFactor=1.1,  minNeighbors=5, minSize=(40, 40)),
        dict(scaleFactor=1.05, minNeighbors=3, minSize=(30, 30)),
    ]:
        faces = face_cascade.detectMultiScale(gray_eq, **params)
        if len(faces) > 0:
            return faces
    return []


def preprocess_face(gray: np.ndarray, x: int, y: int, w: int, h: int) -> np.ndarray:
    """Crop with 10 % padding → CLAHE → resize 48×48 → normalise."""
    pad = int(min(w, h) * 0.10)
    H, W = gray.shape
    x1, y1 = max(0, x - pad), max(0, y - pad)
    x2, y2 = min(W, x + w + pad), min(H, y + h + pad)
    roi = clahe.apply(gray[y1:y2, x1:x2])
    roi = cv2.resize(roi, (48, 48)) / 255.0
    return roi.reshape(1, 48, 48, 1)


# ── Majority-vote smoother ────────────────────────────────────────────────────
class MajorityVoteSmoother:
    """
    Stores the last N (label, confidence) predictions.
    Returns the most-voted label and the average confidence for that label.
    Much more stable than averaging raw softmax vectors.
    """
    def __init__(self, window: int = SMOOTH_WINDOW):
        self.history: deque = deque(maxlen=window)

    def update(self, label: str, confidence: float) -> tuple[str, float]:
        self.history.append((label, confidence))
        # Most common label in the window
        labels     = [h[0] for h in self.history]
        top_label  = Counter(labels).most_common(1)[0][0]
        # Average confidence only for frames that voted for the top label
        top_confs  = [h[1] for h in self.history if h[0] == top_label]
        avg_conf   = sum(top_confs) / len(top_confs)
        return top_label, avg_conf

    def clear(self):
        self.history.clear()


# ── Overlay drawing ───────────────────────────────────────────────────────────
def draw_face_overlay(frame: np.ndarray, x: int, y: int, w: int, h: int,
                      emotion: str, confidence: float, probs: np.ndarray,
                      uncertain: bool):
    color = COLORS.get(emotion, (128, 128, 128))

    # Bounding box — grey when uncertain
    box_color = (100, 100, 100) if uncertain else color
    cv2.rectangle(frame, (x, y), (x + w, y + h), box_color, 2)

    # Label pill
    display = f"Uncertain ({confidence:.0f}%)" if uncertain else f"{emotion}  {confidence:.0f}%"
    (tw, th), _ = cv2.getTextSize(display, cv2.FONT_HERSHEY_DUPLEX, 0.65, 1)
    cv2.rectangle(frame, (x, y - th - 14), (x + tw + 10, y), box_color, -1)
    cv2.putText(frame, display, (x + 5, y - 6),
                cv2.FONT_HERSHEY_DUPLEX, 0.65, (255, 255, 255), 1, cv2.LINE_AA)

    if uncertain:
        return   # don't draw bars for uncertain predictions

    # Confidence bar below box
    cv2.rectangle(frame, (x, y + h + 6), (x + w, y + h + 12), (50, 50, 50), -1)
    cv2.rectangle(frame, (x, y + h + 6),
                  (x + int(w * confidence / 100), y + h + 12), color, -1)

    # Mini probability bars to the right
    mx = x + w + 8
    if mx + 80 < frame.shape[1]:
        for i, (lbl, prob) in enumerate(zip(EMOTION_LABELS, probs)):
            my = y + i * 14
            if my + 10 > frame.shape[0]:
                break
            cv2.rectangle(frame, (mx, my), (mx + 70, my + 10), (40, 40, 40), -1)
            cv2.rectangle(frame, (mx, my), (mx + int(70 * prob), my + 10),
                          COLORS.get(lbl, (128, 128, 128)), -1)
            cv2.putText(frame, lbl[:3], (mx + 72, my + 9),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.32, (200, 200, 200), 1)


def draw_no_face(frame: np.ndarray):
    """Overlay shown when no face is detected."""
    h, w = frame.shape[:2]
    # Semi-transparent dark bar at bottom
    overlay = frame.copy()
    cv2.rectangle(overlay, (0, h - 40), (w, h), (0, 0, 0), -1)
    cv2.addWeighted(overlay, 0.55, frame, 0.45, 0, frame)
    cv2.putText(frame, "No Face Detected", (12, h - 14),
                cv2.FONT_HERSHEY_DUPLEX, 0.65, (80, 80, 255), 1, cv2.LINE_AA)


def draw_fps(frame: np.ndarray, fps: float):
    cv2.putText(frame, f"FPS: {fps:.1f}", (10, 22),
                cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 120), 2, cv2.LINE_AA)


# ── Main application ──────────────────────────────────────────────────────────
class EmotionApp:
    def __init__(self):
        self.root = Tk()
        self.root.title("Emotion Detection AI")
        self.root.configure(bg="#0f1520")
        self.root.resizable(True, True)

        title_font = tkfont.Font(family="Helvetica", size=14, weight="bold")
        btn_font   = tkfont.Font(size=11, weight="bold")

        header = Frame(self.root, bg="#0f1520")
        header.pack(fill="x", padx=12, pady=(10, 4))
        Label(header, text="🧠 Facial Emotion Detection",
              font=title_font, bg="#0f1520", fg="#e2e8f0").pack(side="left")
        self.status_var = StringVar(value="Stopped")
        Label(header, textvariable=self.status_var,
              font=tkfont.Font(size=10), bg="#0f1520", fg="#64748b").pack(side="right")

        self.video_label = Label(self.root, bg="#000000")
        self.video_label.pack(padx=12, pady=6)

        btn_frame = Frame(self.root, bg="#0f1520")
        btn_frame.pack(pady=(4, 12))
        self.start_btn = Button(btn_frame, text="▶  Start Camera", command=self.start,
                                bg="#4f46e5", fg="white", font=btn_font,
                                relief="flat", padx=16, pady=8, cursor="hand2")
        self.start_btn.pack(side="left", padx=6)
        self.stop_btn  = Button(btn_frame, text="■  Stop Camera", command=self.stop,
                                bg="#ef4444", fg="white", font=btn_font,
                                relief="flat", padx=16, pady=8, cursor="hand2",
                                state="disabled")
        self.stop_btn.pack(side="left", padx=6)

        # State
        self.cap              = None
        self.running          = False
        self._thread          = None
        self._frame_lock      = threading.Lock()
        self._latest_frame    = None
        self._fps_times       = deque(maxlen=30)
        self.model            = None
        self._smoother        = MajorityVoteSmoother()
        self._last_n_faces    = 0
        self._frame_counter   = 0          # for skip-frame logic
        self._last_probs      = None       # cached probs between predict frames
        self._last_label      = None
        self._last_conf       = 0.0

        self.root.protocol("WM_DELETE_WINDOW", self._on_close)
        self.root.mainloop()

    # ── Model loading ──────────────────────────────────────────────────────
    def _ensure_model(self):
        if self.model is not None:
            return True
        try:
            self.model = load_model()
            self._smoother.clear()
            self.root.after(0, lambda: self.status_var.set("Running"))
            return True
        except Exception as e:
            self.root.after(0, lambda: self.status_var.set(f"Model error: {e}"))
            return False

    # ── Capture thread ─────────────────────────────────────────────────────
    def _capture_loop(self):
        self._ensure_model()
        while self.running:
            ret, frame = self.cap.read()
            if not ret:
                time.sleep(0.01)
                continue
            processed = self._process_frame(frame)
            with self._frame_lock:
                self._latest_frame = processed

    def _process_frame(self, frame: np.ndarray) -> np.ndarray:
        # FPS counter
        self._fps_times.append(time.time())
        fps = 0.0
        if len(self._fps_times) >= 2:
            fps = (len(self._fps_times) - 1) / (
                self._fps_times[-1] - self._fps_times[0])

        gray    = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        gray_eq = cv2.equalizeHist(gray)
        faces   = detect_faces(gray_eq)

        if self.model is None:
            cv2.putText(frame, "Loading model…", (10, frame.shape[0] - 14),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.55, (80, 180, 255), 2, cv2.LINE_AA)
            draw_fps(frame, fps)
            return frame

        if len(faces) == 0:
            # ── No face: clear smoother, show overlay, hide results ────────
            self._smoother.clear()
            self._last_probs = None
            self._last_label = None
            draw_no_face(frame)
        else:
            self._frame_counter += 1
            # ── Only run the model every PREDICT_EVERY frames ──────────────
            if self._frame_counter % PREDICT_EVERY == 0 or self._last_probs is None:
                # Use the largest face
                x, y, w, h = max(faces, key=lambda f: f[2] * f[3])
                inp  = preprocess_face(gray, x, y, w, h)
                raw  = self.model.predict(inp, verbose=0)[0]
                idx  = int(np.argmax(raw))
                conf = float(np.max(raw))

                # Only update smoother if confidence meets threshold
                if conf >= CONFIDENCE_THRESHOLD:
                    label, smoothed_conf = self._smoother.update(
                        EMOTION_LABELS[idx], conf * 100)
                    self._last_label = label
                    self._last_conf  = smoothed_conf
                    self._last_probs = raw
                else:
                    # Low confidence — still update smoother with raw label
                    # but mark as uncertain for display
                    self._smoother.update(EMOTION_LABELS[idx], conf * 100)
                    self._last_label = EMOTION_LABELS[idx]
                    self._last_conf  = conf * 100
                    self._last_probs = raw

            # ── Draw overlay for every detected face ───────────────────────
            for (x, y, w, h) in faces:
                if self._last_label is not None and self._last_probs is not None:
                    uncertain = self._last_conf < CONFIDENCE_THRESHOLD * 100
                    draw_face_overlay(frame, x, y, w, h,
                                      self._last_label, self._last_conf,
                                      self._last_probs, uncertain)
                else:
                    # Waiting for first prediction
                    cv2.rectangle(frame, (x, y), (x + w, y + h), (80, 80, 80), 2)

        draw_fps(frame, fps)
        return frame

    # ── UI refresh ─────────────────────────────────────────────────────────
    def _update_ui(self):
        if not self.running:
            return
        with self._frame_lock:
            frame = self._latest_frame
        if frame is not None:
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            img = ImageTk.PhotoImage(Image.fromarray(rgb))
            self.video_label.imgtk = img
            self.video_label.configure(image=img)
        self.root.after(15, self._update_ui)

    # ── Controls ───────────────────────────────────────────────────────────
    def start(self):
        self.cap = cv2.VideoCapture(0)
        if not self.cap.isOpened():
            self.status_var.set("Error: cannot open camera")
            return
        self.cap.set(cv2.CAP_PROP_FRAME_WIDTH,  640)
        self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        # Reduce internal buffer to 1 frame — minimises latency
        self.cap.set(cv2.CAP_PROP_BUFFERSIZE, 1)

        self.running = True
        self._frame_counter = 0
        self._smoother.clear()
        self.status_var.set("Loading model…")
        self.start_btn.config(state="disabled")
        self.stop_btn.config(state="normal")

        self._thread = threading.Thread(target=self._capture_loop, daemon=True)
        self._thread.start()
        self._update_ui()

    def stop(self):
        self.running = False
        if self._thread:
            self._thread.join(timeout=1.5)
        if self.cap:
            self.cap.release()
            self.cap = None
        self.video_label.configure(image="")
        self.status_var.set("Stopped")
        self.start_btn.config(state="normal")
        self.stop_btn.config(state="disabled")

    def _on_close(self):
        self.running = False
        if self.cap:
            self.cap.release()
        self.root.destroy()


if __name__ == "__main__":
    EmotionApp()
