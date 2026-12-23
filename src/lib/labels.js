export const roleLabels = {
  central_admin: 'Centrale beheerder',
  coordinator: 'Organisatiebeheerder',
  unit_admin: 'Werkeenheidbeheerder',
  employee: 'Medewerker',
}

export const frequencyLabels = {
  daily: 'Dagelijks',
  weekly: 'Wekelijks',
  monthly: 'Maandelijks',
}

export const answerTypeLabels = {
  checkbox: 'Afvinken',
  yes_no: 'Ja/nee',
  number: 'Getal',
  text: 'Vrije tekst',
}

export const versionStatusLabels = {
  draft: 'Concept',
  published: 'Gepubliceerd',
}

export const runStatusLabels = {
  in_progress: 'Bezig',
  completed: 'Afgerond',
}

export const deviationStatusLabels = {
  open: 'Open',
  handled: 'Afgehandeld',
}

export const entityLabels = {
  profiles: 'Gebruiker',
  work_units: 'Werkeenheid',
  treatment_plants: 'Zuivering',
  checklists: 'Checklijst',
  checklist_versions: 'Checklistversie',
  checklist_items: 'Controlepunt',
  checklist_runs: 'Registratie',
  logbook_entries: 'Logboek',
  deviations: 'Afwijking',
}

export function formatWhen(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('nl-NL', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}
