import { requireClient } from '../lib/supabaseClient'
import { toMessage } from '../lib/messages'

export async function listWorkUnits() {
  const { data, error } = await requireClient()
    .from('work_units')
    .select('*')
    .order('name')
  if (error) throw new Error(toMessage(error))
  return data
}

export async function saveWorkUnit({ id, name, description }) {
  const payload = { name: name.trim(), description: description.trim() }
  const query = requireClient().from('work_units')
  const { data, error } = id
    ? await query.update(payload).eq('id', id).select('id')
    : await query.insert(payload).select('id')
  if (error) throw new Error(toMessage(error))
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function setWorkUnitActive(id, active) {
  const { data, error } = await requireClient().from('work_units').update({ active }).eq('id', id).select('id')
  if (error) throw new Error(toMessage(error))
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}
