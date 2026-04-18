import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { WebSocketServer } from 'ws';
import http from 'http';
import { spawn } from 'child_process';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import dotenv from 'dotenv';
import { processMAESA } from './maesa.js';

dotenv.config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const db = new DatabaseSync('../database/interview.db');
db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    status TEXT,
    overall_score INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS rounds (
    id TEXT PRIMARY KEY,
    session_id TEXT,
    round_type TEXT,
    score INTEGER
  );
  CREATE TABLE IF NOT EXISTS interactions (
    id TEXT PRIMARY KEY,
    session_id TEXT,
    question TEXT,
    answer TEXT,
    score INTEGER,
    fluency_score INTEGER,
    content_score INTEGER,
    feedback TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

const upload = multer({ dest: '../uploads/' });

// Start persistent python bridge for fast JSON communication
const pythonExecutable = fs.existsSync('../ai-services/venv/Scripts/python.exe') 
  ? '../ai-services/venv/Scripts/python.exe' 
  : 'python';

const pythonProcess = spawn(pythonExecutable, ['../ai-services/main.py'], {
  env: { ...process.env }
});

const pythonCallbacks = new Map();

pythonProcess.stdout.on('data', (data) => {
  const lines = data.toString().split('\n').filter(l => l.trim() !== '');
  for (const line of lines) {
    try {
      const response = JSON.parse(line);
      const cb = pythonCallbacks.get(response.reqId);
      if (cb) {
        if (response.error) {
          console.error("Python Error:", response.error);
        }
        cb(response.error, response.data);
        pythonCallbacks.delete(response.reqId);
      }
    } catch (e) {
      console.error("Error parsing python output:", e);
    }
  }
});

pythonProcess.stderr.on('data', (data) => console.error(`Python stderr: ${data}`));

function callPython(action, payload) {
  return new Promise((resolve, reject) => {
    const reqId = uuidv4();
    pythonCallbacks.set(reqId, (err, data) => {
      if (err) reject(err);
      else resolve(data);
    });
    pythonProcess.stdin.write(JSON.stringify({ reqId, action, payload }) + '\n');
  });
}

// 1. Process documents
app.post('/process-documents', upload.single('resume'), async (req, res) => {
  try {
    const role = req.body.jobRole || '';
    const jobDescription = req.body.jobDescription || '';
    const resumePath = req.file?.path;
    
    const sessionId = uuidv4();
    db.prepare("INSERT INTO sessions (id, status) VALUES (?, ?)").run(sessionId, 'active');

    const result = await callPython('process_documents', { resumePath, jobDescription, role, sessionId });
    res.json({ success: true, sessionId, message: 'Documents processed into vector store' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 2. Generate Question
app.post('/generate-question', async (req, res) => {
  try {
    const { sessionId, roundType, previousQuestions } = req.body;
    const result = await callPython('generate_question', { sessionId, roundType, previousQuestions });
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 3. TTS + ASR + Evaluation
app.post('/process-answer', upload.single('media'), async (req, res) => {
  try {
    const { sessionId, question } = req.body;
    const audioPath = req.file?.path;
    
    // ASR & Multimodal (Video/Emotion)
    const asrResult = await callPython('transcribe', { mediaPath: audioPath });
    const transcript = asrResult.transcript;
    const asrAnalysis = asrResult.analysis;
    const multimodal = { video: asrResult.video_metrics, emotion: asrResult.voice_emotion };
    
    // Evaluate via RAG + LLM 
    const evalResult = await callPython('evaluate', { sessionId, question, answer: transcript, asrAnalysis, multimodal });
    
    // Process MAESA (prevent undefined values propagating to SQLite)
    const contentScore = evalResult.content_score || 0;
    const maesaData = processMAESA(sessionId, contentScore, asrAnalysis);
    
    db.prepare(`INSERT INTO interactions 
      (id, session_id, question, answer, score, fluency_score, content_score, feedback) 
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      uuidv4(), 
      sessionId || 'unknown', 
      question || '', 
      transcript || '', 
      maesaData.metrics.final_score || 0, 
      maesaData.metrics.fluency || 0, 
      contentScore, 
      JSON.stringify({...evalResult, asrAnalysis, maesaData})
    );

    broadcastEmotion(sessionId, maesaData);

    res.json({ transcript, evaluation: {...evalResult, maesaData} });
  } catch (error) {
    console.error("Node Route Error:", error);
    res.status(500).json({ error: error.message || "Unknown error occurred" });
  }
});

// Helper for separate TTS endpoint if frontend wants audio stream
app.post('/tts', async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || text.trim() === '') {
      throw new Error("TTS Route aborted because question generation failed or returned empty text. Usually caused by an upstream API exception like Rate Limiting.");
    }
    const result = await callPython('tts', { text });
    res.sendFile(path.resolve(result.audioPath));
  } catch (error) {
    console.error("TTS Pipeline Error:", error);
    res.status(500).json({ error: error.message });
  }
});

app.get('/report/:sessionId', async (req, res) => {
  try {
    const rows = db.prepare("SELECT * FROM interactions WHERE session_id = ?").all(req.params.sessionId);
    let totalScore = 0;
    const transcript = rows.map(r => {
      totalScore += r.score;
      return {
        question: r.question,
        answer: r.answer,
        evaluation: JSON.parse(r.feedback)
      }
    });
    
    const reportPayload = await callPython('generate_report', { history: transcript });

    res.json({
      overall_score: rows.length ? Math.round(totalScore / rows.length) : 0,
      transcript: transcript,
      swot: reportPayload.swot,
      summary: reportPayload.summary,
      overall_confidence_rating: reportPayload.overall_confidence_rating
    });
  } catch (error) {
    console.error("Node Report Error:", error);
    res.status(500).json({ error: error.message });
  }
});

let clients = {};

wss.on('connection', (ws, req) => {
  const urlParams = new URLSearchParams(req.url.split('?')[1]);
  const sessionId = urlParams.get('sessionId');
  if (sessionId) clients[sessionId] = ws;

  ws.on('close', () => {
    if (sessionId) delete clients[sessionId];
  });
});

function broadcastEmotion(sessionId, maesaData) {
  const ws = clients[sessionId];
  if (ws && ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify({ 
      type: 'emotion', 
      expression: maesaData.expression, 
      intensity: maesaData.intensity,
      metrics: maesaData.metrics
    }));
  }
}

server.listen(port, () => {
  console.log(`Backend listening on port ${port}`);
});
