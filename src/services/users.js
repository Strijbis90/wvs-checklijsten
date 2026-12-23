import { requireClient } from '../lib/supabaseClient'
import { toMessage } from '../lib/messages'
import { roleHasNoUnit } from '../lib/roles'

export async function listUsers() {
  const { data, error } = await requireClient()
    .from('profiles')
    .select('*, work_units(name)')
    .order('full_name')
  if (error) throw new Error(toMessage(error))
  return data
}

export async function updateUserRights(id, { fullName, role, workUnitId }) {
  const { data, error } = await requireClient()
    .from('profiles')
    .update({
      full_name: fullName.trim(),
      role,
      work_unit_id: roleHasNoUnit(role) ? null : workUnitId,
    })
    .eq('id', id)
    .select('id')
  if (error) throw new Error(toMessage(error))
  if (!data?.length) throw new Error('Je hebt geen rechten voor deze actie.')
}

async function callAdmin(body) {
  const { data, error } = await requireClient().functions.invoke('admin-users', { body })
  if (error) {
    let message = 'De gebruikersactie is mislukt. Is de functie admin-users gepubliceerd?'
    if (error.context && typeof error.context.json === 'function') {
      const payload = await error.context.json().catch(() => null)
      if (payload?.error) message = payload.error
    }
    throw new Error(message)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

export function createUser(input) {
  return callAdmin({ action: 'create', ...input })
}

export function deactivateUser(targetId) {
  return callAdmin({ action: 'deactivate', target_id: targetId })
}

export function reactivateUser(targetId) {
  return callAdmin({ action: 'reactivate', target_id: targetId })
}

export function sendPasswordReset(targetId) {
  return callAdmin({ action: 'reset_password', target_id: targetId })
}
