import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://mweblluulrbjpnowqrcg.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Km3aHE7ut8rQM_33xgeg1g_H95UJIBW';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});
