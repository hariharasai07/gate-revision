import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase.js';
import { getBrowserTimezone, getTodayInTimezone } from '../lib/dates.js';
import { ensureProfile, updateProfile } from '../services/profile.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  const loadUserProfile = useCallback(async (authUser) => {
    if (!authUser) {
      setProfile(null);
      return null;
    }
    try {
      const prof = await ensureProfile(authUser);
      setProfile(prof);
      return prof;
    } catch (err) {
      console.error('Failed to load profile:', err);
      return null;
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!mounted) return;
      if (error) {
        setAuthError(error.message);
      }
      const sess = data?.session ?? null;
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        await loadUserProfile(sess.user);
      }
      if (mounted) setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(async (_event, newSession) => {
      if (!mounted) return;
      setSession(newSession);
      setUser(newSession?.user ?? null);
      if (newSession?.user) {
        await loadUserProfile(newSession.user);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, [loadUserProfile]);

  const signIn = async (email, password) => {
    setAuthError('');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  };

  const signUp = async (email, password) => {
    setAuthError('');
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) throw error;
    return data;
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setUser(null);
    setProfile(null);
  };

  const saveProfile = async (updates) => {
    if (!user) return null;
    const updated = await updateProfile(user.id, updates);
    setProfile(updated);
    return updated;
  };

  const timezone = profile?.timezone || getBrowserTimezone();
  const today = getTodayInTimezone(timezone);

  const value = {
    isConfigured: isSupabaseConfigured,
    session,
    user,
    profile,
    timezone,
    today,
    loading,
    authError,
    signIn,
    signUp,
    signOut,
    saveProfile,
    refreshProfile: () => loadUserProfile(user),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
