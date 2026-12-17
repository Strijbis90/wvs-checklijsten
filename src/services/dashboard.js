import { requireClient } from '../lib/supabaseClient'
import { toMessage } from '../lib/messages'

async function countRows(table) {
  const { count, error } = await requireClient()
    .from(table)
    .select('id', { count: 'exact', head: true })
  if (error) throw new Error(toMessage(error))
  return count ?? 0
}

export async function loadDashboard(profile) {
  if (profile.role === 'central_admin') {
    const [units, plants, users] = await Promise.all([
      countRows('work_units'),
      countRows('treatment_plants'),
      countRows('profiles'),
    ])
    return { units, plants, users, plantsList: [] }
  }

  const client = requireClient()
  const [plantsResult, users] = await Promise.all([
    client.from('treatment_plants').select('id, name, active, description').order('name'),
    countRows('profiles'),
  ])
  if (plantsResult.error) throw new Error(toMessage(plantsResult.error))

  let unit = null
  if (profile.work_unit_id) {
    const { data, error } = await client
      .from('work_units')
      .select('id, name, description, active')
      .eq('id', profile.work_unit_id)
      .maybeSingle()
    if (error) throw new Error(toMessage(error))
    unit = data
  }

  return { units: unit ? 1 : 0, plants: plantsResult.data.length, users, plantsList: plantsResult.data, unit }
}
