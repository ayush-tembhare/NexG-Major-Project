# 🚀 NexG – Multimodal Sentiment Analysis System

NexG is an AI-powered **multimodal sentiment analysis system** designed to analyze video feedback using **text, audio, and visual information**.

The system processes uploaded video feedback and predicts the overall sentiment as:

- 🟢 Positive
- 🟡 Neutral
- 🔴 Negative

---

## 🧠 How It Works

```text
                       Video Feedback
                              │
               ┌──────────────┼──────────────┐
               │              │              │
            Visual          Audio           Text
           Features        Features    Speech-to-Text
               │              │              │
            ResNet50        Librosa       DistilBERT
               │              │              │
               └──────────────┼──────────────┘
                              │
                       Feature Fusion
                              │
                    Transformer Encoder
                              │
                       Sentiment
                       Prediction
                              │
              ┌───────────────┼───────────────┐
              │               │               │
           Positive         Neutral        Negative
````


## ✨ Features

* 🎥 Video-based feedback analysis
* 🖼️ Visual feature extraction using ResNet50
* 🎤 Audio feature extraction using Librosa
* 🗣️ Speech-to-text conversion
* 📝 Text feature extraction using DistilBERT
* 🧠 Multimodal feature fusion
* 🤖 Transformer-based sentiment classification
* ⚡ FastAPI backend
* ⚛️ React frontend
* 🗄️ Supabase database integration

## 🛠️ Tech Stack

### Frontend

* React
* Vite
* Tailwind CSS
* Supabase

### Backend

* Python
* FastAPI
* Uvicorn
* PyTorch
* Torchvision
* Transformers
* OpenCV
* Librosa
* MoviePy
* Scikit-learn

### Machine Learning

* ResNet50
* DistilBERT
* Transformer Encoder
* Multimodal Feature Fusion
-

## 📁 Project Structure

```text
NexG/
│
├── feedback-backend/
│   ├── main.py
│   ├── model_config_tuned.json
│   ├── nexg_sentiment_v78.pth
│   ├── requirements.txt
│   └── .gitignore
│
├── feedback-ui/
│   ├── src/
│   ├── public/
│   ├── package.json
│   ├── .env.example
│   └── .gitignore
│
└── README.md
```


# ⚙️ Installation & Setup

## 1. Clone the Repository

```bash
git clone https://github.com/your-username/NexG.git
cd NexG
```

# 🐍 Backend Setup

Navigate to the backend directory:

```bash
cd feedback-backend
```

### Create Virtual Environment

```bash
python -m venv venv
```

### Activate Virtual Environment

For Windows PowerShell:

```powershell
venv\Scripts\Activate
```

### Install Dependencies

```powershell
pip install -r requirements.txt
```

### Start the FastAPI Server

```powershell
uvicorn main:app --reload
```

The backend will run at:

```text
http://127.0.0.1:8000
```


# ⚛️ Frontend Setup

Open a **new terminal** and navigate to the frontend:

```bash
cd feedback-ui
```

Install the required packages:

```bash
npm install
```

### Configure Environment Variables

Create a `.env` file inside the `feedback-ui` directory:

```env
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_API_URL=http://localhost:8000
```

Add the appropriate Supabase project URL and anon/publishable key for your project environment.

> **Important:** Do not commit the `.env` file to GitHub. It is already excluded through `.gitignore`.

### Start the Frontend

```bash
npm run dev
```

The frontend will normally be available at:

```text
http://localhost:5173
```

---

# 🤖 Machine Learning Model

NexG uses a trained **multimodal Transformer classifier**.

The backend loads:

```text
model_config_tuned.json
nexg_sentiment_v78.pth
```

The model combines:

* Text features
* Visual features
* Audio features

to classify the input video into:

```text
Negative
Neutral
Positive
```


# 🔌 API

## Predict Sentiment

### Endpoint

```http
POST /predict
```

### Input

A video file uploaded using `multipart/form-data`.

### Example Response

```json
{
  "text": "The feedback was very good",
  "sentiment": "positive",
  "confidence": 0.92
}

# 🧹 Temporary Files

During video processing, the backend temporarily creates video and audio files.

These files are automatically deleted after processing and should not be committed to the repository.

# 👥 For Contributors

If you are a team member or contributor:

1. Clone the repository.
2. Set up the backend environment.
3. Set up the frontend environment.
4. Configure the required `.env` variables.
5. Run the FastAPI backend.
6. Run the React frontend.
7. Make your changes in a separate branch.
8. Commit and push your changes.
9. Create a Pull Request when appropriate.

# 📌 Project Status

**Completed ✅**

NexG was developed, tested, and successfully completed as a **college major project**.

## 🎓 Purpose

NexG was developed for academic purposes to explore the use of **multimodal machine learning and Transformer-based architectures** for sentiment analysis of video feedback.

