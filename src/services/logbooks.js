import { requireClient } from '../lib/supabaseClient'
import { toMessage } from '../lib/messages'

function fail(error) {
  throw new Error(toMessage(error))
}

export async function listLogbookEntries(plantId) {
  let query = requireClient()
    .from('logbook_entries')
    .select('*, treatment_plants(name)')
    .order('occurred_at', { ascending: false })
  if (plantId) query = query.eq('treatment_plant_id', plantId)
  const { data, error } = await query
  if (error) fail(error)
  return data
}

export async function createLogbookEntry({ plantId, occurredAt, subject, body, category, authorId }) {
  const { data, error } = await requireClient()
    .from('logbook_entries')
    .insert({
      treatment_plant_id: plantId,
      occurred_at: occurredAt,
      subject: subject.trim(),
      body: body.trim(),
      category: category.trim(),
      author_id: authorId,
    })
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function listDeviations(plantId) {
  let query = requireClient()
    .from('deviations')
    .select('*, treatment_plants(name), logbook_entries(subject)')
    .order('created_at', { ascending: false })
  if (plantId) query = query.eq('treatment_plant_id', plantId)
  const { data, error } = await query
  if (error) fail(error)
  return data
}

export async function createDeviation({
  plantId,
  title,
  description,
  createdBy,
  answerId,
  logbookEntryId,
}) {
  const { data, error } = await requireClient()
    .from('deviations')
    .insert({
      treatment_plant_id: plantId,
      title: title.trim(),
      description: description.trim(),
      created_by: createdBy,
      checklist_answer_id: answerId || null,
      logbook_entry_id: logbookEntryId || null,
    })
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function setDeviationStatus(id, status) {
  const { data, error } = await requireClient()
    .from('deviations')
    .update({ status })
    .eq('id', id)
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

export async function linkDeviationToLogbook(id, logbookEntryId) {
  const { data, error } = await requireClient()
    .from('deviations')
    .update({ logbook_entry_id: logbookEntryId || null })
    .eq('id', id)
    .select('id')
  if (error) fail(error)
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}
