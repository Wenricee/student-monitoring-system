import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

export const APP_CONFIG = {
  schoolName:
    import.meta.env.VITE_SCHOOL_NAME || 'Polytechnic University of the Philippines - Biñan Campus',
  dpoName: import.meta.env.VITE_DPO_NAME || 'Maria Santos (Data Protection Officer)',
  dpoEmail: import.meta.env.VITE_DPO_EMAIL || 'privacy@school.example.edu.ph',
  inactivityLimitMs: 30 * 60 * 1000,
};
