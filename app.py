"""
Professional Emotion Detection Desktop App
- CLAHE contrast enhancement for dark/backlit faces
- Multi-parameter Haar cascade detection
- Temporal smoothing to eliminate prediction flickering
- Per-face confidence bar overlay
- FPS counter
- Threaded capture to keep UI responsive
"""

import cv2
import numpy as np
import os
import time
import threading
from collections import deque
from tkinter import Tk, Label, Button, Frame, StringVar, font as tkfont
from PIL import Image, ImageTk
from tensorflow.keras.models import load_model

# ── Model ─────────────────────────────────────────────────────────────────────
def _load_model():
    for path in ["model/emotion_model.keras", "model/emotion_model.h5",
                 "../model/emotion_model.keras", "../model/emotion_model.h5"]:
        if os.path.exists(path):
            print(f"[INFO] Loading model: {path}")
            return load_model(path)
    raise FileNotFoundError("Model not found. Place emotion_model.keras in model/")

model = _load_model()

EMOTION_LABELS = ["Angry", "Disgust", "Fear", "Happy", "Neutral", "Sad", "Surprise"]
EMOTION_EMOJIS = {"Angry":"😡","Disgust":"🤢","Fear":"😨","Happy":"😄",
                  "Neutral":"😐","Sad":"😢","Surprise":"😲"}

# BGR colors for OpenCV drawing
COLORS = {
    "Angry":    (0,   0,   239),
    "Disgust":  (22,  204, 132),
    "Fear":     (235, 91,  139),
    "Happy":    (11,  158, 245),
    "Neutral":  (128, 114, 107),
    "Sad":      (246, 130, 59),
    "Surprise": (22,  115, 249),
}

# ── Face detector ─────────────────────────────────────────────────────────────
face_cascade = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
)

# CLAHE for contrast enhancement (helps with dark/backlit faces)
clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))


# ── Per-face prediction smoother ──────────────────────────────────────────────
class FaceSmoother:
    """Keeps a rolling window of predictions per face slot and averages them."""
    def __init__(self, window=8):
        self.window = window
        self.history: deque = deque(maxlen=window)

    def update(self, probs: np.ndarray) -> np.ndarray:
        self.history.append(probs)
        return np.mean(self.history, axis=0)


# One smoother per tracked face (simple slot-based, resets when face count changes)
_smoothers: list[FaceSmoother] = []
_last_face_count = 0


def get_smoothers(n: int) -> list[FaceSmoother]:
    global _smoothers, _last_face_count
    if n != _last_face_count:
        _smoothers = [FaceSmoother() for _ in range(n)]
        _last_face_count = n
    return _smoothers


# ── Detection & prediction ────────────────────────────────────────────────────
def detect_faces(gray: np.ndarray):
    """
    Multi-pass Haar detection: tries progressively more sensitive params
    so faces are found even in challenging lighting.
    """
    params = [
        dict(scaleFactor=1.1, minNeighbors=5, minSize=(40, 40)),
        dict(scaleFactor=1.05, minNeighbors=3, minSize=(30, 30)),
        dict(scaleFactor=1.05, minNeighbors=2, minSize=(24, 24)),
    ]
    for p in params:
        faces = face_cascade.detectMultiScale(gray, **p)
        if len(faces) > 0:
            return faces
    return []


def preprocess_face(gray: np.ndarray, x: int, y: int, w: int, h: int) -> np.ndarray:
    """Crop, CLAHE-enhance, resize, normalise."""
    # Add 10 % padding around the face box
    pad = int(min(w, h) * 0.10)
    H, W = gray.shape
    x1 = max(0, x - pad);  y1 = max(0, y - pad)
    x2 = min(W, x + w + pad); y2 = min(H, y + h + pad)
    roi = gray[y1:y2, x1:x2]
    roi = clahe.apply(roi)
    roi = cv2.resize(roi, (48, 48))
    roi = roi / 255.0
    return roi.reshape(1, 48, 48, 1)


def predict_face(face_input: np.ndarray, smoother: FaceSmoother):
    raw = model.predict(face_input, verbose=0)[0]
    smoothed = smoother.update(raw)
    idx = int(np.argmax(smoothed))
    return EMOTION_LABELS[idx], float(np.max(smoothed)) * 100, smoothed


# ── Overlay drawing ───────────────────────────────────────────────────────────
def draw_face_overlay(frame: np.ndarray, x: int, y: int, w: int, h: int,
                      emotion: str, confidence: float, probs: np.ndarray):
    color = COLORS[emotion]

    # Bounding box
    cv2.rectangle(frame, (x, y), (x + w, y + h), color, 2)

    # Label background
    label = f"{emotion}  {confidence:.0f}%"
    (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_DUPLEX, 0.65, 1)
    cv2.rectangle(frame, (x, y - th - 14), (x + tw + 10, y), color, -1)
    cv2.putText(frame, label, (x + 5, y - 6),
                cv2.FONT_HERSHEY_DUPLEX, 0.65, (255, 255, 255), 1, cv2.LINE_AA)

    # Confidence bar (below box)
    bar_x, bar_y = x, y + h + 6
    bar_w = w
    bar_h = 6
    cv2.rectangle(frame, (bar_x, bar_y), (bar_x + bar_w, bar_y + bar_h), (50, 50, 50), -1)
    filled = int(bar_w * (confidence / 100))
    cv2.rectangle(frame, (bar_x, bar_y), (bar_x + filled, bar_y + bar_h), color, -1)

    # Mini probability bars for all emotions (right side of face box)
    mini_x = x + w + 8
    if mini_x + 80 < frame.shape[1]:
        for i, (lbl, prob) in enumerate(zip(EMOTION_LABELS, probs)):
            my = y + i * 14
            if my + 10 > frame.shape[0]:
                break
            cv2.rectangle(frame, (mini_x, my), (mini_x + 70, my + 10), (40, 40, 40), -1)
            cv2.rectangle(frame, (mini_x, my), (mini_x + int(70 * prob), my + 10),
                          COLORS[lbl], -1)
            cv2.putText(frame, lbl[:3], (mini_x + 72, my + 9),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.32, (200, 200, 200), 1)


def draw_fps(frame: np.ndarray, fps: float):
    cv2.putText(frame, f"FPS: {fps:.1f}", (10, 22),
                cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 120), 2, cv2.LINE_AA)


# ── App ───────────────────────────────────────────────────────────────────────
class EmotionApp:
    def __init__(self):
        self.root = Tk()
        self.root.title("Emotion Detection AI — Pro")
        self.root.configure(bg="#0f1520")
        self.root.resizable(True, True)

        title_font = tkfont.Font(family="Helvetica", size=14, weight="bold")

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
                                bg="#4f46e5", fg="white", font=tkfont.Font(size=11, weight="bold"),
                                relief="flat", padx=16, pady=8, cursor="hand2")
        self.start_btn.pack(side="left", padx=6)

        self.stop_btn = Button(btn_frame, text="■  Stop Camera", command=self.stop,
                               bg="#ef4444", fg="white", font=tkfont.Font(size=11, weight="bold"),
                               relief="flat", padx=16, pady=8, cursor="hand2", state="disabled")
        self.stop_btn.pack(side="left", padx=6)

        self.cap = None
        self.running = False
        self._thread = None
        self._frame_lock = threading.Lock()
        self._latest_frame = None
        self._fps_times = deque(maxlen=30)

        self.root.protocol("WM_DELETE_WINDOW", self._on_close)
        self.root.mainloop()

    # ── Camera thread ──────────────────────────────────────────────────────
    def _capture_loop(self):
        while self.running:
            ret, frame = self.cap.read()
            if not ret:
                continue
            processed = self._process_frame(frame)
            with self._frame_lock:
                self._latest_frame = processed
        
    def _process_frame(self, frame: np.ndarray) -> np.ndarray:
        self._fps_times.append(time.time())
        fps = 0.0
        if len(self._fps_times) >= 2:
            fps = (len(self._fps_times) - 1) / (self._fps_times[-1] - self._fps_times[0])

        gray = cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY)
        # Equalise overall brightness before detection
        gray_eq = cv2.equalizeHist(gray)

        faces = detect_faces(gray_eq)
        smoothers = get_smoothers(len(faces))

        for i, (x, y, w, h) in enumerate(faces):
            face_input = preprocess_face(gray, x, y, w, h)
            emotion, confidence, probs = predict_face(face_input, smoothers[i])
            draw_face_overlay(frame, x, y, w, h, emotion, confidence, probs)

        if len(faces) == 0:
            cv2.putText(frame, "No face detected — move closer or improve lighting",
                        (10, frame.shape[0] - 14), cv2.FONT_HERSHEY_SIMPLEX,
                        0.5, (100, 100, 255), 1, cv2.LINE_AA)

        draw_fps(frame, fps)
        return frame

    # ── UI update loop ─────────────────────────────────────────────────────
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
        self.cap.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        self.cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        self.running = True
        self.status_var.set("Running")
        self.start_btn.config(state="disabled")
        self.stop_btn.config(state="normal")
        self._thread = threading.Thread(target=self._capture_loop, daemon=True)
        self._thread.start()
        self._update_ui()

    def stop(self):
        self.running = False
        if self._thread:
            self._thread.join(timeout=1.0)
        if self.cap:
            self.cap.release()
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
