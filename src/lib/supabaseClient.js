import { getSupabase, supabase, supabaseConfigError } from './supabase.js'

export { supabase }
export const isSupabaseConfigured = !supabaseConfigError

export function requireClient() {
  return getSupabase()
}
