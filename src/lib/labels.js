export const roleLabels = {
  central_admin: 'Centrale beheerder',
  unit_admin: 'Werkeenheidbeheerder',
  employee: 'Medewerker',
}

export const frequencyLabels = {
  daily: 'Dagelijks',
  weekly: 'Wekelijks',
  monthly: 'Maandelijks',
}

export const entityLabels = {
  profiles: 'Gebruiker',
  work_units: 'Werkeenheid',
  treatment_plants: 'Zuivering',
  checklists: 'Checklijst',
  checklist_versions: 'Checklistversie',
  checklist_items: 'Controlepunt',
}

export function formatWhen(value) {
  if (!value) return ''
  return new Intl.DateTimeFormat('nl-NL', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}
