import React, { useState, useRef, useEffect } from 'react';
import { Mic, Upload, Play, Square, FileText, CheckCircle, BarChart, ChevronRight, Download, Target, Lightbulb, ShieldAlert } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const ROUNDS = [
  { type: 'technical', count: 3 },
  { type: 'managerial', count: 2 },
  { type: 'hr', count: 2 }
];

const AnimatedFace = ({ emotionData }) => {
  const { expression, intensity } = emotionData;

  const getFaceColor = () => {
    switch(expression) {
      case 'happy': return '#34d399';
      case 'angry': return '#fca5a5';
      case 'skeptical': return '#fb923c';
      case 'bored': return '#9ca3af';
      case 'impressed': return '#818cf8';
      default: return '#fcd34d';
    }
  };

  const isBored = expression === 'bored';
  const isSkeptical = expression === 'skeptical';
  const isAngry = expression === 'angry';
  const isHappy = expression === 'happy';
  const isImpressed = expression === 'impressed';

  // Map intensity directly to SVG geometries
  // Openness (ry)
  const eyeRy = isBored ? Math.max(1, 5 - intensity * 3) : (isImpressed || isHappy ? Math.min(8, 5 + intensity * 3) : 5);
  // Brows (rotate)
  const tiltLeft = isAngry ? (intensity * 25) : (isSkeptical ? (intensity * -20) : 0);
  const tiltRight = isAngry ? (intensity * -25) : (isSkeptical ? (intensity * 20) : 0);

  // Blink Interval logic: fast blink for frustration (angry/skeptical), slow for bored
  const blinkDur = isBored ? 4 : Math.max(1, 3 - intensity * 2);

  return (
    <div className="relative w-48 h-48 rounded-full bg-gradient-to-tr from-blue-100 to-white shadow-xl flex items-center justify-center overflow-hidden border-4 border-white/50 backdrop-blur-md transition-all duration-500 hover:scale-105">
      <style>{`
        @keyframes blink {
          0%, 96%, 100% { transform: scaleY(1); }
          98% { transform: scaleY(0.1); }
        }
        .blinking-eyes {
          animation: blink ${blinkDur}s infinite;
          transform-origin: center;
        }
      `}</style>
      <svg viewBox="0 0 100 100" className="w-full h-full p-4 drop-shadow-md transition-all duration-500">
        <circle cx="50" cy="50" r="45" fill={getFaceColor()} className="transition-colors duration-500" />
        
        <g className="blinking-eyes">
          <g style={{ transform: `rotate(${tiltLeft}deg)`, transformOrigin: '35px 35px', transition: 'all 0.5s' }}>
            <ellipse cx="35" cy="40" rx="4" ry={eyeRy} fill="#333" className="transition-all duration-500" />
            <path d="M 25 32 L 45 32" stroke="#333" strokeWidth="3" strokeLinecap="round" />
          </g>
          
          <g style={{ transform: `rotate(${tiltRight}deg)`, transformOrigin: '65px 35px', transition: 'all 0.5s' }}>
            <ellipse cx="65" cy="40" rx="4" ry={eyeRy} fill="#333" className="transition-all duration-500" />
            <path d="M 55 32 L 75 32" stroke="#333" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>

        <g className="transition-all duration-500">
          {(isHappy || isImpressed) && <path d="M 30 60 Q 50 80 70 60" fill="none" stroke="#333" strokeWidth="5" strokeLinecap="round" />}
          {(expression === 'neutral' || isBored) && <path d="M 35 65 L 65 65" fill="none" stroke="#333" strokeWidth="5" strokeLinecap="round" />}
          {(isAngry || isSkeptical) && <path d="M 35 70 Q 50 60 65 70" fill="none" stroke="#333" strokeWidth="5" strokeLinecap="round" />}
        </g>
        
        {isHappy && (
          <g className="opacity-50 transition-opacity duration-500">
            <circle cx="20" cy="55" r="5" fill="#ef4444" />
            <circle cx="80" cy="55" r="5" fill="#ef4444" />
          </g>
        )}
      </svg>
    </div>
  );
};

export default function App() {
  const [file, setFile] = useState(null);
  const [role, setRole] = useState('');
  const [jobDesc, setJobDesc] = useState('');
  const [sessionId, setSessionId] = useState(null);
  
  const [isRecording, setIsRecording] = useState(false);
  const [emotionData, setEmotionData] = useState({ expression: 'neutral', intensity: 0 });
  const [messages, setMessages] = useState([]);
  
  const [currentRoundIdx, setCurrentRoundIdx] = useState(0);
  const [questionsAskedInRound, setQuestionsAskedInRound] = useState(0);
  const [isInterviewComplete, setIsInterviewComplete] = useState(false);
  const [reportData, setReportData] = useState(null);
  
  const mediaRecorder = useRef(null);
  const audioChunks = useRef([]);
  const ws = useRef(null);
  const videoRef = useRef(null);

  useEffect(() => {
    if (sessionId && !isInterviewComplete) {
      ws.current = new WebSocket(`ws://localhost:3001?sessionId=${sessionId}`);
      ws.current.onmessage = (event) => {
        const data = JSON.parse(event.data);
        if (data.type === 'emotion') {
          setEmotionData({ expression: data.expression, intensity: data.intensity });
        }
      };
    }
    return () => {
      if (ws.current) ws.current.close();
    }
  }, [sessionId, isInterviewComplete]);

  const handleUpload = async () => {
    const formData = new FormData();
    formData.append('resume', file);
    formData.append('jobRole', role);
    formData.append('jobDescription', jobDesc);

    const res = await fetch('http://localhost:3001/process-documents', {
      method: 'POST',
      body: formData
    });
    const data = await res.json();
    setSessionId(data.sessionId);
    nextQuestion(data.sessionId, ROUNDS[0].type, []);
  };

  const nextQuestion = async (sid, type, prevMsgs) => {
    const res = await fetch('http://localhost:3001/generate-question', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: sid,
        roundType: type,
        previousQuestions: prevMsgs.map(m => m.text)
      })
    });
    const data = await res.json();
    
    setMessages(prev => [...prev, { type: 'system', text: data.question }]);
    
    // Convert to audio
    const ttsRes = await fetch('http://localhost:3001/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: data.question })
    });
    const blob = await ttsRes.blob();
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    audio.play();
  };

  const startRecording = async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    
    if (videoRef.current) {
        videoRef.current.srcObject = stream;
    }
    
    try {
        mediaRecorder.current = new MediaRecorder(stream, { mimeType: 'video/webm' });
    } catch (e) {
        mediaRecorder.current = new MediaRecorder(stream);
    }
    audioChunks.current = [];

    mediaRecorder.current.ondataavailable = (event) => {
      audioChunks.current.push(event.data);
    };

    mediaRecorder.current.onstop = async () => {
      const mediaBlob = new Blob(audioChunks.current, { type: 'video/webm' });
      
      // Stop webcam tracks natively
      stream.getTracks().forEach(track => track.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
      
      const formData = new FormData();
      formData.append('media', mediaBlob, 'answer.webm');
      formData.append('sessionId', sessionId);
      const lastQ = messages[messages.length - 1]?.text;
      formData.append('question', lastQ);

      setMessages(prev => [...prev, { type: 'user', text: 'Analyzing your response...' }]);

      const res = await fetch('http://localhost:3001/process-answer', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      
      let updatedMessages;
      setMessages(prev => {
        const copy = [...prev];
        copy[copy.length - 1] = { type: 'user', text: data.transcript, feedback: data.evaluation };
        updatedMessages = copy;
        return copy;
      });
      
      // Determine next round logic
      let nextRoundIdx = currentRoundIdx;
      let nextQuestionsAsked = questionsAskedInRound + 1;

      if (nextQuestionsAsked >= ROUNDS[currentRoundIdx].count) {
        nextRoundIdx++;
        nextQuestionsAsked = 0;
      }

      setCurrentRoundIdx(nextRoundIdx);
      setQuestionsAskedInRound(nextQuestionsAsked);

      if (nextRoundIdx >= ROUNDS.length) {
        setIsInterviewComplete(true);
        fetchReport(sessionId);
      } else {
        setTimeout(() => nextQuestion(sessionId, ROUNDS[nextRoundIdx].type, updatedMessages), 3500);
      }
    };

    mediaRecorder.current.start();
    setIsRecording(true);
    setEmotionData({ expression: 'neutral', intensity: 0 });
  };

  const stopRecording = () => {
    mediaRecorder.current.stop();
    setIsRecording(false);
  };

  const fetchReport = async (sid) => {
    const res = await fetch(`http://localhost:3001/report/${sid}`);
    const data = await res.json();
    setReportData(data);
  };

  if (!sessionId) {
    return (
      <div className="min-h-screen bg-slate-900 text-white flex items-center justify-center p-4 font-sans">
        <div className="bg-slate-800/80 backdrop-blur-xl rounded-3xl shadow-2xl p-10 max-w-lg w-full border border-slate-700">
          <div className="flex items-center gap-4 mb-8 justify-center">
            <Mic className="text-blue-400 w-10 h-10" />
            <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-blue-400 to-emerald-400 bg-clip-text text-transparent">InterviewEye</h1>
          </div>
          <div className="space-y-6">
            <div>
              <label className="block text-sm font-semibold mb-2 text-slate-300">Job Role</label>
              <input type="text" className="w-full bg-slate-900/50 border border-slate-600 rounded-xl p-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all" value={role} onChange={e => setRole(e.target.value)} placeholder="e.g. Senior Frontend Engineer" />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2 text-slate-300">Job Description</label>
              <textarea className="w-full bg-slate-900/50 border border-slate-600 rounded-xl p-3 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all" value={jobDesc} onChange={e => setJobDesc(e.target.value)} rows={4} placeholder="Paste requirements here..." />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-2 text-slate-300">Resume (PDF)</label>
              <div className="relative">
                <input type="file" accept=".pdf" className="w-full bg-slate-900/50 border border-slate-600 rounded-xl p-3 text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-500/20 file:text-blue-400 hover:file:bg-blue-500/30 cursor-pointer" onChange={e => setFile(e.target.files[0])} />
              </div>
            </div>
            <button onClick={handleUpload} disabled={!file || !role} className="w-full bg-gradient-to-r from-blue-500 to-indigo-600 text-white rounded-xl p-4 font-bold hover:shadow-lg hover:shadow-blue-500/25 active:scale-[0.98] transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-50 disabled:cursor-not-allowed">
              Start Interview <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isInterviewComplete && reportData) {
    if (reportData.error) {
       return (
         <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8 font-sans flex items-center justify-center">
            <div className="bg-rose-50 text-rose-600 p-8 rounded-3xl max-w-lg text-center shadow-lg border border-rose-100">
               <ShieldAlert className="w-16 h-16 mx-auto mb-4" />
               <h2 className="text-2xl font-bold mb-2">SWOT Generation Failed</h2>
               <p className="text-rose-800">{reportData.error}</p>
               <button onClick={() => window.location.reload()} className="mt-6 bg-rose-600 text-white px-8 py-3 rounded-xl font-bold hover:bg-rose-700 hover:shadow-lg transition-all">Reload Dashboard</button>
            </div>
         </div>
       );
    }

    const chartData = (reportData.transcript || []).map((t, idx) => ({
        name: `Q${idx+1}`,
        score: t.evaluation?.maesaData?.metrics?.final_score || t.evaluation?.content_score || 0,
        fluency: t.evaluation?.maesaData?.metrics?.fluency || 0,
        eyeContact: t.evaluation?.asrAnalysis?.video_metrics?.eye_contact_percentage || 0
    }));

    return (
      <div className="min-h-screen bg-slate-50 py-12 px-4 sm:px-6 lg:px-8 font-sans print:py-0 print:bg-white">
        <div className="max-w-5xl mx-auto space-y-10">
          
          <div className="flex justify-between items-center bg-white p-6 rounded-3xl shadow-sm border border-slate-100 print:shadow-none print:px-0">
            <div>
              <h1 className="text-3xl font-extrabold text-slate-900 tracking-tight">Interview Report</h1>
              <p className="text-slate-500 mt-1">Final Multimodal Analytics & SWOT Export</p>
            </div>
            <div className="flex items-center gap-6">
              <div className="text-right">
                <span className="block text-sm text-slate-500 font-bold uppercase tracking-wider">Overall Confidence</span>
                <span className="text-3xl font-black text-indigo-600">{reportData.overall_confidence_rating || reportData.overall_score}%</span>
              </div>
              <button onClick={() => window.print()} className="bg-indigo-600 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 hover:bg-indigo-700 hover:shadow-lg transition-all print:hidden">
                <Download size={20} /> Save PDF
              </button>
            </div>
          </div>

          {reportData.summary && (
              <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100 print:break-inside-avoid">
                <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-slate-900"><CheckCircle className="text-indigo-500"/> Executive Summary</h2>
                <p className="text-slate-700 leading-relaxed text-lg">{reportData.summary}</p>
                <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-emerald-50/50 rounded-2xl p-6 border border-emerald-100">
                      <h3 className="font-bold text-emerald-800 flex items-center gap-2 mb-3"><Target size={18}/> Strengths</h3>
                      <ul className="space-y-2 text-emerald-900/80 text-sm font-medium">
                        {reportData.swot?.strengths?.map((s, i) => <li key={i}>• {s}</li>)}
                      </ul>
                    </div>
                    <div className="bg-rose-50/50 rounded-2xl p-6 border border-rose-100">
                      <h3 className="font-bold text-rose-800 flex items-center gap-2 mb-3"><ShieldAlert size={18}/> Weaknesses</h3>
                      <ul className="space-y-2 text-rose-900/80 text-sm font-medium">
                        {reportData.swot?.weaknesses?.map((s, i) => <li key={i}>• {s}</li>)}
                      </ul>
                    </div>
                    <div className="bg-blue-50/50 rounded-2xl p-6 border border-blue-100">
                      <h3 className="font-bold text-blue-800 flex items-center gap-2 mb-3"><Lightbulb size={18}/> Opportunities</h3>
                      <ul className="space-y-2 text-blue-900/80 text-sm font-medium">
                        {reportData.swot?.opportunities?.map((s, i) => <li key={i}>• {s}</li>)}
                      </ul>
                    </div>
                    <div className="bg-amber-50/50 rounded-2xl p-6 border border-amber-100">
                      <h3 className="font-bold text-amber-800 flex items-center gap-2 mb-3"><ShieldAlert size={18}/> Threats</h3>
                      <ul className="space-y-2 text-amber-900/80 text-sm font-medium">
                        {reportData.swot?.threats?.map((s, i) => <li key={i}>• {s}</li>)}
                      </ul>
                    </div>
                </div>
              </div>
          )}

          {chartData.length > 0 && (
             <div className="bg-white p-8 rounded-3xl shadow-sm border border-slate-100 print:break-inside-avoid">
               <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-slate-900"><BarChart className="text-indigo-500" /> Longitudinal Performance Tracking</h2>
               <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.5} />
                      <XAxis dataKey="name" tick={{fill: '#64748b'}} />
                      <YAxis tick={{fill: '#64748b'}} />
                      <Tooltip contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}/>
                      <Line type="monotone" dataKey="score" name="Answer Content (0-10)" stroke="#6366f1" strokeWidth={3} dot={{r: 4}} activeDot={{r: 6}} />
                      <Line type="monotone" dataKey="fluency" name="Fluency Profiling (0-10)" stroke="#10b981" strokeWidth={3} dot={{r: 4}} />
                    </LineChart>
                  </ResponsiveContainer>
               </div>
            </div>
          )}

          <div className="space-y-8 print:break-before-page">
            <h2 className="text-2xl font-bold text-slate-900 mt-2">Answer Transcript History</h2>
            {reportData.transcript.map((item, i) => (
              <div key={i} className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden print:break-inside-avoid">
                <div className="bg-slate-50 p-6 border-b border-slate-100">
                  <h3 className="font-bold text-slate-800 flex items-start gap-3">
                    <span className="bg-indigo-100 text-indigo-700 rounded-full w-6 h-6 flex items-center justify-center text-sm shrink-0 mt-0.5">Q</span>
                    {item.question}
                  </h3>
                </div>
                <div className="p-6">
                  <p className="text-slate-600 mb-6 flex items-start gap-3">
                    <span className="bg-slate-100 text-slate-600 rounded-full w-6 h-6 flex items-center justify-center text-sm shrink-0 mt-0.5">A</span>
                    <span className="italic">"{item.answer || '[No audio response detected]'}"</span>
                  </p>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/50 rounded-xl p-5 mb-4 border border-slate-100">
                    <div>
                      <h4 className="font-semibold text-emerald-700 flex items-center gap-2 mb-2 text-sm"><CheckCircle className="w-4 h-4" /> Strong Aspects</h4>
                      <ul className="space-y-1">
                        {item.evaluation?.strengths?.map((s, idx) => <li key={idx} className="text-sm text-slate-700 pl-4 relative before:content-[''] before:w-1.5 before:h-1.5 before:bg-emerald-400 before:rounded-full before:absolute before:left-0 before:top-2">{s}</li>)}
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold text-rose-700 flex items-center gap-2 mb-2 text-sm"><BarChart className="w-4 h-4" /> Technical Criticisms</h4>
                      <ul className="space-y-1">
                        {item.evaluation?.weaknesses?.map((w, idx) => <li key={idx} className="text-sm text-slate-700 pl-4 relative before:content-[''] before:w-1.5 before:h-1.5 before:bg-rose-400 before:rounded-full before:absolute before:left-0 before:top-2">{w}</li>)}
                      </ul>
                    </div>
                  </div>
                  
                  {item.evaluation?.maesaData?.metrics && (
                    <div className="flex flex-wrap gap-4 text-xs font-bold uppercase tracking-wider text-slate-500 pt-4 border-t border-slate-100">
                      <span className="bg-indigo-50 text-indigo-700 px-3 py-1 rounded-md">Score: {item.evaluation.maesaData.metrics.final_score}/10</span>
                      <span className="bg-emerald-50 text-emerald-700 px-3 py-1 rounded-md">Fluency: {item.evaluation.maesaData.metrics.fluency}/10</span>
                      {item.evaluation.asrAnalysis?.wpm && <span className="bg-slate-100 border border-slate-200 px-3 py-1 rounded-md">Pacing: {item.evaluation.asrAnalysis.wpm} WPM</span>}
                      {item.evaluation.asrAnalysis?.voice_emotion?.emotion && <span className="bg-blue-50 text-blue-700 px-3 py-1 rounded-md">Tone: {item.evaluation.asrAnalysis.voice_emotion.emotion}</span>}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Interview View
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex flex-col items-center py-6 px-4 font-sans">
      <div className="w-full max-w-6xl mb-6 flex justify-between items-center bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
        <h2 className="font-bold tracking-tight text-slate-800 text-lg flex items-center gap-2">
          <Mic className="w-5 h-5 text-blue-500" /> Interview Session Active
        </h2>
        {currentRoundIdx < ROUNDS.length && (
          <div className="flex gap-2 items-center bg-blue-50 px-4 py-2 rounded-full text-blue-700 text-sm font-semibold uppercase tracking-wider">
            Round: {ROUNDS[currentRoundIdx].type} ({questionsAskedInRound + 1}/{ROUNDS[currentRoundIdx].count})
          </div>
        )}
      </div>

      <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-3 gap-8">
        
        {/* Left Col - AI Face */}
        <div className="bg-white rounded-3xl shadow-xl shadow-slate-200/50 p-8 flex flex-col items-center justify-center lg:h-[600px] border border-slate-100 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-blue-50/50 to-transparent pointer-events-none"></div>
          <AnimatedFace emotionData={emotionData} />
          
          <video ref={videoRef} autoPlay muted playsInline className="w-32 h-32 rounded-full object-cover shadow-inner border-4 border-slate-100 absolute top-4 left-4" />
          
          <h2 className="mt-8 text-2xl font-bold capitalize text-slate-800 tracking-tight">AI Interviewer</h2>
          <p className="text-slate-500 mt-2 font-medium">Listening to your response...</p>
          
          <div className="mt-12 w-full max-w-xs space-y-3">
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div 
                className="h-full bg-gradient-to-r from-blue-400 to-indigo-500 transition-all duration-500" 
                style={{ width: `${((currentRoundIdx * 3 + questionsAskedInRound) / 7) * 100}%` }}
              ></div>
            </div>
            <div className="flex justify-between text-xs text-slate-400 font-bold uppercase tracking-wider">
              <span>Progress</span>
              <span>7 Total Questions</span>
            </div>
          </div>
        </div>

        {/* Right Col - Chat */}
        <div className="lg:col-span-2 bg-white rounded-3xl shadow-xl shadow-slate-200/50 flex flex-col h-[600px] border border-slate-100 overflow-hidden">
          <div className="flex-1 overflow-y-auto p-8 space-y-6 bg-slate-50/30">
            {messages.map((m, i) => (
              <div key={i} className={`flex flex-col ${m.type === 'system' ? 'items-start' : 'items-end'}`}>
                <div className={`p-5 rounded-2xl max-w-[85%] shadow-sm ${m.type === 'system' ? 'bg-white border border-slate-100 text-slate-800 rounded-tl-none font-medium text-lg leading-relaxed' : 'bg-gradient-to-br from-indigo-50 leading-relaxed text-indigo-900 border border-indigo-100 rounded-tr-none'}`}>
                  <p>{m.text}</p>
                </div>
                
                {m.feedback && (
                  <div className="mt-3 w-[85%] bg-white border border-emerald-100 rounded-2xl p-4 shadow-sm text-sm">
                    <div className="flex items-center gap-2 mb-3 font-semibold text-emerald-800 bg-emerald-50 w-fit px-3 py-1 rounded-full">
                      <span>Score: {m.feedback.maesaData?.metrics?.final_score || m.feedback.score}/10</span>
                      {m.feedback.asrAnalysis && <span className="ml-2 pl-2 border-l border-emerald-200">Rate: {m.feedback.asrAnalysis.wpm}wpm</span>}
                    </div>
                    <div className="space-y-3 pl-2">
                       {m.feedback.strengths?.length > 0 && <div className="text-slate-600"><strong className="text-emerald-700">+</strong> {m.feedback.strengths[0]}</div>}
                       {m.feedback.weaknesses?.length > 0 && <div className="text-slate-600"><strong className="text-rose-700">-</strong> {m.feedback.weaknesses[0]}</div>}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="p-6 bg-white border-t border-slate-100 flex justify-center">
            {!isRecording ? (
              <button onClick={startRecording} className="bg-gradient-to-r from-rose-500 to-red-600 text-white rounded-full px-8 py-4 shadow-xl shadow-rose-500/30 transition-all hover:scale-105 active:scale-95 flex items-center gap-3 font-bold text-lg w-full max-w-sm justify-center group">
                <div className="bg-white/20 p-2 rounded-full group-hover:animate-pulse">
                  <Mic size={24} />
                </div>
                Hold to Answer
              </button>
            ) : (
              <button onClick={stopRecording} className="bg-slate-800 hover:bg-slate-900 text-white rounded-full px-8 py-4 shadow-xl shadow-slate-900/20 transition-all hover:scale-105 active:scale-95 flex items-center gap-3 font-bold text-lg w-full max-w-sm justify-center animate-pulse">
                <Square size={24} fill="currentColor" /> Stop Recording
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
