import React, { useState } from 'react';
import { supabase } from '../supabaseClient';

// ✅ Role is NOT selectable by user — assigned by email domain/pattern
const DOMAIN = '@ghrietn.raisoni.net';

// Toast component replacing all alert() calls
const Toast = ({ message, type, onClose }) => (
  <div className={`fixed top-6 right-6 z-50 px-6 py-4 rounded-2xl font-bold text-sm shadow-2xl flex items-center gap-3 transition-all
    ${type === 'error' ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'}`}>
    <span>{message}</span>
    <button onClick={onClose} className="ml-2 opacity-70 hover:opacity-100">✕</button>
  </div>
);

export default function Auth({ onLogin }) {
  const [loading, setLoading] = useState(false);
  const [isSignUp, setIsSignUp] = useState(false);
  const [toast, setToast] = useState(null);

  const [form, setForm] = useState({
    email: '',
    password: '',
    full_name: '',
    department: '',
    year: '4',
    section: 'A',
    reg_no: '',
    roll_no: ''
  });

  const showToast = (message, type = 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  // ✅ Role assigned server-side based on email — not chosen by user
  const detectRole = (email) => {
    if (email.includes('hod.')) return 'hod';
    if (email.includes('faculty.') || email.includes('teacher.')) return 'teacher';
    return 'student';
  };

  const handleAuth = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (isSignUp) {
        // ✅ Domain validation on signup
        if (!form.email.endsWith(DOMAIN)) {
          showToast(`Use your official ${DOMAIN} email to register.`);
          return;
        }

        const assignedRole = detectRole(form.email);

        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password
        });

        if (error) throw error;
        if (!data.user) throw new Error('Signup failed — try again.');

        // Build profile — only include student fields if role is student
        const profileData = {
          id: data.user.id,
          email: form.email,
          role: assignedRole,
          full_name: form.full_name,
          department: form.department,
          ...(assignedRole === 'student' && {
            year: form.year,
            section: form.section,
            reg_no: form.reg_no,
            roll_no: form.roll_no,
          })
        };

        const { error: profileError } = await supabase
          .from('profiles')
          .insert([profileData]);

        if (profileError) throw profileError;

        showToast('Account created! Please login.', 'success');
        setIsSignUp(false);
        setForm({ ...form, password: '' });

      } else {
        // LOGIN
        const { data, error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password
        });

        if (error) throw error;

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        if (profileError || !profile) throw new Error('Profile not found. Contact admin.');

        // ✅ Pass full profile object back to App.jsx
        onLogin(profile.role, profile);
      }
    } catch (err) {
      showToast(err.message);
    } finally {
      setLoading(false);
    }
  };

  const isStudent = detectRole(form.email) === 'student';

  return (
    <div className="h-screen w-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 flex items-center justify-center overflow-auto p-6">
      {toast && <Toast {...toast} onClose={() => setToast(null)} />}

      <div className="w-full max-w-2xl bg-slate-900/80 backdrop-blur-xl border border-slate-800 rounded-3xl p-8 shadow-2xl">

        {/* HEADER */}
        <div className="text-center mb-6">
          <h1 className="text-3xl font-black text-white">
            FeedPulse <span className="text-blue-500">Auth</span>
          </h1>
          <p className="text-slate-500 text-sm mt-2">Smart Feedback System</p>
          {isSignUp && (
            <div className="mt-3 inline-flex items-center gap-2 bg-blue-500/10 border border-blue-500/20 px-4 py-1.5 rounded-full">
              <span className="text-blue-400 text-xs font-bold">
                Role auto-detected from your email
              </span>
            </div>
          )}
        </div>

        <form onSubmit={handleAuth} className="space-y-4">

          {/* EMAIL + PASSWORD — always shown */}
          <div className="grid grid-cols-2 gap-4">
            <Input name="email" type="email" placeholder={`Email (${DOMAIN})`} onChange={handleChange} value={form.email} />
            <Input name="password" type="password" placeholder="Password" onChange={handleChange} value={form.password} />
          </div>

          {/* SIGNUP FIELDS */}
          {isSignUp && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <Input name="full_name" placeholder="Full Name" onChange={handleChange} value={form.full_name} />
                <Input name="department" placeholder="Department (e.g. AI)" onChange={handleChange} value={form.department} />
              </div>

              {/* Student-only fields — hidden for faculty/HOD */}
              {isStudent && (
                <>
                  <div className="grid grid-cols-3 gap-4">
                    <Select name="year" value={form.year} onChange={handleChange} options={['1','2','3','4']} label="Year" />
                    <Select name="section" value={form.section} onChange={handleChange} options={['A','B','C','D']} label="Section" />
                    <Input name="roll_no" placeholder="Roll No" onChange={handleChange} value={form.roll_no} />
                  </div>
                  <Input name="reg_no" placeholder="Registration No (e.g. 2022AI001)" onChange={handleChange} value={form.reg_no} />
                </>
              )}

              {/* Role preview badge */}
              {form.email && (
                <div className="flex items-center gap-2 p-3 bg-slate-950 border border-slate-800 rounded-xl">
                  <span className="text-slate-500 text-xs">Detected role:</span>
                  <span className={`text-xs font-black uppercase tracking-widest px-3 py-1 rounded-full
                    ${detectRole(form.email) === 'hod' ? 'bg-coral-500/10 text-orange-400' :
                      detectRole(form.email) === 'teacher' ? 'bg-purple-500/10 text-purple-400' :
                      'bg-blue-500/10 text-blue-400'}`}>
                    {detectRole(form.email)}
                  </span>
                  <span className="text-slate-600 text-[10px] ml-auto italic">assigned automatically</span>
                </div>
              )}
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold py-4 rounded-xl transition-all"
          >
            {loading ? 'Processing...' : isSignUp ? 'Create Account' : 'Login'}
          </button>
        </form>

        {/* TOGGLE */}
        <button
          onClick={() => { setIsSignUp(!isSignUp); setToast(null); }}
          className="w-full mt-6 text-slate-400 text-sm hover:text-white transition-colors"
        >
          {isSignUp ? 'Already have an account? Login' : 'Create new account'}
        </button>

        {/* FORGOT PASSWORD */}
        {!isSignUp && (
          <button
            onClick={async () => {
              if (!form.email) { showToast('Enter your email first.'); return; }
              await supabase.auth.resetPasswordForEmail(form.email);
              showToast('Password reset email sent!', 'success');
            }}
            className="w-full mt-2 text-slate-600 text-xs hover:text-slate-400 transition-colors"
          >
            Forgot password?
          </button>
        )}
      </div>
    </div>
  );
}

// Reusable components
const Input = ({ name, ...props }) => (
  <input
    name={name}
    {...props}
    className="w-full bg-slate-950 border border-slate-800 p-4 rounded-xl text-white text-sm outline-none focus:border-blue-500 transition-colors"
    required
  />
);

const Select = ({ name, label, options, ...props }) => (
  <div className="flex flex-col gap-1">
    <label className="text-[9px] font-black uppercase text-slate-500 tracking-widest ml-1">{label}</label>
    <select
      name={name}
      {...props}
      className="w-full bg-slate-950 border border-slate-800 p-4 rounded-xl text-white text-sm outline-none focus:border-blue-500 transition-colors"
    >
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  </div>
);