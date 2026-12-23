import { requireClient } from '../lib/supabaseClient'
import { toMessage } from '../lib/messages'
import { isDue } from '../lib/frequency'
import { canSeeUsers, seesAllUnits } from '../lib/roles'

async function countRows(table, filter) {
  let query = requireClient()
    .from(table)
    .select('id', { count: 'exact', head: true })
  if (filter) query = filter(query)
  const { count, error } = await query
  if (error) throw new Error(toMessage(error))
  return count ?? 0
}

async function loadWorkSummary() {
  const client = requireClient()
  const [checklistsResult, runsResult, deviations] = await Promise.all([
    client
      .from('checklists')
      .select('id, name, frequency, active, treatment_plants(name), checklist_versions(status)')
      .eq('active', true),
    client
      .from('checklist_runs')
      .select('completed_at, checklist_versions(checklist_id)')
      .eq('status', 'completed')
      .order('completed_at', { ascending: false }),
    countRows('deviations', (query) => query.eq('status', 'open')),
  ])
  if (checklistsResult.error) throw new Error(toMessage(checklistsResult.error))
  if (runsResult.error) throw new Error(toMessage(runsResult.error))

  const lastByChecklist = {}
  for (const run of runsResult.data || []) {
    const checklistId = run.checklist_versions?.checklist_id
    if (checklistId && !lastByChecklist[checklistId]) lastByChecklist[checklistId] = run.completed_at
  }

  const due = (checklistsResult.data || []).filter((row) => {
    const published = (row.checklist_versions || []).some((version) => version.status === 'published')
    return published && isDue(row.frequency, lastByChecklist[row.id])
  })

  return { due, openDeviations: deviations }
}

export async function loadDashboard(profile) {
  const work = await loadWorkSummary()

  if (seesAllUnits(profile.role)) {
    const [units, plants, users] = await Promise.all([
      countRows('work_units'),
      countRows('treatment_plants'),
      canSeeUsers(profile.role) ? countRows('profiles') : Promise.resolve(0),
    ])
    return { units, plants, users, plantsList: [], ...work }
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

  return {
    units: unit ? 1 : 0,
    plants: plantsResult.data.length,
    users,
    plantsList: plantsResult.data,
    unit,
    ...work,
  }
}
