import streamlit as st
import cv2
import numpy as np
from tensorflow.keras.models import load_model
from PIL import Image
import os

# ============================================================
# PAGE CONFIGURATION
# ============================================================
st.set_page_config(
    page_title="AI Facial Emotion Recognition Dashboard",
    page_icon="🎭",
    layout="wide",
    initial_sidebar_state="expanded"
)

# ============================================================
# CUSTOM CSS FOR PROFESSIONAL DASHBOARD LOOK
# ============================================================
st.markdown(
    """
    <style>
        .block-container {
            padding-top: 2rem;
            padding-bottom: 2rem;
        }
        .dashboard-card {
            background-color: #ffffff;
            border-radius: 12px;
            padding: 24px;
            box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);
            border: 1px solid #e5e7eb;
            margin-bottom: 20px;
        }
        .result-emoji {
            font-size: 3.5rem;
            line-height: 1;
            margin-bottom: 8px;
        }
        .result-label {
            font-size: 1.8rem;
            font-weight: 700;
            margin-bottom: 4px;
        }
        .result-confidence {
            font-size: 1.1rem;
            color: #4b5563;
        }
        .prob-bar-bg {
            background-color: #f3f4f6;
            border-radius: 6px;
            height: 22px;
            width: 100%;
            overflow: hidden;
            margin-bottom: 2px;
        }
        .prob-bar-fill {
            height: 22px;
            border-radius: 6px;
            transition: width 0.5s ease-in-out;
        }
        .metric-container {
            background-color: #f9fafb;
            border-radius: 8px;
            padding: 12px;
            text-align: center;
            border: 1px solid #e5e7eb;
        }
    </style>
    """,
    unsafe_allow_html=True
)

# ============================================================
# LOAD MODEL (cached for performance)
# ============================================================
@st.cache_resource(show_spinner="🧠 Loading AI Emotion Model...")
def load_emotion_model():
    """Load the pre-trained Keras model from the model directory."""
    candidates = [
        "model/emotion_model.keras",
        "model/emotion_model.h5",
        "model/model.h5"
    ]
    for model_path in candidates:
        if os.path.exists(model_path):
            return load_model(model_path)
    st.error("❌ Model file not found. Please train the model first and save it to the `/model` directory.")
    st.stop()

# ============================================================
# LOAD FACE DETECTOR (cached for performance)
# ============================================================
@st.cache_resource(show_spinner="👁️ Loading Face Detector...")
def load_face_detector():
    """Load OpenCV Haar Cascade for face detection."""
    face_cascade = cv2.CascadeClassifier(
        cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
    )
    return face_cascade

# Initialize resources
model = load_emotion_model()
face_cascade = load_face_detector()

# ============================================================
# EMOTION CONFIGURATION
# ============================================================
# These must match the class order used during training (ImageDataGenerator alphabetical order)
EMOTION_LABELS = ["Angry", "Disgust", "Fear", "Happy", "Neutral", "Sad", "Surprise"]

EMOTION_EMOJIS = {
    "Angry": "😡",
    "Disgust": "🤢",
    "Fear": "😨",
    "Happy": "😄",
    "Neutral": "😐",
    "Sad": "😢",
    "Surprise": "😲"
}

EMOTION_COLORS = {
    "Angry": "#EF4444",
    "Disgust": "#84CC16",
    "Fear": "#8B5CF6",
    "Happy": "#F59E0B",
    "Neutral": "#6B7280",
    "Sad": "#3B82F6",
    "Surprise": "#F97316"
}

# ============================================================
# IMAGE PREPROCESSING FUNCTIONS
# ============================================================
def detect_face(image_np):
    """
    Detect the largest face in the image using Haar Cascade.
    Returns:
        face_gray: grayscale face ROI (or full grayscale image if no face found)
        face_found: boolean indicating detection success
        annotated_image: original image with a green bounding box drawn around the detected face
        face_coords: tuple (x, y, w, h) or None
    """
    gray = cv2.cvtColor(image_np, cv2.COLOR_RGB2GRAY)
    faces = face_cascade.detectMultiScale(gray, scaleFactor=1.3, minNeighbors=5)
    annotated_image = image_np.copy()

    if len(faces) == 0:
        return gray, False, annotated_image, None

    # Select the largest face by area (w * h)
    largest_face = max(faces, key=lambda f: f[2] * f[3])
    x, y, w, h = largest_face
    face_roi = gray[y:y + h, x:x + w]

    # Draw bounding box on annotated image
    cv2.rectangle(annotated_image, (x, y), (x + w, y + h), (0, 255, 0), 2)
    cv2.putText(annotated_image, "Face Detected", (x, y - 10),
                cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)

    return face_roi, True, annotated_image, (x, y, w, h)


def preprocess_image(face_gray):
    """
    Preprocess the face image for model prediction.
    Steps:
      1. Resize to 48x48 pixels (model input size)
      2. Normalize pixel values to [0, 1]
      3. Reshape to (1, 48, 48, 1) batch format
    Returns:
        processed: array ready for model.predict
        display: 48x48 image for display
    """
    resized = cv2.resize(face_gray, (48, 48))
    normalized = resized / 255.0
    reshaped = np.reshape(normalized, (1, 48, 48, 1))
    return reshaped, resized


# ============================================================
# PREDICTION FUNCTION
# ============================================================
def predict_emotion(processed_img):
    """
    Run the model prediction and return emotion label,
    confidence score, and probability distribution.
    """
    prediction = model.predict(processed_img, verbose=0)
    probabilities = prediction[0]

    predicted_index = int(np.argmax(probabilities))
    predicted_label = EMOTION_LABELS[predicted_index]
    confidence = float(np.max(probabilities)) * 100

    # Build a dictionary of all emotion probabilities
    prob_dict = {
        label: float(prob) * 100
        for label, prob in zip(EMOTION_LABELS, probabilities)
    }

    return predicted_label, confidence, prob_dict


# ============================================================
# SIDEBAR — INFO, MODEL DESC, INSTRUCTIONS
# ============================================================
with st.sidebar:
    st.title("🎭 Dashboard")
    st.caption("AI Facial Emotion Recognition")
    st.divider()

    st.header("📋 About")
    st.markdown(
        """
        This professional dashboard detects facial emotions using a 
        **Convolutional Neural Network (CNN)** trained on grayscale facial images.
        """
    )

    st.header("🧠 Model Description")
    st.markdown(
        """
        - **Type**: Deep CNN (TensorFlow/Keras)
        - **Input Size**: 48 × 48 pixels (Grayscale)
        - **Output Classes**: 7 Emotions
        - **Architecture**: 3 Conv Blocks + Dense Layers + Dropout
        - **Preprocessing**: Face Detection → Resize → Normalize → Predict
        """
    )

    st.header("📝 Instructions")
    st.markdown(
        """
        1. Choose an input method: **Upload** or **Webcam**.
        2. Ensure the face is well-lit and facing the camera.
        3. The AI will detect the face, preprocess it, and predict the emotion.
        4. Review the confidence scores and probability distribution.
        """
    )

    st.divider()
    st.markdown("**Supported Emotions**")
    for lbl in EMOTION_LABELS:
        st.markdown(f"<span style='color:{EMOTION_COLORS[lbl]}'>●</span> {EMOTION_EMOJIS[lbl]} {lbl}", unsafe_allow_html=True)

    st.divider()
    st.info("💡 Tip: For best accuracy, use a frontal face image with minimal occlusion.")

# ============================================================
# MAIN HEADER
# ============================================================
st.title("🎭 AI Facial Emotion Recognition Dashboard")
st.markdown(
    "Detect and analyze facial emotions in real-time using a state-of-the-art deep learning model. "
    "Upload an image or capture one via webcam to get started."
)
st.divider()

# ============================================================
# INPUT SECTION
# ============================================================
input_container = st.container()
with input_container:
    input_method = st.radio(
        "**Choose Input Method:**",
        options=["📤 Upload Image", "📷 Use Webcam"],
        horizontal=True,
        label_visibility="collapsed"
    )

    input_image = None
    if input_method == "📤 Upload Image":
        uploaded_file = st.file_uploader(
            "Drag and drop or browse an image (jpg, jpeg, png)",
            type=["jpg", "jpeg", "png"]
        )
        if uploaded_file is not None:
            try:
                input_image = Image.open(uploaded_file)
            except Exception as e:
                st.error(f"❌ Failed to load image: {e}")
    else:
        captured_image = st.camera_input("Capture an image using your webcam")
        if captured_image is not None:
            try:
                input_image = Image.open(captured_image)
            except Exception as e:
                st.error(f"❌ Failed to capture image: {e}")

# ============================================================
# PROCESSING & RESULTS DASHBOARD
# ============================================================
if input_image is not None:
    # Convert PIL Image to NumPy array (RGB)
    image_np = np.array(input_image.convert("RGB"))

    # --- ROW 1: Image Preview ---
    preview_container = st.container()
    with preview_container:
        st.subheader("📸 Image Preview")
        with st.spinner("🔍 Detecting face..."):
            face_gray, face_found, annotated_image, face_coords = detect_face(image_np)

        col_prev1, col_prev2 = st.columns(2)
        with col_prev1:
            st.markdown("<div class='dashboard-card'>", unsafe_allow_html=True)
            st.markdown("**Original Image**")
            st.image(annotated_image, use_container_width=True)
            if face_found:
                st.success("✅ Face detected successfully")
            else:
                st.error("❌ No face detected. Please use a clearer, well-lit frontal image.")
            st.markdown("</div>", unsafe_allow_html=True)

        with col_prev2:
            st.markdown("<div class='dashboard-card'>", unsafe_allow_html=True)
            st.markdown("**Detected Face ROI**")
            if face_found:
                st.image(face_gray, use_container_width=True)
            else:
                st.image(cv2.cvtColor(image_np, cv2.COLOR_RGB2GRAY), use_container_width=True)
            st.markdown("</div>", unsafe_allow_html=True)

    st.divider()

    # --- ROW 2: AI Prediction ---
    if not face_found:
        st.warning("⚠️ No face detected in this image. Emotion prediction requires a visible face. Try better lighting or a frontal photo.")
    else:
        with st.spinner("🧠 AI Model is analyzing facial features..."):
            processed_img, display_face = preprocess_image(face_gray)
            predicted_label, confidence, prob_dict = predict_emotion(processed_img)

    result_container = st.container()
    with result_container:
        st.subheader("🎯 Prediction Results")

        res_col1, res_col2 = st.columns([2, 1])

        # --- LEFT COLUMN: Result Card + Horizontal Bars ---
        with res_col1:
            st.markdown("<div class='dashboard-card'>", unsafe_allow_html=True)

            color = EMOTION_COLORS[predicted_label]
            emoji = EMOTION_EMOJIS[predicted_label]

            # Big Result Card
            st.markdown(
                f"""
                <div style="background-color: {color}15; border-left: 6px solid {color}; padding: 1.5rem; border-radius: 0.75rem; margin-bottom: 1.5rem;">
                    <div class="result-emoji">{emoji}</div>
                    <div class="result-label" style="color: {color};">{predicted_label}</div>
                    <div class="result-confidence">Confidence Score: <strong>{confidence:.2f}%</strong></div>
                </div>
                """,
                unsafe_allow_html=True
            )

            # Horizontal Probability Bars
            st.markdown("**📊 Emotion Probability Distribution**")
            sorted_probs = sorted(prob_dict.items(), key=lambda x: x[1], reverse=True)

            for label, prob in sorted_probs:
                is_top = label == predicted_label
                bar_color = EMOTION_COLORS[label]
                trophy = "🏆" if is_top else ""
                bar_width = min(prob, 100)

                st.markdown(
                    f"""
                    <div style="margin-bottom: 10px;">
                        <div style="display: flex; justify-content: space-between; font-size: 0.9rem; margin-bottom: 2px;">
                            <span>{EMOTION_EMOJIS[label]} <strong>{label}</strong> {trophy}</span>
                            <span style="font-weight: 600;">{prob:.1f}%</span>
                        </div>
                        <div class="prob-bar-bg">
                            <div class="prob-bar-fill" style="background-color: {bar_color}; width: {bar_width}%;"></div>
                        </div>
                    </div>
                    """,
                    unsafe_allow_html=True
                )

            st.markdown("</div>", unsafe_allow_html=True)

        # --- RIGHT COLUMN: Metrics Grid ---
        with res_col2:
            st.markdown("<div class='dashboard-card'>", unsafe_allow_html=True)
            st.markdown("**📈 Detailed Scores**")
            st.caption("All emotion confidence values")

            metric_cols = st.columns(2)
            for idx, (label, prob) in enumerate(sorted_probs):
                with metric_cols[idx % 2]:
                    st.metric(
                        label=f"{EMOTION_EMOJIS[label]} {label}",
                        value=f"{prob:.1f}%"
                    )
            st.markdown("</div>", unsafe_allow_html=True)

    # --- EXPANDER: Preprocessing Debug View ---
    with st.expander("🔧 View Preprocessing Steps"):
        step_col1, step_col2, step_col3 = st.columns(3)
        with step_col1:
            st.markdown("**1. Grayscale Conversion**")
            st.image(cv2.cvtColor(image_np, cv2.COLOR_RGB2GRAY), use_container_width=True)
        with step_col2:
            st.markdown("**2. Face Detection / ROI**")
            st.image(face_gray, use_container_width=True)
        with step_col3:
            st.markdown("**3. Model Input (48×48)**")
            display_resized = cv2.resize(display_face, (192, 192), interpolation=cv2.INTER_NEAREST)
            st.image(display_resized, use_container_width=True, clamp=True)

else:
    # No image yet — show instructions placeholder
    st.info("👆 Please upload an image or capture one with your webcam to begin analysis.")

# ============================================================
# FOOTER
# ============================================================
st.divider()
st.caption("Built with  using Streamlit, TensorFlow/Keras, OpenCV, and Python | Production-ready AI Dashboard")

