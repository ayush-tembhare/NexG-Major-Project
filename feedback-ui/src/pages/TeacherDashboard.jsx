import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, LineChart, Line
} from 'recharts';
import {
  LayoutDashboard, LogOut, ShieldCheck, Zap,
  CheckCircle, XCircle, Users, Filter,
  ThumbsUp, ThumbsDown, Award
} from 'lucide-react';

export default function FacultyDashboard({ profile, onLogout }) {
  const [activeTab, setActiveTab] = useState('insights');
  const [loading, setLoading] = useState(true);
const APP_NAME = "FeedPulse"; 
const APP_LOGO = <Zap size={32} className="text-white fill-white" />; 

  const [assignedSubjects, setAssignedSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState('');
  const [allResponses, setAllResponses] = useState([]);
  const [allFeedbacks, setAllFeedbacks] = useState([]);

  const [analyticsData, setAnalyticsData] = useState([]);
  const [sentimentData, setSentimentData] = useState([]);
  const [trendData, setTrendData] = useState([]);
  const [batchData, setBatchData] = useState([]);
  const [topPositive, setTopPositive] = useState([]);
  const [topNegative, setTopNegative] = useState([]);
  const [facultyRecord, setFacultyRecord] = useState(null);

  const facultyName = facultyRecord?.name || profile?.full_name || '';

  useEffect(() => {
    if (profile?.id) loadFacultyData();
  }, [profile?.id]);

  useEffect(() => {
    if (allResponses.length > 0 || allFeedbacks.length > 0) runAnalytics();
  }, [selectedSubject, allResponses, allFeedbacks]);

  const loadFacultyData = async () => {
    setLoading(true);
    try {
      let faculty = null;

      const { data: byId } = await supabase
        .from('faculty')
        .select('id, name')
        .eq('user_id', profile.id)
        .single();

      if (byId) {
        faculty = byId;
      } else {
        const { data: byEmail } = await supabase
          .from('faculty')
          .select('id, name')
          .ilike('email', profile.email)
          .single();

        if (byEmail) {
          faculty = byEmail;
          await supabase
            .from('faculty')
            .update({ user_id: profile.id })
            .eq('id', byEmail.id);
        }
      }

      if (!faculty) { setLoading(false); return; }

      setFacultyRecord(faculty);
      const name = faculty.name;

      const { data: assignments } = await supabase
        .from('assignments')
        .select(`subject:subject_id(name)`)
        .eq('faculty_id', faculty.id);

      if (assignments) {
        const subs = [...new Set(assignments.map(a => a.subject?.name))].filter(Boolean);
        setAssignedSubjects(subs);
      }

      const { data: feeds } = await supabase
        .from('feedbacks')
        .select('id, subject_name, student_year, student_section, created_at')
        .eq('teacher_name', name)
        .order('created_at', { ascending: true });

      if (feeds) setAllFeedbacks(feeds);

      const feedbackIds = (feeds || []).map(f => f.id);
      if (feedbackIds.length > 0) {
        const { data: responses } = await supabase
          .from('question_responses')
          .select('*, feedbacks(subject_name, student_section, student_year, created_at)')
          .in('feedback_id', feedbackIds);

        if (responses) setAllResponses(responses);
      }
    } catch (err) {
      console.error('Load error:', err);
    } finally {
      setLoading(false);
    }
  };

  const clean = (s) => String(s || '').trim().toLowerCase();

  const runAnalytics = () => {
    const filtered = selectedSubject
      ? allResponses.filter(r => clean(r.feedbacks?.subject_name) === clean(selectedSubject))
      : allResponses;

    // Per-question sentiment count (not vibe score)
    const qGroups = filtered.reduce((acc, r) => {
      const key = r.question_text || 'Unknown';
      if (!acc[key]) acc[key] = { name: key, positive: 0, neutral: 0, negative: 0, count: 0 };
      acc[key].count += 1;
      if (r.sentiment === 'Positive') acc[key].positive += 1;
      else if (r.sentiment === 'Neutral') acc[key].neutral += 1;
      else if (r.sentiment === 'Negative') acc[key].negative += 1;
      return acc;
    }, {});

    setAnalyticsData(
      Object.values(qGroups).map(q => ({
        name: q.name.length > 28 ? q.name.substring(0, 28) + '…' : q.name,
        fullQuestion: q.name,
        positive: q.positive,
        neutral: q.neutral,
        negative: q.negative,
        positiveRate: Math.round((q.positive / q.count) * 100),
        count: q.count
      }))
    );

    // Overall sentiment
    const pos = filtered.filter(r => r.sentiment === 'Positive').length;
    const neu = filtered.filter(r => r.sentiment === 'Neutral').length;
    const neg = filtered.filter(r => r.sentiment === 'Negative').length;
    const sentArr = [];
    if (pos > 0) sentArr.push({ name: 'Positive', value: pos, color: '#10b981' });
    if (neu > 0) sentArr.push({ name: 'Neutral', value: neu, color: '#f59e0b' });
    if (neg > 0) sentArr.push({ name: 'Negative', value: neg, color: '#ef4444' });
    setSentimentData(sentArr);

    // Trend — positive rate per day
    const dayGroups = filtered.reduce((acc, r) => {
      const day = new Date(r.feedbacks?.created_at || r.created_at)
        .toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      if (!acc[day]) acc[day] = { date: day, positive: 0, count: 0 };
      acc[day].count += 1;
      if (r.sentiment === 'Positive') acc[day].positive += 1;
      return acc;
    }, {});
    setTrendData(Object.values(dayGroups).map(d => ({
      date: d.date,
      rate: Math.round((d.positive / d.count) * 100)
    })));

    // Batch — per section sentiment
    const secGroups = filtered.reduce((acc, r) => {
      const sec = `Sec ${r.feedbacks?.student_section || '?'}`;
      if (!acc[sec]) acc[sec] = { section: sec, positive: 0, neutral: 0, negative: 0, count: 0 };
      acc[sec].count += 1;
      if (r.sentiment === 'Positive') acc[sec].positive += 1;
      else if (r.sentiment === 'Neutral') acc[sec].neutral += 1;
      else if (r.sentiment === 'Negative') acc[sec].negative += 1;
      return acc;
    }, {});
    setBatchData(Object.values(secGroups).map(s => ({
      ...s,
      positiveRate: Math.round((s.positive / s.count) * 100),
      neutralRate: Math.round((s.neutral / s.count) * 100),
      negativeRate: Math.round((s.negative / s.count) * 100),
    })));

    // Top positive & negative — max 3 each, sorted by sentiment
    const positives = filtered.filter(r => r.sentiment === 'Positive');
    const negatives = filtered.filter(r => r.sentiment === 'Negative');
    // Shuffle slightly to show variety, not always same 3
    setTopPositive(positives.slice(0, 3));
    setTopNegative(negatives.slice(0, 3));
  };

  // Stats — all based on sentiment, not vibe score
  const totalResponses = allResponses.length;
  const totalStudents = [...new Set(allFeedbacks.map(f => f.id))].length;
  const posCount = allResponses.filter(r => r.sentiment === 'Positive').length;
  const negCount = allResponses.filter(r => r.sentiment === 'Negative').length;
  const posPercent = totalResponses > 0 ? Math.round((posCount / totalResponses) * 100) : 0;
  const negPercent = totalResponses > 0 ? Math.round((negCount / totalResponses) * 100) : 0;

  // Satisfaction label based on positive rate
  const satisfactionLabel =
    posPercent >= 75 ? 'Excellent' :
    posPercent >= 55 ? 'Good' :
    posPercent >= 35 ? 'Average' : 'Needs Work';

  const satisfactionColor =
    posPercent >= 75 ? 'emerald' :
    posPercent >= 55 ? 'indigo' :
    posPercent >= 35 ? 'amber' : 'rose';

  if (loading) {
    return (
      <div className="min-h-screen bg-[#020617] flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-indigo-500/20 border-t-indigo-500 rounded-full animate-spin mx-auto"/>
          <p className="text-slate-500 text-xs uppercase tracking-widest font-bold">Loading your data...</p>
        </div>
      </div>
    );
  }

  return (
    
    <div className="min-h-screen bg-[#020617] text-slate-200 flex font-sans">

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
        {/* Profile chip */}
        <div className="mb-8 p-4 bg-slate-900 border border-slate-800 rounded-2xl">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/20 flex items-center justify-center text-indigo-400 font-black text-sm">
              {facultyName?.charAt(0) || 'F'}
            </div>
            <div>
              <p className="text-white font-bold text-sm leading-tight">{facultyName}</p>
              <p className="text-slate-500 text-[10px]">{profile?.department} · Faculty</p>
            </div>
          </div>
          <p className="text-slate-600 text-[9px] truncate">{profile?.email}</p>
        </div>

        <nav className="space-y-3 flex-1">
          <NavBtn icon={<LayoutDashboard size={18}/>} label="My Insights"
            active={activeTab === 'insights'} onClick={() => setActiveTab('insights')}/>
          <NavBtn icon={<Users size={18}/>} label="Batch Analytics"
            active={activeTab === 'batch'} onClick={() => setActiveTab('batch')}/>
        </nav>

        <button onClick={onLogout}
          className="mt-auto flex items-center gap-3 p-4 text-slate-500 hover:text-white font-bold text-[10px] uppercase tracking-[0.2em] border border-slate-800 rounded-2xl transition-all hover:bg-rose-500/10">
          <LogOut size={14}/> Logout
        </button>
      </aside>

      {/* MAIN */}
      <main className="flex-1 p-12 overflow-y-auto bg-gradient-to-br from-[#020617] via-[#020617] to-indigo-950/10">
        <header className="mb-10 flex justify-between items-center">
          <div>
            <h1 className="text-4xl font-black text-white tracking-tighter uppercase">
              {activeTab === 'insights' ? 'Performance Insights' : 'Batch Analytics'}
            </h1>
            <p className="text-indigo-400 text-sm font-medium italic mt-1">{facultyName}</p>
          </div>
          <div className="bg-emerald-500/10 text-emerald-400 px-5 py-2 rounded-full border border-emerald-500/20 text-[10px] font-black uppercase tracking-widest">
            <ShieldCheck size={14} className="inline mr-2"/>Faculty Access
          </div>
        </header>

        {/* Subject filter */}
        <div className="mb-8 flex gap-3 p-2 bg-slate-900/50 border border-slate-800 rounded-3xl w-max backdrop-blur-md">
          <div className="flex flex-col px-6">
            <span className="text-[8px] font-black text-indigo-500 uppercase tracking-widest mb-1">Subject</span>
            <select value={selectedSubject} onChange={(e) => setSelectedSubject(e.target.value)}
              className="bg-transparent text-white text-xs font-bold outline-none cursor-pointer">
              <option value="">All Subjects</option>
              {assignedSubjects.map(s => (
                <option key={s} value={s} className="bg-[#020617]">{s}</option>
              ))}
            </select>
          </div>
        </div>

        {/* ── INSIGHTS TAB ── */}
        {activeTab === 'insights' && (
          <div className="space-y-8">

            {/* Stat cards — no vibe score, all sentiment-based */}
            <div className="grid grid-cols-3 gap-6">

              {/* Student Satisfaction replaces Avg Vibe Score */}
              <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl relative overflow-hidden">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500 mb-4">
                  Student Satisfaction
                </p>
                <div className="flex items-end gap-2 mb-3">
                  <h3 className={`text-5xl font-black tracking-tighter text-${satisfactionColor}-400`}>
                    {satisfactionLabel}
                  </h3>
                </div>
                <div className="w-full bg-slate-950 h-2 rounded-full overflow-hidden">
                  <div
                    className={`bg-${satisfactionColor}-500 h-full rounded-full transition-all`}
                    style={{ width: `${posPercent}%` }}
                  />
                </div>
                <p className="text-slate-600 text-[10px] mt-2">{posPercent}% positive responses</p>
              </div>

              <StatCard
                label="Positive Responses"
                value={`${posCount}`}
                sub={`of ${totalResponses} total`}
                color="emerald"
                icon={<ThumbsUp size={16}/>}
              />
              <StatCard
                label="Students Submitted"
                value={totalStudents}
                sub="unique submissions"
                color="indigo"
                icon={<Award size={16}/>}
              />
            </div>

            {/* Charts */}
            <div className="grid grid-cols-2 gap-8">
              {/* Per-question positive rate bar */}
              <ChartWrapper title="Per-Question Positive Rate (%)">
                <BarChart data={analyticsData} margin={{ bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false}/>
                  <XAxis dataKey="name" stroke="#475569" fontSize={8} interval={0}
                    angle={-20} textAnchor="end" height={70} tick={{ fill: '#64748b' }}/>
                  <YAxis stroke="#475569" fontSize={10} domain={[0, 100]}
                    tickFormatter={v => `${v}%`}/>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#020617', borderRadius: '16px', border: '1px solid #1e293b' }}
                    formatter={(val, _, props) => [`${val}% positive`, props.payload.fullQuestion]}
                  />
                  <Bar dataKey="positiveRate" fill="#6366f1" radius={[8, 8, 0, 0]} barSize={36}/>
                </BarChart>
              </ChartWrapper>

              <ChartWrapper title="Overall Sentiment Distribution">
                <PieChart>
                  <Pie data={sentimentData} innerRadius={65} outerRadius={85}
                    paddingAngle={8} dataKey="value" stroke="none"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    labelLine={false}>
                    {sentimentData.map((entry, i) => <Cell key={i} fill={entry.color}/>)}
                  </Pie>
                  <Tooltip contentStyle={{ backgroundColor: '#020617', borderRadius: '12px' }}/>
                  <Legend iconType="circle"/>
                </PieChart>
              </ChartWrapper>
            </div>

            {/* Positive rate trend over time */}
            {trendData.length > 1 && (
              <ChartWrapper title="Positive Rate Trend Over Time">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false}/>
                  <XAxis dataKey="date" stroke="#475569" fontSize={9}/>
                  <YAxis stroke="#475569" fontSize={10} domain={[0, 100]}
                    tickFormatter={v => `${v}%`}/>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#020617', borderRadius: '12px', border: '1px solid #1e293b' }}
                    formatter={(val) => [`${val}%`, 'Positive Rate']}
                  />
                  <Line type="monotone" dataKey="rate" stroke="#6366f1"
                    strokeWidth={2} dot={{ fill: '#6366f1', r: 4 }} activeDot={{ r: 6 }}/>
                </LineChart>
              </ChartWrapper>
            )}

            {/* Top Positive & Areas of Concern — max 3 each */}
            <div className="grid grid-cols-2 gap-8">
              <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl">
                <div className="flex items-center gap-3 mb-6 text-emerald-500">
                  <ThumbsUp size={18}/>
                  <h3 className="text-xs font-black uppercase tracking-widest text-white">
                    Top Positive Responses
                  </h3>
                  <span className="ml-auto text-[9px] text-slate-600 font-bold">
                    {topPositive.length} shown
                  </span>
                </div>
                {topPositive.length === 0
                  ? <p className="text-slate-600 italic text-sm">No positive responses yet.</p>
                  : <ul className="space-y-3">
                      {topPositive.map((r, i) => (
                        <li key={i} className="p-4 bg-emerald-500/5 border border-emerald-500/10 rounded-2xl">
                          <p className="text-[9px] font-black text-emerald-600 uppercase mb-1 truncate">
                            {r.question_text}
                          </p>
                          <p className="text-sm italic text-emerald-100/80 leading-relaxed">
                            "{r.text_detected}"
                          </p>
                        </li>
                      ))}
                    </ul>
                }
              </div>

              <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl">
                <div className="flex items-center gap-3 mb-6 text-rose-500">
                  <ThumbsDown size={18}/>
                  <h3 className="text-xs font-black uppercase tracking-widest text-white">
                    Areas of Concern
                  </h3>
                  <span className="ml-auto text-[9px] text-slate-600 font-bold">
                    {topNegative.length} shown
                  </span>
                </div>
                {topNegative.length === 0
                  ? <p className="text-slate-600 italic text-sm">No concerns raised yet.</p>
                  : <ul className="space-y-3">
                      {topNegative.map((r, i) => (
                        <li key={i} className="p-4 bg-rose-500/5 border border-rose-500/10 rounded-2xl">
                          <p className="text-[9px] font-black text-rose-600 uppercase mb-1 truncate">
                            {r.question_text}
                          </p>
                          <p className="text-sm italic text-rose-100/80 leading-relaxed">
                            "{r.text_detected}"
                          </p>
                        </li>
                      ))}
                    </ul>
                }
              </div>
            </div>
          </div>
        )}

        {/* ── BATCH ANALYTICS TAB ── */}
        {activeTab === 'batch' && (
          <div className="space-y-8">
            <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl">
              <div className="flex items-center gap-3 mb-8 text-indigo-500">
                <Filter size={18}/>
                <h3 className="text-xs font-black uppercase tracking-widest text-white">
                  Section-wise Sentiment Breakdown
                </h3>
              </div>
              {batchData.length === 0
                ? <p className="text-slate-600 italic text-sm">No data yet.</p>
                : <div className="space-y-6">
                    {batchData
                      .sort((a, b) => b.positiveRate - a.positiveRate)
                      .map((batch, i) => (
                        <div key={i}>
                          <div className="flex justify-between items-end mb-2">
                            <span className="text-sm font-bold text-white uppercase">
                              {batch.section}
                            </span>
                            <div className="flex items-center gap-4 text-[10px] font-bold">
                              <span className="text-emerald-400">{batch.positive} Positive</span>
                              <span className="text-amber-400">{batch.neutral} Neutral</span>
                              <span className="text-rose-400">{batch.negative} Negative</span>
                              <span className="text-slate-500">{batch.count} total</span>
                            </div>
                          </div>
                          {/* Stacked sentiment bar */}
                          <div className="w-full h-3 rounded-full overflow-hidden bg-slate-950 border border-slate-800 flex">
                            <div className="bg-emerald-500 h-full transition-all"
                              style={{ width: `${batch.positiveRate}%` }}/>
                            <div className="bg-amber-500 h-full transition-all"
                              style={{ width: `${batch.neutralRate}%` }}/>
                            <div className="bg-rose-500 h-full transition-all"
                              style={{ width: `${batch.negativeRate}%` }}/>
                          </div>
                          <div className="flex gap-4 mt-1.5 text-[9px] text-slate-600">
                            <span>{batch.positiveRate}% positive</span>
                            <span>{batch.neutralRate}% neutral</span>
                            <span>{batch.negativeRate}% negative</span>
                          </div>
                        </div>
                      ))}
                  </div>
              }
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

// Helpers
const NavBtn = ({ icon, label, active, onClick }) => (
  <button onClick={onClick}
    className={`w-full flex items-center gap-4 px-6 py-4 rounded-2xl transition-all font-bold text-xs uppercase tracking-widest
      ${active ? 'bg-indigo-600 text-white shadow-xl shadow-indigo-600/20' : 'text-slate-500 hover:bg-slate-900'}`}>
    {icon} <span>{label}</span>
  </button>
);

const StatCard = ({ label, value, sub, color, icon }) => (
  <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl">
    <div className="flex items-center gap-2 mb-4">
      <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">{label}</p>
      {icon && <span className={`text-${color}-500 ml-auto`}>{icon}</span>}
    </div>
    <div className="flex items-end gap-2">
      <h3 className="text-5xl font-black text-white tracking-tighter">{value}</h3>
      <span className={`text-[10px] font-bold text-${color}-500 mb-2 uppercase`}>{sub}</span>
    </div>
  </div>
);

const ChartWrapper = ({ title, children }) => (
  <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-3xl">
    <h3 className="text-xs font-black uppercase tracking-widest text-slate-500 mb-6 text-center">{title}</h3>
    <div style={{ height: '300px', width: '100%' }}>
      <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>
    </div>
  </div>
);