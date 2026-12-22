import { requireClient } from '../lib/supabaseClient'
import { toMessage } from '../lib/messages'

function fail(error) {
  throw new Error(toMessage(error))
}

export async function listChecklists() {
  const { data, error } = await requireClient()
    .from('checklists')
    .select('*, treatment_plants(id, name, work_unit_id, work_units(name)), checklist_versions(id, version_number, status, published_at)')
    .order('name')
  if (error) fail(error)
  return data
}

export async function getChecklist(id) {
  const { data, error } = await requireClient()
    .from('checklists')
    .select('*, treatment_plants(id, name, work_unit_id, work_units(name))')
    .eq('id', id)
    .maybeSingle()
  if (error) fail(error)
  if (!data) throw new Error('Checklijst niet gevonden.')
  return data
}

export async function createChecklist({ plantId, name, description, frequency }) {
  const { data, error } = await requireClient().rpc('create_checklist', {
    p_plant_id: plantId,
    p_name: name,
    p_description: description,
    p_frequency: frequency,
  })
  if (error) fail(error)
  return data
}

export async function setChecklistActive(id, active) {
  const { data, error } = await requireClient()
    .from('checklists')
    .update({ active })
    .eq('id', id)
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function listVersions(checklistId) {
  const { data, error } = await requireClient()
    .from('checklist_versions')
    .select('*')
    .eq('checklist_id', checklistId)
    .order('version_number', { ascending: false })
  if (error) fail(error)
  return data
}

export async function listItems(versionId) {
  const { data, error } = await requireClient()
    .from('checklist_items')
    .select('*')
    .eq('checklist_version_id', versionId)
    .order('position')
  if (error) fail(error)
  return data
}

export async function saveDraft(versionId, { name, description, frequency }) {
  const { data, error } = await requireClient()
    .from('checklist_versions')
    .update({
      name: name.trim(),
      description: description.trim(),
      frequency,
    })
    .eq('id', versionId)
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function addItem(versionId, { label, helpText, answerType, position }) {
  const { data, error } = await requireClient()
    .from('checklist_items')
    .insert({
      checklist_version_id: versionId,
      position,
      label: label.trim(),
      help_text: helpText.trim(),
      answer_type: answerType,
    })
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function updateItem(id, { label, helpText, answerType }) {
  const { data, error } = await requireClient()
    .from('checklist_items')
    .update({
      label: label.trim(),
      help_text: helpText.trim(),
      answer_type: answerType,
    })
    .eq('id', id)
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function deleteItem(id) {
  const { data, error } = await requireClient()
    .from('checklist_items')
    .delete()
    .eq('id', id)
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function createNextDraft(checklistId) {
  const { data, error } = await requireClient().rpc('create_next_draft', {
    p_checklist_id: checklistId,
  })
  if (error) fail(error)
  return data
}

export async function publishVersion(versionId) {
  const { error } = await requireClient().rpc('publish_checklist_version', {
    p_version_id: versionId,
  })
  if (error) fail(error)
}

export async function listRuns(versionIds) {
  if (!versionIds.length) return []
  const { data, error } = await requireClient()
    .from('checklist_runs')
    .select('*')
    .in('checklist_version_id', versionIds)
    .order('started_at', { ascending: false })
  if (error) fail(error)
  return data
}

export async function startRun(versionId, userId) {
  const existing = await requireClient()
    .from('checklist_runs')
    .select('id')
    .eq('checklist_version_id', versionId)
    .eq('status', 'in_progress')
    .order('started_at', { ascending: false })
    .limit(1)
  if (existing.error) fail(existing.error)
  if (existing.data?.[0]) return existing.data[0].id

  const { data, error } = await requireClient()
    .from('checklist_runs')
    .insert({
      checklist_version_id: versionId,
      performed_by: userId,
      status: 'in_progress',
    })
    .select('id')
    .single()
  if (error) fail(error)
  return data.id
}

export async function getRun(runId) {
  const { data, error } = await requireClient()
    .from('checklist_runs')
    .select('*, checklist_versions(id, version_number, name, frequency, checklist_id, checklists(id, name, treatment_plant_id, treatment_plants(name)))')
    .eq('id', runId)
    .maybeSingle()
  if (error) fail(error)
  if (!data) throw new Error('Registratie niet gevonden.')
  return data
}

export async function listAnswers(runId) {
  const { data, error } = await requireClient()
    .from('checklist_answers')
    .select('*')
    .eq('run_id', runId)
  if (error) fail(error)
  return data
}

export async function saveAnswer(runId, itemId, answer) {
  const payload = {
    run_id: runId,
    checklist_item_id: itemId,
    is_not_applicable: Boolean(answer.isNotApplicable),
    value_bool: answer.isNotApplicable ? null : answer.valueBool ?? null,
    value_number: answer.isNotApplicable ? null : answer.valueNumber ?? null,
    value_text: answer.isNotApplicable ? null : answer.valueText ?? null,
  }
  const { data, error } = await requireClient()
    .from('checklist_answers')
    .upsert(payload, { onConflict: 'run_id,checklist_item_id' })
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
  return data[0].id
}

export async function completeRun(runId) {
  const { data, error } = await requireClient()
    .from('checklist_runs')
    .update({ status: 'completed' })
    .eq('id', runId)
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function listCompletedRuns() {
  const { data, error } = await requireClient()
    .from('checklist_runs')
    .select('id, checklist_version_id, completed_at, status, checklist_versions(checklist_id)')
    .eq('status', 'completed')
    .order('completed_at', { ascending: false })
  if (error) fail(error)
  return data
}
