import { requireClient } from '../lib/supabaseClient'
import { toMessage } from '../lib/messages'

export async function listAudit() {
  const { data, error } = await requireClient()
    .from('audit_log')
    .select('*')
    .order('occurred_at', { ascending: false })
    .limit(100)
  if (error) throw new Error(toMessage(error))
  return data
}
