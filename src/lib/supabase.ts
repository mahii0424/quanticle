import { createClient } from '@supabase/supabase-js';

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL || 'https://xipwadqdlnxtbqaifede.supabase.co',
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhpcHdhZHFkbG54dGJxYWlmZWRlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE3MDIzNDksImV4cCI6MjA5NzI3ODM0OX0.fj5fHTjkzOxiPoWEprh7t-cm-R9kHFX9p6puX8a8FqY'
);
