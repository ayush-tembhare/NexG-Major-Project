import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient';
import Auth from './pages/Auth';
import StudentDashboard from './pages/StudentDashboard';
import FacultyDashboard from "./pages/TeacherDashboard";
import HodDashboard from './pages/HodDashboard';

function App() {
  const [currentView, setCurrentView] = useState('loading');
  const [profile, setProfile] = useState(null);

  const fetchProfile = async (userId) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();
    if (error || !data) return null;
    return data;
  };

  useEffect(() => {
  const initSession = async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      // Only fetch if we don't have a profile yet
      const p = await fetchProfile(session.user.id);
      if (p) { 
        setProfile(p); 
        setCurrentView(p.role); 
      } else {
        setCurrentView('login');
      }
    } else {
      setCurrentView('login');
    }
  };

  initSession();

  const { data: { subscription } } = supabase.auth.onAuthStateChange(
    async (event, session) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        setCurrentView('login');
      } 
      // Removed the SIGNED_IN logic here because Auth.jsx 
      // already handles the redirect via the onLogin prop.
    }
  );

  return () => subscription.unsubscribe();
}, []);

  
const handleLogout = () => {
  // 1. Instant UI switch: Clear state immediately so the user sees the login page
  setProfile(null);
  setCurrentView('login');

  // 2. Background cleanup: Tell Supabase to sign out without 'awaiting' it
  supabase.auth.signOut().catch((error) => {
    console.error("Error signing out:", error);
  });
};
  // Loading screen
  if (currentView === 'loading') {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6">
        <div className="relative flex items-center justify-center mb-8">
          <div className="absolute w-20 h-20 border-4 border-blue-500/10 border-t-blue-500 rounded-full animate-spin"></div>
          <div className="w-12 h-12 bg-blue-500/20 rounded-2xl flex items-center justify-center animate-pulse">
            <span className="text-blue-500 font-black text-xl">N</span>
          </div>
        </div>
        <div className="text-center">
          <h2 className="text-white font-black text-sm tracking-[0.3em] uppercase mb-2">NexG Engine</h2>
          <div className="flex gap-1 justify-center">
            <div className="w-1 h-1 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.3s]"></div>
            <div className="w-1 h-1 bg-blue-500 rounded-full animate-bounce [animation-delay:-0.15s]"></div>
            <div className="w-1 h-1 bg-blue-500 rounded-full animate-bounce"></div>
          </div>
          <p className="text-slate-600 text-[10px] font-bold uppercase mt-4 tracking-widest">
            Synchronizing Neural Assets...
          </p>
        </div>
      </div>
    );
  }

  // Unknown role fallback
  if (!['login', 'loading', 'student', 'teacher', 'hod'].includes(currentView)) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-400 font-bold mb-4">Unknown role: "{currentView}"</p>
          <button
            onClick={handleLogout}
            className="text-slate-400 text-sm underline"
          >
            Back to login
          </button>
        </div>
      </div>
    );
  }

  return (
    <>
      {currentView === 'login' && (
        <Auth onLogin={(role, profileData) => {
          setProfile(profileData);
          setCurrentView(role);
        }} />
      )}

      {currentView === 'student' && (
        <StudentDashboard
          profile={profile}
          onLogout={handleLogout}
        />
      )}

      {currentView === 'teacher' && (
        <FacultyDashboard
          profile={profile}
          onLogout={handleLogout}
        />
      )}

      {currentView === 'hod' && (
        <HodDashboard
          profile={profile}
          onLogout={handleLogout}
        />
      )}
    </>
  );
}

export default App;