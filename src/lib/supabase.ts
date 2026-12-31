import { createClient } from '@supabase/supabase-js';

const supabaseUrl = "https://geevzsdyvotmjjmlfwnx.supabase.co";
const supabaseAnonKey = "sb_publishable_qHHxpl7Rk7O7amFVVlZtHQ_spH0H0ML";

if (!supabaseUrl) {
  throw new Error(
    'Missing VITE_SUPABASE_URL environment variable. ' +
    'Add it to your .env file: VITE_SUPABASE_URL=https://your-project.supabase.co'
  );
}

if (!supabaseAnonKey) {
  throw new Error(
    'Missing VITE_SUPABASE_ANON_KEY environment variable. ' +
    'Add it to your .env file: VITE_SUPABASE_ANON_KEY=your-anon-key'
  );
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});
