import { createClient } from '@supabase/supabase-js'

// Supabase's publishable key is intended for browser clients.
export const supabase = createClient(
  'https://uuokgovczlhnuuqttkcw.supabase.co',
  'sb_publishable_wkjSNsCbkHx5CG0R0qLmrQ_IO7LAnwZ',
  { auth: { detectSessionInUrl: false } },
)
