import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend
} from 'recharts';

import {
  LayoutDashboard, BarChart3, Settings, LogOut, PlusCircle, CheckCircle,
  Link2, Trash2, Eye, EyeOff, MessageSquare, Power, Plus, X, Zap, ShieldCheck
} from 'lucide-react';

// ── BRANDING CONFIGURATION ──
const APP_NAME = "FeedPulse"; 
const APP_LOGO = <Zap size={32} className="text-white fill-white" />; 

export default function HodDashboard({ profile, onLogout }) {
  const [activeTab, setActiveTab] = useState('overview');
  const [assignments, setAssignments] = useState([]);
  const [facultyList, setFacultyList] = useState([]);
  const [subjectList, setSubjectList] = useState([]);
  const [allResponses, setAllResponses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState(null);

  const [newFaculty, setNewFaculty] = useState({ name: '', email: '', department: profile?.department || 'AI' });
  const [newSubject, setNewSubject] = useState({ name: '', code: '' });
  const [newLink, setNewLink] = useState({ faculty_id: '', subject_id: '', semester: 8 });

  const [questionBuilderOpen, setQuestionBuilderOpen] = useState(null);
  const [questions, setQuestions] = useState(['']);
  const [existingQuestions, setExistingQuestions] = useState({});

  const [analyticsData, setAnalyticsData] = useState([]);
  const [sentimentData, setSentimentData] = useState([]);
  const [selectedFaculty, setSelectedFaculty] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('');

  useEffect(() => { loadBaseData(); }, []);
  useEffect(() => { calculateAnalytics(); }, [selectedFaculty, selectedSubject, allResponses]);

  const showToast = (msg, type = 'error') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3500);
  };

  const loadBaseData = async () => {
    const { data: assignData } = await supabase
      .from('assignments')
      .select(`id, is_active, target_semester, faculty:faculty_id(name), subject:subject_id(name)`);
    if (assignData) setAssignments(assignData);

    const { data: fData } = await supabase.from('faculty').select('id, name');
    if (fData) setFacultyList(fData);

    const { data: sData } = await supabase.from('subjects').select('id, name');
    if (sData) setSubjectList(sData);

    const { data: respData } = await supabase
      .from('question_responses')
      .select(`
        id, question_text, text_detected, sentiment, confidence, created_at,
        feedbacks(id, teacher_name, subject_name, student_name, student_section)
      `)
      .order('created_at', { ascending: false });
    if (respData) setAllResponses(respData);

    const { data: qData } = await supabase.from('session_questions').select('*').order('order_index');
    if (qData) {
      const grouped = qData.reduce((acc, q) => {
        if (!acc[q.assignment_id]) acc[q.assignment_id] = [];
        acc[q.assignment_id].push(q);
        return acc;
      }, {});
      setExistingQuestions(grouped);
    }
  };

  const clean = (str) => str ? String(str).replace(/\./g, '').trim().toLowerCase() : '';

  const calculateAnalytics = () => {
    if (!allResponses || allResponses.length === 0) return;

    const filtered = allResponses.filter(r => {
      const fb = Array.isArray(r.feedbacks) ? r.feedbacks[0] : r.feedbacks;
      const matchF = !selectedFaculty || clean(fb?.teacher_name) === clean(selectedFaculty);
      const matchS = !selectedSubject || clean(fb?.subject_name) === clean(selectedSubject);
      return matchF && matchS;
    });

    const qGrouping = filtered.reduce((acc, r) => {
      const key = r.question_text || 'Unknown';
      if (!acc[key]) acc[key] = { name: key, positive: 0, count: 0 };
      acc[key].count += 1;
      if (r.sentiment === 'Positive') acc[key].positive += 1;
      return acc;
    }, {});

    setAnalyticsData(Object.values(qGrouping).map(item => ({
      name: item.name.length > 25 ? item.name.substring(0, 25) + '...' : item.name,
      fullQuestion: item.name,
      positiveRate: Math.round((item.positive / item.count) * 100),
      count: item.count
    })));

    const pos = filtered.filter(r => r.sentiment === 'Positive').length;
    const neu = filtered.filter(r => r.sentiment === 'Neutral').length;
    const neg = filtered.filter(r => r.sentiment === 'Negative').length;
    const sentArr = [];
    if (pos > 0) sentArr.push({ name: 'Positive', value: pos, color: '#10b981' });
    if (neu > 0) sentArr.push({ name: 'Neutral', value: neu, color: '#f59e0b' });
    if (neg > 0) sentArr.push({ name: 'Negative', value: neg, color: '#ef4444' });
    setSentimentData(sentArr);
  };

  const totalResponses = allResponses.length;
  const posCount = allResponses.filter(r => r.sentiment === 'Positive').length;
  const posPercent = totalResponses > 0 ? Math.round((posCount / totalResponses) * 100) : 0;
  const satisfactionLabel = posPercent >= 75 ? 'Excellent' : posPercent >= 55 ? 'Good' : posPercent >= 35 ? 'Average' : 'Needs Work';
  const satisfactionColor = posPercent >= 75 ? 'emerald' : posPercent >= 55 ? 'blue' : posPercent >= 35 ? 'amber' : 'rose';

  const filteredResponses = allResponses.filter(r => {
    const fb = Array.isArray(r.feedbacks) ? r.feedbacks[0] : r.feedbacks;
    const matchF = !selectedFaculty || clean(fb?.teacher_name) === clean(selectedFaculty);
    const matchS = !selectedSubject || clean(fb?.subject_name) === clean(selectedSubject);
    return matchF && matchS;
  });

  const saveQuestions = async () => {
    const valid = questions.map(q => q.trim()).filter(Boolean);
    if (valid.length < 2) { showToast('Add at least 2 questions.'); return; }
    setLoading(true);
    try {
      await supabase.from('session_questions').delete().eq('assignment_id', questionBuilderOpen);
      const rows = valid.map((text, i) => ({ assignment_id: questionBuilderOpen, question_text: text, order_index: i }));
      await supabase.from('session_questions').insert(rows);
      setQuestionBuilderOpen(null);
      loadBaseData();
      showToast('Questions saved!', 'success');
    } catch (err) { showToast(err.message); } finally { setLoading(false); }
  };

  const handleAddFaculty = async (e) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from('faculty').insert([newFaculty]);
    if (error) showToast(error.message);
    else { showToast('Faculty enrolled!', 'success'); setNewFaculty({ name: '', email: '', department: 'AI' }); }
    loadBaseData();
    setLoading(false);
  };

  const handleAddSubject = async (e) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from('subjects').insert([newSubject]);
    if (error) showToast(error.message);
    else { showToast('Subject registered!', 'success'); setNewSubject({ name: '', code: '' }); }
    loadBaseData();
    setLoading(false);
  };

  const handleCreateAssignment = async (e) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from('assignments').insert([{ faculty_id: newLink.faculty_id, subject_id: newLink.subject_id, target_semester: newLink.semester, is_active: false }]);
    if (error) showToast(error.message);
    else showToast('Session created!', 'success');
    loadBaseData();
    setLoading(false);
  };

  const toggleSession = async (id, currentStatus) => {
    if (!currentStatus && (!existingQuestions[id] || existingQuestions[id].length < 2)) {
      showToast('Add at least 2 questions first.'); return;
    }
    await supabase.from('assignments').update({ is_active: !currentStatus }).eq('id', id);
    loadBaseData();
  };

  const handleDeassign = async (id) => {
    if (window.confirm('Delete this assignment?')) {
      await supabase.from('assignments').delete().eq('id', id);
      loadBaseData();
    }
  };

  return (
    <div className="min-h-screen bg-[#020617] text-slate-200 flex font-sans">
      {toast && <div className={`fixed top-6 right-6 z-50 px-6 py-4 rounded-2xl font-bold text-sm shadow-2xl flex items-center gap-3 ${toast.type === 'success' ? 'bg-emerald-600' : 'bg-rose-600'} text-white`}>{toast.msg}<button onClick={() => setToast(null)}>✕</button></div>}

      {questionBuilderOpen && (
        <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl p-8 w-full max-w-lg shadow-2xl">
            <h3 className="text-white font-black text-lg mb-6">Question Builder</h3>
            <div className="space-y-3 max-h-[400px] overflow-y-auto pr-1">
              {questions.map((q, i) => (
                <div key={i} className="flex gap-2">
                  <div className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 flex gap-3 focus-within:border-blue-500">
                    <span className="text-blue-500 font-black text-xs">Q{i + 1}</span>
                    <input value={q} onChange={(e) => { const u = [...questions]; u[i] = e.target.value; setQuestions(u); }} className="bg-transparent text-white text-sm outline-none flex-1" maxLength={200}/>
                  </div>
                  <button onClick={() => setQuestions(questions.filter((_, idx) => idx !== i))} className="text-slate-600 hover:text-rose-400"><X size={18}/></button>
                </div>
              ))}
            </div>
            <button onClick={() => setQuestions([...questions, ''])} className="mt-4 w-full py-3 border border-dashed border-slate-700 rounded-xl text-slate-500 hover:text-blue-400 flex justify-center gap-2 text-sm"><Plus size={16}/> Add Question</button>
            <div className="flex gap-3 mt-6">
              <button onClick={() => setQuestionBuilderOpen(null)} className="flex-1 py-3 bg-slate-800 rounded-xl text-xs font-black uppercase text-slate-400">Cancel</button>
              <button onClick={saveQuestions} disabled={loading} className="flex-1 py-3 bg-blue-600 rounded-xl text-xs font-black uppercase text-white disabled:opacity-50">Save</button>
            </div>
          </div>
        </div>
      )}

      {/* ── SIDEBAR ── */}
      <aside className="w-72 border-r border-slate-800/50 p-8 flex flex-col bg-[#020617]">
        <div className="mb-10 flex items-center gap-4">
          <div className="w-14 h-14 bg-blue-600 rounded-2xl flex items-center justify-center shadow-lg shadow-blue-600/40">
            {APP_LOGO}
          </div>
          <h1 className="text-3xl font-black text-white italic tracking-tighter uppercase">
            {APP_NAME}
          </h1>
        </div>
        <div className="mb-8 p-4 bg-slate-900 border border-slate-800 rounded-2xl">
          <p className="text-white font-bold text-sm">{profile?.full_name || 'HOD'}</p>
          <p className="text-slate-500 text-[10px] uppercase tracking-widest">{profile?.department} Admin</p>
        </div>
        <nav className="space-y-3 flex-1">
          <NavBtn icon={<LayoutDashboard size={18}/>} label="Overview" active={activeTab === 'overview'} onClick={() => setActiveTab('overview')}/>
          <NavBtn icon={<Power size={18}/>} label="Sessions" active={activeTab === 'control'} onClick={() => setActiveTab('control')}/>
          <NavBtn icon={<BarChart3 size={18}/>} label="Analytics" active={activeTab === 'analytics'} onClick={() => setActiveTab('analytics')}/>
          <NavBtn icon={<Settings size={18}/>} label="Manage System" active={activeTab === 'manage'} onClick={() => setActiveTab('manage')}/>
        </nav>
        <button onClick={onLogout} className="mt-auto flex items-center gap-3 p-4 text-slate-500 hover:text-white font-black text-[10px] uppercase border border-slate-800 rounded-2xl transition-all hover:bg-rose-500/10"><LogOut size={14}/> Sign Out</button>
      </aside>

      <main className="flex-1 p-12 overflow-y-auto relative">
        
        {/* ── TOP RIGHT BADGE (MOVED HIGHER) ── */}
        <div className="absolute top-6 right-12 z-10 flex items-center gap-3 bg-emerald-500/10 text-emerald-400 px-8 py-4 rounded-full border border-emerald-500/20 shadow-2xl shadow-emerald-900/30 backdrop-blur-md">
          <ShieldCheck size={24} className="fill-emerald-400/20" />
          <span className="text-[12px] font-black uppercase tracking-[0.2em]">HOD Access</span>
        </div>

        {activeTab === 'overview' && (
          <div className="space-y-8 mt-4">
            <div className="grid grid-cols-3 gap-6">
              <StatCard label="Live Sessions" value={assignments.filter(a => a.is_active).length} sub="Active now" color="blue"/>
              <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl">
                <p className="text-[10px] font-black uppercase text-slate-500 mb-4">Dept Satisfaction</p>
                <h3 className={`text-4xl font-black text-${satisfactionColor}-400 mb-3`}>{totalResponses > 0 ? satisfactionLabel : '—'}</h3>
                <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden"><div className={`bg-${satisfactionColor}-500 h-full`} style={{ width: `${posPercent}%` }}/></div>
                <p className="text-slate-600 text-[10px] mt-2">{posPercent}% positive responses</p>
              </div>
              <StatCard label="Total Data" value={totalResponses} sub="Question entries" color="rose"/>
            </div>
            <div className="bg-slate-900/40 border border-slate-800 rounded-3xl overflow-hidden">
              <div className="p-6 border-b border-slate-800"><h3 className="text-white font-black text-sm uppercase">Quick Status</h3></div>
              <div className="divide-y divide-slate-800/40">
                {assignments.slice(0, 5).map(a => (
                  <div key={a.id} className="px-6 py-4 flex items-center justify-between">
                    <div><p className="text-white font-bold text-sm">{a.faculty?.name}</p><p className="text-slate-500 text-xs">{a.subject?.name}</p></div>
                    <span className={`px-3 py-1 rounded-full text-[9px] font-black uppercase ${a.is_active ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-800 text-slate-500'}`}>{a.is_active ? '● Live' : '○ Off'}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'control' && (
          <div className="bg-slate-900/40 border border-slate-800 rounded-3xl overflow-hidden mt-4">
            <table className="w-full text-left">
              <thead className="bg-slate-950/50 text-[10px] uppercase font-black text-slate-500">
                <tr><th className="px-8 py-5">Faculty</th><th className="px-8 py-5">Subject</th><th className="px-8 py-5">Questions</th><th className="px-8 py-5 text-right">Controls</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-800/30">
                {assignments.map(item => (
                  <tr key={item.id} className="hover:bg-blue-600/5 transition-all">
                    <td className="px-8 py-6 font-bold text-white text-sm">{item.faculty?.name}</td>
                    <td className="px-8 py-6 text-slate-400 text-xs font-bold uppercase">{item.subject?.name} <span className="text-slate-700 ml-2">S{item.target_semester}</span></td>
                    <td className="px-8 py-6"><button onClick={() => { setQuestions((existingQuestions[item.id] || []).map(q => q.question_text)); setQuestionBuilderOpen(item.id); }} className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase ${(existingQuestions[item.id] || []).length >= 2 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}><MessageSquare size={12}/>{(existingQuestions[item.id] || []).length} set</button></td>
                    <td className="px-8 py-6 text-right"><button onClick={() => toggleSession(item.id, item.is_active)} className={`px-5 py-2 rounded-full font-black text-[9px] uppercase ${item.is_active ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-slate-800 text-slate-400'}`}>{item.is_active ? '● Live — Stop' : '○ Go Live'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'analytics' && (
          <div className="space-y-8 mt-4">
            <div className="flex gap-4 p-2 bg-slate-900/50 border border-slate-800 rounded-3xl w-max backdrop-blur-md">
              <div className="flex flex-col px-6 border-r border-slate-800"><span className="text-[8px] font-black text-blue-500 uppercase mb-1">Faculty</span><select value={selectedFaculty} onChange={(e) => { setSelectedFaculty(e.target.value); setSelectedSubject(''); }} className="bg-transparent text-white text-xs font-bold outline-none cursor-pointer"><option value="">All Faculty</option>{facultyList.map(f => <option key={f.id} value={f.name} className="bg-[#020617]">{f.name}</option>)}</select></div>
              <div className="flex flex-col px-6"><span className="text-[8px] font-black text-slate-500 uppercase mb-1">Subject</span><select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)} className="bg-transparent text-white text-xs font-bold outline-none cursor-pointer" disabled={!selectedFaculty}><option value="">{selectedFaculty ? 'All Subjects' : 'Select Faculty First'}</option>{assignments.filter(a => clean(a.faculty?.name) === clean(selectedFaculty)).map((a, i) => <option key={i} value={a.subject?.name} className="bg-[#020617]">{a.subject?.name}</option>)}</select></div>
            </div>
            
            <div className="grid grid-cols-2 gap-8">
              {/* ✅ SCROLLABLE CHART CONTAINER FOR 40+ QUESTIONS */}
              <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl h-[450px] flex flex-col">
                <h3 className="text-xs font-black uppercase text-slate-500 mb-6 text-center tracking-widest font-sans">Per-Question Positive Rate (%)</h3>
                <div className="flex-1 overflow-y-auto pr-3 custom-scrollbar">
                   {/* This div height scales with data size */}
                   <div style={{ height: `${Math.max(300, analyticsData.length * 50)}px`, width: '100%' }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={analyticsData} layout="vertical" margin={{ left: 10, right: 30 }}>
                        <defs><linearGradient id="barGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/><stop offset="95%" stopColor="#10b981" stopOpacity={0.2}/></linearGradient></defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={true} vertical={false}/>
                        <YAxis dataKey="name" type="category" stroke="#475569" fontSize={10} width={80} />
                        <XAxis type="number" domain={[0, 100]} stroke="#475569" fontSize={10} tickFormatter={v => `${v}%`}/>
                        <Tooltip contentStyle={{ backgroundColor: '#020617', borderRadius: '16px', border: '1px solid #1e293b' }} formatter={(val, name, props) => [`${val}%`, props.payload.fullQuestion]}/>
                        <Bar dataKey="positiveRate" fill="url(#barGrad)" radius={[0, 8, 8, 0]} barSize={24}/>
                      </BarChart>
                    </ResponsiveContainer>
                   </div>
                </div>
              </div>

              <ChartWrapper title="Sentiment Mix">
                <PieChart>
                  <Pie data={sentimentData} innerRadius={65} outerRadius={85} paddingAngle={8} dataKey="value" stroke="none" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>{sentimentData.map((entry, i) => <Cell key={i} fill={entry.color}/>)}</Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#020617', borderRadius: '12px' }}/>
                  <Legend iconType="circle"/>
                </PieChart>
              </ChartWrapper>
            </div>

            <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl">
              <div className="flex items-center justify-between mb-6"><div className="flex items-center gap-3 text-blue-500 font-black text-[10px] uppercase tracking-widest"><MessageSquare size={16}/> Student Feedback Transcripts</div><span className="text-slate-600 text-xs">{filteredResponses.length} responses</span></div>
              <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
                {filteredResponses.length === 0 ? <p className="text-slate-600 italic text-center py-8">No responses found.</p> : filteredResponses.map((r, i) => <ResponseItem key={r.id || i} item={r}/>)}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'manage' && (
          <div className="space-y-8 mt-4">
            <div className="grid grid-cols-3 gap-6">
              {/* Enroll Faculty */}
              <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl">
                <div className="text-blue-500 font-black text-[9px] uppercase mb-6 flex gap-2"><PlusCircle size={18}/> Enroll Faculty</div>
                <form onSubmit={handleAddFaculty} className="space-y-4">
                  <MgmtInput label="Name" value={newFaculty.name} onChange={(e) => setNewFaculty({...newFaculty, name: e.target.value})} placeholder="e.g. Dr. Arati Sharma" />
                  <MgmtInput label="Email" value={newFaculty.email} onChange={(e) => setNewFaculty({...newFaculty, email: e.target.value})} placeholder="e.g. arati.sharma@college.net" />
                  <button type="submit" className="w-full bg-blue-600 py-3 rounded-xl text-[9px] font-black uppercase text-white shadow-lg">Enroll</button>
                </form>
              </div>

              {/* Register Subject */}
              <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl">
                <div className="text-emerald-500 font-black text-[9px] uppercase mb-6 flex gap-2"><CheckCircle size={18}/> New Subject</div>
                <form onSubmit={handleAddSubject} className="space-y-4">
                  <MgmtInput label="Name" value={newSubject.name} onChange={(e) => setNewSubject({...newSubject, name: e.target.value})} placeholder="e.g. Machine Learning" />
                  <MgmtInput label="Code" value={newSubject.code} onChange={(e) => setNewSubject({...newSubject, code: e.target.value})} placeholder="e.g. AI-801" />
                  <button type="submit" className="w-full bg-emerald-600 py-3 rounded-xl text-[9px] font-black uppercase text-white shadow-lg">Register</button>
                </form>
              </div>

              {/* Create Assignment */}
              <div className="bg-slate-900/40 border border-dashed border-blue-500/30 p-8 rounded-3xl">
                <div className="text-blue-400 font-black text-[9px] uppercase mb-6 flex gap-2"><Link2 size={18}/> Assign Session</div>
                <form onSubmit={handleCreateAssignment} className="space-y-4">
                  <div className="flex flex-col gap-1"><label className="text-[8px] font-black uppercase text-slate-500 ml-1">Faculty</label><select className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-3 text-xs text-white" value={newLink.faculty_id} onChange={(e) => setNewLink({...newLink, faculty_id: e.target.value})} required><option value="">Select Faculty</option>{facultyList.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
                  <div className="flex flex-col gap-1"><label className="text-[8px] font-black uppercase text-slate-500 ml-1">Subject</label><select className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-3 text-xs text-white" value={newLink.subject_id} onChange={(e) => setNewLink({...newLink, subject_id: e.target.value})} required><option value="">Select Subject</option>{subjectList.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
                  <MgmtInput label="Semester" type="number" value={newLink.semester} onChange={(e) => setNewLink({...newLink, semester: e.target.value})} placeholder="e.g. 8" />
                  <button type="submit" className="w-full bg-blue-500 py-3 rounded-xl text-[9px] font-black uppercase text-white shadow-lg shadow-blue-500/20">Assign</button>
                </form>
              </div>
            </div>

            {/* Assignment Registry */}
            <div className="bg-slate-900/40 border border-slate-800 rounded-3xl overflow-hidden">
              <div className="p-6 border-b border-slate-800 flex items-center justify-between"><h3 className="text-[10px] font-black uppercase text-slate-500 tracking-widest">Assignment Registry</h3></div>
              <table className="w-full text-left">
                <thead className="bg-slate-950/50 text-[10px] uppercase font-black text-slate-600"><tr><th className="px-8 py-5">Faculty</th><th className="px-8 py-5">Subject</th><th className="px-8 py-5">Questions</th><th className="px-8 py-5 text-right">Remove</th></tr></thead>
                <tbody className="divide-y divide-slate-800/30">
                  {assignments.map(a => (
                    <tr key={a.id} className="hover:bg-rose-500/5 transition-all group">
                      <td className="px-8 py-5 text-sm font-bold text-white">{a.faculty?.name}</td>
                      <td className="px-8 py-5 text-xs text-slate-500 font-bold uppercase tracking-wider">{a.subject?.name}</td>
                      <td className="px-8 py-5 text-xs text-slate-500">{(existingQuestions[a.id] || []).length} questions</td>
                      <td className="px-8 py-5 text-right"><button onClick={() => handleDeassign(a.id)} className="p-2.5 bg-rose-500/10 text-rose-500 rounded-xl hover:bg-rose-500 hover:text-white transition-all"><Trash2 size={14}/></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

const ResponseItem = ({ item }) => {
  const [showName, setShowName] = useState(false);
  const fb = Array.isArray(item.feedbacks) ? item.feedbacks[0] : item.feedbacks;
  return (
    <div className="p-5 bg-slate-950/50 border border-slate-800 rounded-2xl hover:border-blue-500/30 transition-all">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 space-y-2">
          <p className="text-[9px] font-black text-blue-400 uppercase tracking-widest">{item.question_text || 'General Feedback'}</p>
          <p className="text-slate-200 text-sm italic leading-relaxed">"{item.text_detected || 'No transcript available'}"</p>
          <div className="flex items-center gap-3 pt-1 border-t border-slate-800/50">
            <span className="text-slate-600 text-[9px] font-bold">{fb?.teacher_name} · {fb?.subject_name}</span>
            <span className="text-slate-700 text-[9px]">·</span>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-600 text-[9px] font-bold uppercase">Student:</span>
              <span className={`text-[10px] font-bold transition-all ${showName ? 'text-blue-400' : 'text-slate-700 blur-[3px] select-none'}`}>{fb?.student_name || 'Anonymous'}</span>
              <button onClick={() => setShowName(!showName)} className="text-slate-600 hover:text-white transition-colors ml-1">{showName ? <EyeOff size={11}/> : <Eye size={11}/>}</button>
            </div>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2 shrink-0">
          <span className={`text-[10px] font-black px-3 py-1.5 rounded-xl ${item.sentiment === 'Positive' ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : item.sentiment === 'Negative' ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20' : 'bg-amber-500/10 text-amber-400 border border-amber-500/20'}`}>{item.sentiment || 'Unknown'}</span>
          <span className="text-slate-700 text-[9px]">{new Date(item.created_at).toLocaleDateString()}</span>
        </div>
      </div>
    </div>
  );
};

const NavBtn = ({ icon, label, active, onClick }) => (
  <button onClick={onClick} className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl font-bold text-xs uppercase tracking-widest transition-all ${active ? 'bg-blue-600 text-white shadow-xl shadow-blue-600/20' : 'text-slate-500 hover:bg-slate-900/50 hover:text-slate-300'}`}>{icon} {label}</button>
);

const StatCard = ({ label, value, sub, color }) => (
  <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl"><p className="text-[10px] font-black uppercase text-slate-500 mb-4">{label}</p><div className="flex items-end gap-3"><h3 className="text-5xl font-black text-white tracking-tighter">{value}</h3><span className={`text-[10px] font-bold text-${color}-500 mb-2 uppercase`}>{sub}</span></div></div>
);

const ChartWrapper = ({ title, children }) => (
  <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl h-[400px]">
    <h3 className="text-xs font-black uppercase text-slate-500 mb-6 text-center">{title}</h3>
    <div style={{ height: '300px', width: '100%' }}>
      <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
    </div>
  </div>
);

const MgmtInput = ({ label, ...props }) => (
  <div className="flex flex-col gap-1"><label className="text-[8px] font-black uppercase text-slate-500 ml-1">{label}</label><input {...props} className="bg-slate-950 border border-slate-800 rounded-xl px-4 py-3 text-xs text-white outline-none focus:border-blue-500 transition-all placeholder:text-slate-700" required/></div>
);