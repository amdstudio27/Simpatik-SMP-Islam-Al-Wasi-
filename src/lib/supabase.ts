import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  'https://kionzmyjgcjxbzuxacfp.supabase.co',
  'sb_publishable_PwXclKB1-hZ6i03NEjBRmQ_JhCPSEbt',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  },
);
