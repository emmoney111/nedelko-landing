import { createClient } from '@supabase/supabase-js';

export const VACANCY_ADMIN_LOGIN = 'admin@nedelkolomkmv.ru';

// Isolate the authenticated client from the public site and the legacy tools.
export const adminClient = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
  {
    auth: {
      persistSession: true,
      detectSessionInUrl: false,
      storageKey: 'nedelko-secure-admin',
      storage: {
        getItem: (key) => window.sessionStorage.getItem(key),
        setItem: (key, value) => window.sessionStorage.setItem(key, value),
        removeItem: (key) => window.sessionStorage.removeItem(key),
      },
    },
  },
);
