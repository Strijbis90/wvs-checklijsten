import { requireClient } from '../lib/supabaseClient'
import { toMessage } from '../lib/messages'

export async function listTreatmentPlants() {
  const { data, error } = await requireClient()
    .from('treatment_plants')
    .select('*, work_units(name)')
    .order('name')
  if (error) throw new Error(toMessage(error))
  return data
}

export async function saveTreatmentPlant({ id, name, description, workUnitId }) {
  const payload = {
    name: name.trim(),
    description: description.trim(),
    work_unit_id: workUnitId,
  }
  const query = requireClient().from('treatment_plants')
  const { data, error } = id
    ? await query.update(payload).eq('id', id).select('id')
    : await query.insert(payload).select('id')
  if (error) throw new Error(toMessage(error))
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function setTreatmentPlantActive(id, active) {
  const { data, error } = await requireClient()
    .from('treatment_plants')
    .update({ active })
    .eq('id', id)
    .select('id')
  if (error) throw new Error(toMessage(error))
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}
