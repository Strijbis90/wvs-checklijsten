export function toMessage(error) {
  const text = typeof error === 'string' ? error : error?.message || 'Er ging iets mis.'
  if (text.includes('row-level security')) return 'Je hebt geen rechten voor deze actie.'
  if (text.includes('work_units_name_unique')) return 'Er is al een werkeenheid met deze naam.'
  if (text.includes('treatment_plants_name_unique')) return 'Er is al een zuivering met deze naam in deze werkeenheid.'
  if (text.includes('Invalid login credentials')) return 'E-mailadres of wachtwoord klopt niet.'
  if (text.includes('Email not confirmed')) return 'Bevestig eerst het e-mailadres via de uitnodiging.'
  if (text.toLowerCase().includes('banned')) return 'Dit account is geblokkeerd.'
  if (text.includes('User already registered')) return 'Dit e-mailadres heeft al een account.'
  if (text.includes('Je hebt geen rechten')) return 'Je hebt geen rechten voor deze actie.'
  if (text.includes('minstens één controlepunt')) return 'Voeg eerst minstens één controlepunt toe.'
  if (text.includes('al een conceptversie')) return 'Er is al een conceptversie.'
  if (text.includes('onveranderbaar')) return text
  return text
}
