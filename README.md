# InterviewEye

An AI mock interview platform that conducts voice-based interviews, evaluates answers using RAG + LLM, and provides real-time emotional feedback.

## Features
- **Resume Parsing & RAG**: Processes resumes and job descriptions using ChromaDB and Sentence-Transformers.
- **Voice Interview**: Generates questions via Gemini 1.5 Pro and uses Edge-TTS for text-to-speech.
- **ASR & Evaluation**: Employs Faster-Whisper to transcribe user audio answers and evaluates them with Gemini.
- **Interactive UI**: Real-time emotion animation based on answer scores using WebSockets.

## Project Structure
```
interview-eye/
 ├── frontend/         # React + Vite + Tailwind CSS
 ├── backend/          # Node.js + Express + WebSocket + SQLite
 ├── ai-services/      # Python microservices (JSON IPC)
 ├── database/         # SQLite DB + ChromaDB Vectorstore
 └── uploads/          # Resumes + Audio fragments
```

## Setup Instructions

### Prerequisites
- Node.js (v18+)
- Python (v3.9+)
- FFmpeg (required for audio processing in Whisper/TTS)

### 1. Backend Setup
```bash
cd backend
npm install
# Add your API key
echo "GEMINI_API_KEY=your_gemini_key_here" > .env
echo "PORT=3001" >> .env
npm start
```

### 2. AI Services (Python) Setup
```bash
cd ai-services
python -m venv venv
# Windows
venv\Scripts\activate
# Mac/Linux
source venv/bin/activate
pip install -r requirements.txt
```
*Note: The Node.js backend automatically spawns the Python worker (`main.py`) using the existing environment.*

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

Visit `http://localhost:5173` to start your mock interview!
