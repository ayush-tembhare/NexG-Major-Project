from fastapi import FastAPI, UploadFile, File
import shutil
import os
import torch
import torch.nn as nn
import torch.nn.functional as F
import numpy as np
import json
import librosa
import cv2
from pathlib import Path
from PIL import Image
from fastapi.middleware.cors import CORSMiddleware


from sklearn.preprocessing import LabelEncoder

from transformers import AutoTokenizer, AutoModel
import speech_recognition as sr
from moviepy.video.io.VideoFileClip import VideoFileClip
import torchvision.models as models
import torchvision.transforms as transforms

# =========================
# 🚀 INIT APP
# =========================
app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # for development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

# =========================
# 🧠 MODEL CLASS
# =========================
class MultimodalTransformerClassifier(nn.Module):
    def __init__(self, input_dim, model_dim, nhead, dim_feedforward, num_classes, dropout=0.1):
        super().__init__()

        self.embedding_layer = nn.Linear(input_dim, model_dim)

        self.transformer_encoder_layer = nn.TransformerEncoderLayer(
            d_model=model_dim,
            nhead=nhead,
            dim_feedforward=dim_feedforward,
            dropout=dropout
        )

        self.classification_layer = nn.Linear(model_dim, num_classes)

    def forward(self, x):
        x = self.embedding_layer(x)
        x = x.unsqueeze(0)
        x = self.transformer_encoder_layer(x)
        x = x.squeeze(0)
        return self.classification_layer(x)

# =========================
# 📦 LOAD MODEL
# =========================
with open("model_config_tuned.json") as f:
    config = json.load(f)

config["dim_feedforward"] = 2048

model = MultimodalTransformerClassifier(
    config["input_dim"],
    config["model_dim"],
    config["nhead"],
    config["dim_feedforward"],
    config["num_classes"]
).to(device)

model.load_state_dict(torch.load("nexg_sentiment_v78.pth", map_location=device))
model.eval()

print("✅ Model loaded")

# =========================
# 🔤 LABEL ENCODER
# =========================
label_encoder = LabelEncoder()
label_encoder.fit(['negative', 'neutral', 'positive'])

# =========================
# 🖼️ VISUAL MODEL
# =========================
resnet = models.resnet50(weights=models.ResNet50_Weights.IMAGENET1K_V1)
resnet = torch.nn.Sequential(*(list(resnet.children())[:-1]))
resnet.eval().to(device)

preprocess = transforms.Compose([
    transforms.Resize(256),
    transforms.CenterCrop(224),
    transforms.ToTensor(),
    transforms.Normalize([0.485, 0.456, 0.406],
                         [0.229, 0.224, 0.225])
])

# =========================
# 🎤 TEXT MODEL
# =========================
tokenizer = AutoTokenizer.from_pretrained("distilbert-base-uncased")
text_model = AutoModel.from_pretrained("distilbert-base-uncased").to(device)
text_model.eval()

# =========================
# 🧩 FUNCTIONS
# =========================

def extract_frames(video_path):
    cap = cv2.VideoCapture(video_path)
    frames = []

    while True:
        ret, frame = cap.read()
        if not ret:
            break
        frames.append(frame)

    cap.release()
    return frames[:20]


def extract_visual_features(frames):
    features = []

    for frame in frames:
        img = Image.fromarray(frame).convert("RGB")
        img = preprocess(img).unsqueeze(0).to(device)

        with torch.no_grad():
            feat = resnet(img)

        features.append(feat.squeeze().cpu().numpy())

    return np.mean(features, axis=0)

def extract_audio(video_path):
    import uuid

    clip = VideoFileClip(video_path)
    audio_path = f"temp_{uuid.uuid4()}.wav"

    clip.audio.write_audiofile(audio_path)
    clip.close()

    return audio_path


def speech_to_text(audio_path):
    recognizer = sr.Recognizer()

    with sr.AudioFile(audio_path) as source:
        audio = recognizer.record(source)

    try:
        return recognizer.recognize_google(audio)
    except:
        return ""


def get_text_embedding(text):
    inputs = tokenizer(text, return_tensors="pt",
                       truncation=True, padding=True).to(device)

    with torch.no_grad():
        outputs = text_model(**inputs)

    return outputs.last_hidden_state[:, 0, :].squeeze().cpu().numpy()


# =========================
# 🔥 API ENDPOINT
# =========================
@app.post("/predict")
async def predict(file: UploadFile = File(...)):

    import time

    # save uploaded video
    file_path = f"temp_{file.filename}"
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    audio_path = None  # safety

    try:
        # ===== PIPELINE =====

        # visual
        frames = extract_frames(file_path)
        visual_feat = extract_visual_features(frames)

        # audio + text
        audio_path = extract_audio(file_path)
        text = speech_to_text(audio_path)
        text_feat = get_text_embedding(text)

        # audio features
        y, sample_rate = librosa.load(audio_path, sr=None)
        mfcc = librosa.feature.mfcc(y=y, sr=sample_rate, n_mfcc=40)
        audio_feat = np.mean(mfcc, axis=1)

        # combine features
        features = np.concatenate([text_feat, visual_feat, audio_feat])
        features = torch.tensor(features, dtype=torch.float32).unsqueeze(0).to(device)

        # prediction
        with torch.no_grad():
            output = model(features)
            probs = F.softmax(output, dim=1)
            confidence, pred = torch.max(probs, 1)

        sentiment = label_encoder.inverse_transform(pred.cpu().numpy())[0]

        return {
            "text": text,
            "sentiment": sentiment,
            "confidence": float(confidence.item())
        }

    finally:
        # ===== CLEANUP =====
        try:
            if os.path.exists(file_path):
                time.sleep(1)
                os.remove(file_path)
        except Exception as e:
            print("Error deleting video:", e)

        try:
            if audio_path and os.path.exists(audio_path):
                os.remove(audio_path)
        except Exception as e:
            print("Error deleting audio:", e)


# =========================
# 🏠 HOME
# =========================
@app.get("/")
def home():
    return {"message": "Multimodal Sentiment API Running 🚀"}