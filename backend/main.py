"""
FastAPI Backend for Facial Emotion Detection — Pro
"""

from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from utils import process_image, load_emotion_model, EMOTION_LABELS

# Pre-warm the model at startup so the first request isn't slow
try:
    load_emotion_model()
except Exception as e:
    print(f"[WARN] Model pre-load failed: {e}")

# ── App ───────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="Facial Emotion Detection API — Pro",
    description="Multi-face emotion recognition with CLAHE + ensemble inference",
    version="2.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ALLOWED_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB


# ── Helpers ───────────────────────────────────────────────────────────────────
def _validate_upload(file: UploadFile, contents: bytes):
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{file.content_type}'. Use jpg, png, or webp.",
        )
    if len(contents) == 0:
        raise HTTPException(status_code=400, detail="Empty file uploaded.")
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="File too large. Max 10 MB.")


# ── Endpoints ─────────────────────────────────────────────────────────────────
@app.get("/")
def root():
    return {
        "message": "Facial Emotion Detection API — Pro",
        "version": "2.0.0",
        "labels": EMOTION_LABELS,
        "docs": "/docs",
    }


@app.get("/health")
def health():
    return {"status": "ok", "model": "loaded"}


@app.post("/predict")
async def predict(file: UploadFile = File(...)):
    """
    Upload an image → get emotion prediction for all detected faces.

    Response includes:
    - `face_detected`  — whether any face was found
    - `total_faces`    — number of faces detected
    - `faces`          — per-face results (emotion, confidence, probabilities, coords)
    - Top-level `emotion`, `confidence`, `probabilities` mirror the primary face
      for backwards compatibility with existing frontend code.
    """
    contents = await file.read()
    _validate_upload(file, contents)

    try:
        result = process_image(contents)
        return JSONResponse(status_code=200, content={"success": True,
                                                       "filename": file.filename,
                                                       **result})
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Prediction failed: {e}")


# ── Error handlers ────────────────────────────────────────────────────────────
@app.exception_handler(HTTPException)
async def http_exception_handler(request, exc):
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "error": exc.detail},
    )


@app.post("/analyze")
async def analyze(file: UploadFile = File(...)):
    """
    Real-time analysis endpoint — same pipeline as /predict but returns
    normalized face coordinates (0-1 range) so the frontend can draw
    bounding boxes at any display resolution.
    """
    contents = await file.read()
    _validate_upload(file, contents)

    try:
        result = process_image(contents)

        # Normalize face coords to 0-1 so frontend scales them to display size
        norm_faces = []
        iw = result["image_shape"]["width"]
        ih = result["image_shape"]["height"]
        for face in result.get("faces", []):
            fc = face["face_coords"]
            norm_faces.append({
                **face,
                "face_coords_norm": {
                    "x": fc["x"] / iw,
                    "y": fc["y"] / ih,
                    "w": fc["w"] / iw,
                    "h": fc["h"] / ih,
                },
            })

        # Normalize primary face coords too
        primary_norm = None
        if result["face_coords"]:
            fc = result["face_coords"]
            primary_norm = {
                "x": fc["x"] / iw,
                "y": fc["y"] / ih,
                "w": fc["w"] / iw,
                "h": fc["h"] / ih,
            }

        return JSONResponse(status_code=200, content={
            "success":           True,
            "emotion":           result["emotion"],
            "emoji":             result["emoji"],
            "color":             result["color"],
            "confidence":        result["confidence"],
            "probabilities":     result["probabilities"],
            "face_detected":     result["face_detected"],
            "total_faces":       result["total_faces"],
            "faces":             norm_faces,
            "face_coords_norm":  primary_norm,
            "image_shape":       result["image_shape"],
        })
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Analysis failed: {e}")


@app.get("/analytics")
def analytics():
    """
    Returns aggregated analytics data for the dashboard.
    In production this would query a database; here we return
    realistic seeded mock data so the frontend always has something to show.
    """
    import random, math
    rng = random.Random(42)   # fixed seed → stable data on every reload

    emotions    = ["Angry", "Disgust", "Fear", "Happy", "Neutral", "Sad", "Surprise"]
    emojis      = {"Angry":"😡","Disgust":"🤢","Fear":"😨","Happy":"😄","Neutral":"😐","Sad":"😢","Surprise":"😲"}
    colors      = {"Angry":"#EF4444","Disgust":"#84CC16","Fear":"#8B5CF6",
                   "Happy":"#22c55e","Neutral":"#94A3B8","Sad":"#3B82F6","Surprise":"#F59E0B"}

    # ── Emotion distribution (pie / bar) ──────────────────────────────────────
    weights     = [8, 3, 7, 35, 22, 14, 11]   # realistic skew toward Happy/Neutral
    dist_counts = [int(w * rng.uniform(0.85, 1.15)) for w in weights]
    distribution = [
        {"emotion": e, "count": c, "color": colors[e], "emoji": emojis[e]}
        for e, c in zip(emotions, dist_counts)
    ]
    total = sum(d["count"] for d in distribution)

    # ── Confidence over time (line chart, last 30 data points) ───────────────
    base = 72.0
    confidence_series = []
    for i in range(30):
        base += rng.uniform(-3, 3.5)
        base  = max(45, min(97, base))
        confidence_series.append({
            "index":      i + 1,
            "label":      f"#{i + 1}",
            "confidence": round(base, 1),
            "emotion":    rng.choices(emotions, weights=weights)[0],
        })

    # ── Detections per day (bar chart, last 14 days) ──────────────────────────
    from datetime import date, timedelta
    today = date.today()
    daily = []
    for d in range(13, -1, -1):
        day   = today - timedelta(days=d)
        count = int(rng.gauss(18, 6))
        count = max(0, count)
        # breakdown per emotion for stacked bar
        breakdown = {}
        remaining = count
        for i, e in enumerate(emotions[:-1]):
            v = int(remaining * weights[i] / sum(weights[i:]))
            breakdown[e] = v
            remaining   -= v
        breakdown[emotions[-1]] = remaining
        daily.append({
            "date":  day.strftime("%b %d"),
            "total": count,
            **breakdown,
        })

    # ── Summary KPIs ──────────────────────────────────────────────────────────
    avg_conf    = round(sum(p["confidence"] for p in confidence_series) / len(confidence_series), 1)
    top_emotion = max(distribution, key=lambda d: d["count"])
    week_total  = sum(d["total"] for d in daily[-7:])
    prev_total  = sum(d["total"] for d in daily[-14:-7])
    week_delta  = round(((week_total - prev_total) / max(prev_total, 1)) * 100, 1)

    return {
        "distribution":       distribution,
        "confidence_series":  confidence_series,
        "daily_detections":   daily,
        "summary": {
            "total_analyses":  total,
            "avg_confidence":  avg_conf,
            "top_emotion":     top_emotion["emotion"],
            "top_emoji":       top_emotion["emoji"],
            "week_total":      week_total,
            "week_delta_pct":  week_delta,
        },
        "emotions": emotions,
        "colors":   colors,
        "emojis":   emojis,
    }


# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True, log_level="info")
