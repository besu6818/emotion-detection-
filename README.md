# 🧠 Facial Emotion Recognition — Full Stack AI App

A production-ready facial emotion detection system with a React dashboard frontend and FastAPI backend powered by a custom-trained CNN model.

---

## ✨ Features

- **7-class emotion detection** — Angry, Disgust, Fear, Happy, Neutral, Sad, Surprise
- **Multi-face detection** — detects all faces in a single image
- **CLAHE + ensemble inference** — contrast enhancement for dark/backlit faces
- **Real-time webcam detection** — live stream with face bounding box overlay
- **Image upload** — drag-and-drop or file picker
- **Analytics dashboard** — pie chart, line chart, bar chart (Recharts)
- **History page** — searchable, filterable, paginated table with CSV export
- **Light / dark theme** — persisted in localStorage, respects OS preference
- **React Router** — full SPA with 5 pages

---

## 🗂 Project Structure

```
Facial_Emotion_Project/
├── backend/
│   ├── main.py          # FastAPI app — /predict, /analyze, /analytics, /health
│   ├── utils.py         # Model loading, face detection, CLAHE preprocessing
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── pages/       # Dashboard, Live, History, Analytics
│   │   ├── components/  # Sidebar, Topbar, WebcamCapture, ResultPanel, …
│   │   ├── services/    # apiClient.js, emotionService.js
│   │   └── hooks/       # useTheme, useApi, useBackendStatus
│   ├── index.html
│   └── package.json
├── model/
│   ├── emotion_model.keras   # Trained Keras model
│   └── emotion_model.h5      # Legacy format
├── app.py               # Desktop Tkinter app (standalone)
├── train_model.py       # Model training script
└── notebooks/           # Jupyter exploration notebooks
```

---

## 🚀 Getting Started

### Prerequisites

- Python 3.9+
- Node.js 18+

### 1. Backend

```bash
cd backend
pip install -r requirements.txt
python main.py
# API runs at http://localhost:8000
# Docs at   http://localhost:8000/docs
```

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
# App runs at http://localhost:5173
```

### 3. Desktop App (optional)

```bash
# From project root
pip install tensorflow opencv-python pillow
python app.py
```

---

## 🔌 API Endpoints

| Method | Endpoint     | Description                                      |
|--------|-------------|--------------------------------------------------|
| GET    | `/health`    | Backend health check                             |
| POST   | `/predict`   | Upload image → emotion + all face results        |
| POST   | `/analyze`   | Same as predict + normalised face bbox coords    |
| GET    | `/analytics` | Aggregated stats for the dashboard               |

### Example `/predict` response

```json
{
  "success": true,
  "emotion": "Happy",
  "emoji": "😄",
  "color": "#22c55e",
  "confidence": 94.2,
  "face_detected": true,
  "total_faces": 1,
  "probabilities": {
    "Happy": 0.942, "Neutral": 0.031, "Sad": 0.012, ...
  }
}
```

---

## 🧠 Model

- Architecture: Custom CNN (Conv2D → BatchNorm → MaxPool → Dropout → Dense)
- Input: 48×48 grayscale face ROI
- Training data: FER-2013 dataset
- Preprocessing: CLAHE contrast enhancement + histogram equalisation ensemble

---

## 🛠 Tech Stack

| Layer     | Technology                              |
|-----------|-----------------------------------------|
| Frontend  | React 18, Vite, TailwindCSS, Framer Motion, Recharts, React Router |
| Backend   | FastAPI, Uvicorn, OpenCV, TensorFlow/Keras |
| Detection | Haar Cascade (multi-pass) + CLAHE       |
| Inference | CNN ensemble (CLAHE + histogram-eq)     |

---

## 📝 Notes

- The `dataset/` folder is excluded from the repo (60 MB, 35k images). Download FER-2013 from [Kaggle](https://www.kaggle.com/datasets/msambare/fer2013) and place it in `dataset/`.
- Model files (`model/*.keras`, `model/*.h5`) are included since they are under 100 MB. If you hit GitHub's 100 MB limit, use [Git LFS](https://git-lfs.github.com/).
