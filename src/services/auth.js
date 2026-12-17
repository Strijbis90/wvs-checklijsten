import { requireClient } from '../lib/supabaseClient'
import { toMessage } from '../lib/messages'

export async function signIn(email, password) {
  const { error } = await requireClient().auth.signInWithPassword({
    email: email.trim(),
    password,
  })
  if (error) throw new Error(toMessage(error))
}

export async function signOut() {
  const { error } = await requireClient().auth.signOut()
  if (error) throw new Error(toMessage(error))
}

export async function requestPasswordReset(email) {
  const redirectTo = `${window.location.origin}/wachtwoord`
  const { error } = await requireClient().auth.resetPasswordForEmail(email.trim(), { redirectTo })
  if (error) throw new Error(toMessage(error))
}

export async function updatePassword(password) {
  const { error } = await requireClient().auth.updateUser({ password })
  if (error) throw new Error(toMessage(error))
}
