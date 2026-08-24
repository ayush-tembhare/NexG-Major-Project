import React, { useState, useRef, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { Zap } from 'lucide-react';

import {
  Video, History, LogOut, ShieldCheck,
  RotateCcw, Activity as ActivityIcon,
  Send, StopCircle, CheckCircle2, Camera,
  Upload, FileVideo, ChevronRight, ChevronLeft,
  Clock, User, BookOpen
} from 'lucide-react';

export default function StudentDashboard({ profile, onLogout }) {
  const [activeTab, setActiveTab] = useState('record');
  const [step, setStep] = useState('sessions'); // sessions | questions | success
  const APP_LOGO = <Zap size={32} className="text-white fill-white" />;
  const APP_NAME = "FeedPulse"; 
  const [activeSessions, setActiveSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [currentQIndex, setCurrentQIndex] = useState(0);
  
  // Per-question responses store
  const [responses, setResponses] = useState({}); // { [questionId]: { blob, previewUrl, aiResult } }
  
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [stream, setStream] = useState(null);
  const [timer, setTimer] = useState(0);
  const [historyItems, setHistoryItems] = useState([]);

  const videoRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordedChunks = useRef([]);
  const fileInputRef = useRef(null);
  const timerRef = useRef(null);

  useEffect(() => {
    fetchLiveSessions();
    if (activeTab === 'history') fetchHistory();
  }, [activeTab]);

  useEffect(() => {
    if (isRecording && stream && videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [isRecording, stream]);

  // Auto-stop at 2 minutes
  useEffect(() => {
    if (isRecording) {
      timerRef.current = setInterval(() => {
        setTimer(t => {
          if (t >= 119) { stopRecording(); return 0; }
          return t + 1;
        });
      }, 1000);
    } else {
      clearInterval(timerRef.current);
      setTimer(0);
    }
    return () => clearInterval(timerRef.current);
  }, [isRecording]);

  const fetchLiveSessions = async () => {
    const { data } = await supabase
      .from('assignments')
      .select(`id, faculty:faculty_id(name), subject:subject_id(name)`)
      .eq('is_active', true);
    if (data) setActiveSessions(data);
  };

  const fetchHistory = async () => {
    const { data } = await supabase
      .from('feedbacks')
      .select(`*, question_responses(*)`)
      .eq('student_id', profile.id)
      .order('created_at', { ascending: false });
    if (data) setHistoryItems(data);
  };

  const handleSelectSession = async (session) => {
    // Check if already submitted
    const { data: existing, error: checkError } = await supabase
      .from('feedbacks')
      .select('id')
      .eq('student_id', profile.id)
      .eq('assignment_id', session.id)
      .maybeSingle();

      if (checkError) {
    console.error("Connection Problem:", checkError.message);
    return;
      }

    if (existing) {
      alert('You have already submitted feedback for this session.');
      return;
    }

    // Fetch questions for this session
    const { data: qs, error: qsError } = await supabase
      .from('session_questions')
      .select('*')
      .eq('assignment_id', session.id)
      .order('order_index');

    if (qsError || !qs || qs.length === 0) {
      alert('This session has no questions set yet. Ask your HOD to add questions.');
      return;
    }

    setSelectedSession(session);
    setQuestions(qs);
    setCurrentQIndex(0);
    setResponses({});
    setStep('questions');
  };

  const currentQuestion = questions[currentQIndex];

  // --- CAMERA ---
  const startRecording = async () => {
    try {
      const userStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      setStream(userStream);
      setIsRecording(true);
      setRecordedBlob(null);
      setPreviewUrl(null);
      const recorder = new MediaRecorder(userStream);
      mediaRecorderRef.current = recorder;
      recordedChunks.current = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) recordedChunks.current.push(e.data); };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunks.current, { type: 'video/mp4' });
        setRecordedBlob(blob);
        setPreviewUrl(URL.createObjectURL(blob));
      };
      recorder.start();
    } catch { alert('Camera access denied.'); }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current) mediaRecorderRef.current.stop();
    if (stream) stream.getTracks().forEach(t => t.stop());
    setIsRecording(false);
    setStream(null);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 50_000_000) { alert('File too large. Max 50MB.'); return; }
    if (!file.type.startsWith('video/')) { alert('Please select a video file.'); return; }
    setRecordedBlob(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleRetake = () => {
    setRecordedBlob(null);
    setPreviewUrl(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Save current question response and move to next
  const handleConfirmResponse = async () => {
  if (!recordedBlob) return;
  setIsProcessing(true);

  try {
    const formData = new FormData();
    formData.append('file', recordedBlob, 'response.mp4');

    const res = await fetch(`${import.meta.env.VITE_API_URL}/predict`, {
      method: 'POST',
      body: formData
    });
    const aiData = await res.json();

    // 1. Prepare THIS question's data
    const currentResponse = {
      question_id: currentQuestion.id,
      question_text: currentQuestion.question_text,
      text_detected: aiData.text,
      sentiment: aiData.sentiment,
      confidence: aiData.confidence,
      vibe_score: parseFloat((aiData.confidence * 10).toFixed(1))
    };

    // 2. Merge with previous questions
    const updatedResponses = {
      ...responses,
      [currentQuestion.id]: currentResponse
    };
    
    // Update state so the UI reflects the progress
    setResponses(updatedResponses);

    if (currentQIndex < questions.length - 1) {
      // Move to next question
      setCurrentQIndex(i => i + 1);
      setRecordedBlob(null);
      setPreviewUrl(null);
      setIsProcessing(false);
    } else {
      // 3. Last question finished — PASS DATA DIRECTLY
      await submitAllResponses(updatedResponses); 
    }
  } catch (err) {
    alert('AI Analysis failed. Check if FastAPI is running.');
    setIsProcessing(false);
  }
};

const submitAllResponses = async (finalData) => {
  const dataToSubmit = finalData || responses;
  setIsProcessing(true);

  try {
    // 1. Insert into feedbacks
    const { data: feedback, error: fbError } = await supabase
      .from('feedbacks')
      .insert([{
        student_id: profile.id,
        student_name: profile.full_name,
        student_email: profile.email,
        student_reg_no: profile.reg_no,
        student_roll: profile.roll_no,
        student_year: profile.year,
        student_section: profile.section,
        assignment_id: selectedSession.id,
        teacher_name: selectedSession.faculty.name,
        subject_name: selectedSession.subject.name,
        is_complete: true
      }])
      .select()
      .single();

    if (fbError) {
      if (fbError.code === '23505') throw new Error("You already submitted feedback for this session.");
      throw fbError;
    }

    // 2. Insert into question_responses with SAFE sentiment
    const responseRows = Object.values(dataToSubmit).map(r => {
      let safeSenti = "Neutral";
      const s = String(r.sentiment).toLowerCase();
      if (s.includes('pos')) safeSenti = 'Positive';
      else if (s.includes('neg')) safeSenti = 'Negative';

      return {
        feedback_id: feedback.id,
        question_id: r.question_id,
        question_text: r.question_text,
        text_detected: r.text_detected,
        sentiment: safeSenti,
        confidence: r.confidence,
        vibe_score: r.vibe_score
      };
    });

    const { error: rError } = await supabase.from('question_responses').insert(responseRows);
    if (rError) throw rError;

    setStep('success');
  } catch (err) {
    alert(err.message);
  } finally {
    setIsProcessing(false);
  }
};
  const formatTime = (s) => `${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}`;

  return (
    <div className="flex min-h-screen bg-[#020617] text-slate-200 font-sans">
      {/* SIDEBAR */}
      <aside className="w-72 border-r border-slate-800/50 p-8 flex flex-col bg-[#020617]">
        <div className="mb-10 flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-600/40">
            {APP_LOGO}
          </div>
          <h1 className="text-3xl font-black text-white italic tracking-tighter uppercase">
            {APP_NAME}
          </h1>
        </div>
        {/* Profile chip — auto from Supabase, no manual entry */}
        <div className="mb-8 p-4 bg-slate-900 border border-slate-800 rounded-2xl">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 flex items-center justify-center text-blue-400 font-black text-sm">
              {profile?.full_name?.charAt(0) || 'S'}
            </div>
            <div>
              <p className="text-white font-bold text-sm leading-tight">{profile?.full_name || 'Student'}</p>
              <p className="text-slate-500 text-[10px]">Year {profile?.year} · Sec {profile?.section}</p>
            </div>
          </div>
          <p className="text-slate-600 text-[9px] font-mono truncate">{profile?.reg_no}</p>
        </div>

        <nav className="flex-1 space-y-2">
          <NavBtn icon={<Video size={18}/>} label="Feedback Hub" active={activeTab === 'record'}
            onClick={() => { setActiveTab('record'); setStep('sessions'); }} />
          <NavBtn icon={<History size={18}/>} label="My History" active={activeTab === 'history'}
            onClick={() => setActiveTab('history')} />
        </nav>

        <button onClick={onLogout} className="mt-auto flex items-center gap-3 p-4 text-slate-500 hover:text-white font-bold text-[10px] uppercase border border-slate-800 rounded-xl transition-all hover:bg-rose-500/10">
          <LogOut size={16} /> Logout
        </button>
      </aside>

      {/* MAIN */}
      <main className="flex-1 p-10 overflow-y-auto">
        <header className="flex justify-between items-center mb-10">
          <div>
            <h1 className="text-3xl font-black text-white tracking-tight">
              {activeTab === 'history' ? 'My Submissions' : 'Feedback Hub'}
            </h1>
            <p className="text-slate-500 text-xs font-black uppercase mt-1">Raisoni @AI Network</p>
          </div>
          <div className="flex items-center gap-2 bg-emerald-500/10 text-emerald-400 px-4 py-2 rounded-full border border-emerald-500/20 text-[10px] font-black uppercase">
            <ShieldCheck size={14} /> Verified · {profile?.full_name}
          </div>
        </header>

        {/* HISTORY TAB */}
        {activeTab === 'history' && (
          <div className="space-y-4">
            {historyItems.length === 0 && (
              <div className="text-center py-20 text-slate-600 italic">No submissions yet.</div>
            )}
            {historyItems.map(item => (
              <div key={item.id} className="bg-slate-900/40 border border-slate-800 p-6 rounded-2xl">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <p className="text-blue-400 text-[10px] font-black uppercase">{item.subject_name}</p>
                    <p className="text-white font-bold">{item.teacher_name}</p>
                  </div>
                  <span className="text-slate-600 text-xs">{new Date(item.created_at).toLocaleDateString()}</span>
                </div>
                <div className="space-y-2">
                  {item.question_responses?.map((r, i) => (
                    <div key={r.id} className="p-3 bg-slate-950/50 rounded-xl flex gap-3 items-start">
                      <span className="text-blue-500 font-black text-xs min-w-[20px]">Q{i+1}</span>
                      <div className="flex-1">
                        <p className="text-slate-400 text-xs mb-1">{r.question_text}</p>
                        <p className="text-slate-300 text-sm italic">"{r.text_detected}"</p>
                      </div>
                      <span className={`text-[10px] font-black px-2 py-1 rounded-lg
                        ${r.sentiment === 'Positive' ? 'bg-emerald-500/10 text-emerald-400' :
                          r.sentiment === 'Negative' ? 'bg-rose-500/10 text-rose-400' :
                          'bg-amber-500/10 text-amber-400'}`}>
                        {r.sentiment}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* RECORD TAB */}
        {activeTab === 'record' && (
          <div className="max-w-2xl mx-auto">

            {/* STEP: SESSION SELECTION */}
            {step === 'sessions' && (
              <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl">
                <h3 className="text-white font-bold mb-6 text-sm uppercase tracking-widest text-slate-400">
                  Active Sessions
                </h3>
                <div className="space-y-3">
                  {activeSessions.map(s => (
                    <button key={s.id} onClick={() => handleSelectSession(s)}
                      className="w-full p-5 bg-slate-950/50 border border-slate-800 rounded-2xl text-left hover:border-blue-500 transition-all group flex items-center justify-between">
                      <div>
                        <p className="text-blue-400 text-[10px] font-black uppercase mb-1">{s.subject?.name}</p>
                        <p className="text-white font-bold">{s.faculty?.name}</p>
                      </div>
                      <ChevronRight size={18} className="text-slate-600 group-hover:text-blue-500 transition-colors" />
                    </button>
                  ))}
                  {activeSessions.length === 0 && (
                    <p className="text-slate-500 italic text-center py-10">No live sessions right now.</p>
                  )}
                </div>
              </div>
            )}

            {/* STEP: PER-QUESTION RECORDING */}
            {step === 'questions' && currentQuestion && (
              <div className="space-y-6">
                {/* Progress bar */}
                <div className="flex items-center gap-3">
                  <div className="flex-1 bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-blue-500 h-full rounded-full transition-all"
                      style={{ width: `${((currentQIndex) / questions.length) * 100}%` }}
                    />
                  </div>
                  <span className="text-slate-400 text-xs font-bold whitespace-nowrap">
                    {currentQIndex + 1} / {questions.length}
                  </span>
                </div>

                {/* Question prompt */}
                <div className="bg-blue-500/10 border border-blue-500/20 p-6 rounded-2xl">
                  <p className="text-blue-400 text-[10px] font-black uppercase tracking-widest mb-2">
                    Question {currentQIndex + 1}
                  </p>
                  <p className="text-white font-bold text-lg leading-snug">
                    {currentQuestion.question_text}
                  </p>
                </div>

                {/* Session info */}
                <div className="flex gap-3 text-[10px] text-slate-500 font-bold uppercase">
                  <span className="flex items-center gap-1"><BookOpen size={12}/> {selectedSession?.subject?.name}</span>
                  <span className="flex items-center gap-1"><User size={12}/> {selectedSession?.faculty?.name}</span>
                </div>

                {/* Video area */}
                <div className="aspect-video bg-black rounded-3xl overflow-hidden border border-slate-800 relative">
                  {isRecording ? (
                    <>
                      <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover scale-x-[-1]" />
                      {/* Timer */}
                      <div className="absolute top-4 right-4 bg-rose-600 px-3 py-1 rounded-full text-[10px] font-black text-white flex items-center gap-2 animate-pulse">
                        <span>REC</span>
                        <span className="flex items-center gap-1"><Clock size={10}/>{formatTime(timer)}</span>
                      </div>
                      {/* 2-min warning */}
                      {timer >= 100 && (
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-amber-500/90 px-4 py-2 rounded-full text-[10px] font-black text-white">
                          Auto-stop in {120 - timer}s
                        </div>
                      )}
                    </>
                  ) : previewUrl ? (
                    <video src={previewUrl} controls className="w-full h-full object-cover" />
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-slate-800 space-y-3">
                      <FileVideo size={56} strokeWidth={1} />
                      <p className="font-black uppercase text-[10px] tracking-[0.3em]">Ready to Record</p>
                    </div>
                  )}
                </div>

                {/* Controls */}
                <div className="flex flex-col gap-3">
                  {!isRecording && !previewUrl && (
                    <div className="grid grid-cols-2 gap-3">
                      <button onClick={startRecording}
                        className="bg-blue-600 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2">
                        <Camera size={16}/> Record
                      </button>
                      <button onClick={() => fileInputRef.current.click()}
                        className="bg-slate-800 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2">
                        <Upload size={16}/> Upload Video
                      </button>
                      <input type="file" ref={fileInputRef} hidden accept="video/*" onChange={handleFileUpload} />
                    </div>
                  )}

                  {isRecording && (
                    <button onClick={stopRecording}
                      className="w-full bg-rose-600 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2">
                      <StopCircle size={16}/> Stop & Preview
                    </button>
                  )}

                  {previewUrl && !isProcessing && (
                    <div className="grid grid-cols-2 gap-3">
                      <button onClick={handleRetake}
                        className="bg-slate-800 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2">
                        <RotateCcw size={16}/> Retake
                      </button>
                      <button onClick={handleConfirmResponse}
                        className="bg-emerald-600 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest flex items-center justify-center gap-2">
                        {currentQIndex < questions.length - 1
                          ? <><ChevronRight size={16}/> Next Question</>
                          : <><Send size={16}/> Submit All</>
                        }
                      </button>
                    </div>
                  )}

                  {isProcessing && (
                    <div className="flex items-center justify-center gap-3 text-blue-400 bg-blue-500/5 py-4 rounded-2xl border border-blue-500/10">
                      <ActivityIcon className="animate-spin" size={20}/>
                      <span className="font-black text-[10px] uppercase tracking-widest">
                        {currentQIndex < questions.length - 1 ? 'Analyzing...' : 'Submitting all responses...'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Back to sessions */}
                <button onClick={() => { setStep('sessions'); setRecordedBlob(null); setPreviewUrl(null); }}
                  className="flex items-center gap-2 text-slate-600 text-xs hover:text-slate-400 transition-colors">
                  <ChevronLeft size={14}/> Back to sessions
                </button>
              </div>
            )}

            {/* STEP: SUCCESS */}
            {step === 'success' && (
              <div className="text-center bg-slate-900/40 border border-emerald-500/20 p-20 rounded-3xl">
                <CheckCircle2 size={72} className="text-emerald-500 mx-auto mb-6"/>
                <h3 className="text-2xl font-black text-white italic mb-2">All Done!</h3>
                <p className="text-slate-500 text-sm mb-2">{questions.length} responses submitted successfully.</p>
                <p className="text-slate-600 text-xs mb-10">Your feedback has been analyzed and saved.</p>
                <button onClick={() => { setStep('sessions'); fetchLiveSessions(); }}
                  className="text-blue-500 font-black text-[10px] uppercase tracking-widest hover:underline">
                  Give Feedback for Another Session
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

const NavBtn = ({ icon, label, active, onClick }) => (
  <button onClick={onClick} className={`w-full flex items-center gap-4 px-5 py-4 rounded-xl transition-all font-bold text-sm
    ${active ? 'bg-blue-600 text-white shadow-xl shadow-blue-600/20' : 'text-slate-500 hover:bg-slate-900'}`}>
    {icon} <span>{label}</span>
  </button>
);