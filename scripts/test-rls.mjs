import { execSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const password = 'Lokale-Test-12'
let failed = 0

function ok(condition, message) {
  if (condition) {
    console.log(`OK  ${message}`)
    return
  }
  failed += 1
  console.error(`FAIL  ${message}`)
}

function readStatus() {
  const raw = execSync('npx supabase status -o json', { encoding: 'utf8' })
  const start = raw.indexOf('{')
  const parsed = JSON.parse(raw.slice(start))
  const url = parsed.API_URL || parsed.api_url
  const anon = parsed.ANON_KEY || parsed.anon_key
  const service = parsed.SERVICE_ROLE_KEY || parsed.service_role_key
  if (!url || !anon || !service) {
    throw new Error(`Supabase-status mist sleutels: ${Object.keys(parsed).join(', ')}`)
  }
  return { url, anon, service }
}

async function ensureUser(admin, email) {
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: email.split('@')[0] },
  })
  if (!created.error) return created.data.user
  const listed = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
  const found = listed.data.users.find((user) => user.email === email)
  if (!found) throw created.error
  await admin.auth.admin.updateUserById(found.id, { ban_duration: 'none', password })
  return found
}

async function signIn(url, anon, email) {
  const client = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  return { client, data, error }
}

async function main() {
  const { url, anon, service } = readStatus()
  if (!url.includes('127.0.0.1') && !url.includes('localhost')) {
    throw new Error('Deze test draait alleen tegen een lokale Supabase.')
  }

  const admin = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  async function unitId(name) {
    const existing = await admin.from('work_units').select('id').eq('name', name).maybeSingle()
    if (existing.data) {
      await admin.from('work_units').update({ active: true }).eq('id', existing.data.id)
      return existing.data.id
    }
    const inserted = await admin.from('work_units').insert({ name, description: name }).select('id').single()
    if (inserted.error) throw inserted.error
    return inserted.data.id
  }

  const noordId = await unitId('Noord')
  const zuidId = await unitId('Zuid')
  const tijdelijkId = await unitId('Tijdelijk')

  const centraalUser = await ensureUser(admin, 'centraal@example.com')
  const noordUser = await ensureUser(admin, 'noord@example.com')
  const zuidUser = await ensureUser(admin, 'zuid@example.com')
  const medeUser = await ensureUser(admin, 'medewerker@example.com')
  const stilUser = await ensureUser(admin, 'stil@example.com')

  const profiles = [
    { id: centraalUser.id, role: 'central_admin', work_unit_id: null, active: true, full_name: 'Centrale beheerder' },
    { id: noordUser.id, role: 'unit_admin', work_unit_id: noordId, active: true, full_name: 'Beheerder Noord' },
    { id: zuidUser.id, role: 'unit_admin', work_unit_id: zuidId, active: true, full_name: 'Beheerder Zuid' },
    { id: medeUser.id, role: 'employee', work_unit_id: noordId, active: true, full_name: 'Medewerker Noord' },
    { id: stilUser.id, role: 'employee', work_unit_id: noordId, active: true, full_name: 'Stille gebruiker' },
  ]
  for (const profile of profiles) {
    const { error } = await admin.from('profiles').update(profile).eq('id', profile.id)
    if (error) throw error
  }

  async function plantId(name, workUnit) {
    const existing = await admin.from('treatment_plants').select('id').eq('name', name).eq('work_unit_id', workUnit).maybeSingle()
    if (existing.data) return existing.data.id
    const inserted = await admin.from('treatment_plants').insert({
      name,
      work_unit_id: workUnit,
      description: name,
    }).select('id').single()
    if (inserted.error) throw inserted.error
    return inserted.data.id
  }

  const plantNoord = await plantId('Zuivering Noord', noordId)
  const plantZuid = await plantId('Zuivering Zuid', zuidId)
  await plantId('Zuivering Tijdelijk', tijdelijkId)

  const centraal = await signIn(url, anon, 'centraal@example.com')
  const noord = await signIn(url, anon, 'noord@example.com')
  const zuid = await signIn(url, anon, 'zuid@example.com')
  const mede = await signIn(url, anon, 'medewerker@example.com')
  ok(!centraal.error && !noord.error && !zuid.error && !mede.error, 'vier gebruikers kunnen inloggen')

  const noordUnits = await noord.client.from('work_units').select('name')
  ok(noordUnits.data?.length === 1 && noordUnits.data[0].name === 'Noord', 'Noord ziet alleen de eigen werkeenheid')

  const noordPlants = await noord.client.from('treatment_plants').select('name')
  ok(
    noordPlants.data?.some((row) => row.name === 'Zuivering Noord')
      && noordPlants.data.every((row) => row.name !== 'Zuivering Zuid'),
    'Noord ziet de eigen zuivering en niet die van Zuid',
  )

  const centralPlants = await centraal.client.from('treatment_plants').select('id')
  ok((centralPlants.data || []).length >= 3, 'centrale beheerder ziet zuiveringen van alle eenheden')

  const crossInsert = await noord.client.from('treatment_plants').insert({
    name: 'Inbraak',
    work_unit_id: zuidId,
  })
  ok(Boolean(crossInsert.error), 'Noord kan geen zuivering in Zuid maken')

  const employeeInsert = await mede.client.from('treatment_plants').insert({
    name: 'Niet toegestaan',
    work_unit_id: noordId,
  })
  ok(Boolean(employeeInsert.error), 'medewerker kan geen zuivering maken')

  const rename = await noord.client.from('work_units').update({ name: 'Noord gewijzigd' }).eq('id', noordId).select('id')
  const nameCheck = await admin.from('work_units').select('name').eq('id', noordId).single()
  ok(!rename.data?.length && nameCheck.data.name === 'Noord', 'Noord kan de werkeenheid niet wijzigen')

  const roleChange = await noord.client.from('profiles').update({ role: 'central_admin' }).eq('id', noordUser.id)
  const roleCheck = await admin.from('profiles').select('role').eq('id', noordUser.id).single()
  ok(Boolean(roleChange.error) && roleCheck.data.role === 'unit_admin', 'Noord kan de eigen rol niet wijzigen')

  const signup = await createClient(url, anon).auth.signUp({
    email: `publiek-${Date.now()}@example.com`,
    password,
  })
  ok(Boolean(signup.error), 'openbare registratie staat uit')

  const ownPlant = await noord.client.from('treatment_plants').insert({
    name: `Eigen zuivering ${Date.now()}`,
    work_unit_id: noordId,
  }).select('id')
  ok(Boolean(ownPlant.data?.length), 'Noord kan wel een eigen zuivering maken')

  const noordAudit = await noord.client.from('audit_log').select('work_unit_id, summary')
  const zuidAudit = await zuid.client.from('audit_log').select('entity_id')
  ok(
    (noordAudit.data || []).every((row) => row.work_unit_id === noordId),
    'Noord ziet alleen wijzigingen van de eigen eenheid',
  )
  ok(
    !(zuidAudit.data || []).some((row) => row.entity_id === ownPlant.data?.[0]?.id),
    'Zuid ziet de nieuwe zuivering van Noord niet in het wijzigingenlog',
  )

  const stamp = Date.now()
  const checklist = await admin.from('checklists').insert({
    treatment_plant_id: plantNoord,
    name: `Ronde ${stamp}`,
    frequency: 'daily',
    created_by: noordUser.id,
  }).select('id').single()
  ok(!checklist.error, 'checklijst kan als beheerder in de database worden klaargezet')

  const directPublish = await admin.from('checklist_versions').insert({
    checklist_id: checklist.data.id,
    version_number: 1,
    status: 'published',
    name: 'Versie 1',
    frequency: 'daily',
  })
  ok(Boolean(directPublish.error), 'een versie kan niet meteen gepubliceerd worden')

  const draft = await admin.from('checklist_versions').insert({
    checklist_id: checklist.data.id,
    version_number: 1,
    status: 'draft',
    name: 'Versie 1',
    frequency: 'daily',
  }).select('id').single()
  const item = await admin.from('checklist_items').insert({
    checklist_version_id: draft.data.id,
    position: 1,
    label: 'Beluchting gecontroleerd',
    answer_type: 'yes_no',
  }).select('id').single()
  const published = await admin.from('checklist_versions').update({ status: 'published' }).eq('id', draft.data.id)
  const lockedItem = await admin.from('checklist_items').update({ label: 'Stiekem gewijzigd' }).eq('id', item.data.id)
  const lockedVersion = await admin.from('checklist_versions').update({ name: 'Achteraf' }).eq('id', draft.data.id)
  const lockedDelete = await admin.from('checklist_versions').delete().eq('id', draft.data.id)
  const reread = await admin.from('checklist_items').select('label').eq('id', item.data.id).single()
  ok(!published.error, 'conceptversie kan gepubliceerd worden')
  ok(
    Boolean(lockedItem.error && lockedVersion.error && lockedDelete.error)
      && reread.data.label === 'Beluchting gecontroleerd',
    'gepubliceerde versie en controlepunt zijn ook voor de service role onveranderbaar',
  )

  const sneaky = await noord.client.from('checklist_items').update({ label: 'Via de app' }).eq('id', item.data.id).select('id')
  const rereadAgain = await admin.from('checklist_items').select('label').eq('id', item.data.id).single()
  ok(!sneaky.data?.length && rereadAgain.data.label === 'Beluchting gecontroleerd', 'Noord kan een gepubliceerd punt niet wijzigen')

  const zuidSees = await zuid.client.from('checklists').select('id').eq('id', checklist.data.id)
  const noordSees = await noord.client.from('checklists').select('id').eq('id', checklist.data.id)
  ok(!zuidSees.data?.length && noordSees.data?.length === 1, 'alleen de eigen eenheid leest de checklijst')

  const run = await admin.from('checklist_runs').insert({
    checklist_version_id: draft.data.id,
    performed_by: medeUser.id,
    status: 'in_progress',
  }).select('id').single()
  const answer = await admin.from('checklist_answers').insert({
    run_id: run.data.id,
    checklist_item_id: item.data.id,
    value_bool: true,
  }).select('id').single()
  await admin.from('checklist_runs').update({ status: 'completed' }).eq('id', run.data.id)
  const frozen = await admin.from('checklist_answers').update({ value_bool: false }).eq('id', answer.data.id)
  ok(Boolean(frozen.error), 'afgeronde registratie blijft onveranderd')

  const logbook = await admin.from('logbook_entries').insert({
    treatment_plant_id: plantNoord,
    subject: 'Monstername',
    body: 'Los van een afwijking.',
    category: 'Proces',
    author_id: noordUser.id,
  }).select('id').single()
  const wrongLink = await admin.from('deviations').insert({
    treatment_plant_id: plantZuid,
    title: 'Verkeerde koppeling',
    logbook_entry_id: logbook.data.id,
  })
  const separate = await admin.from('deviations').insert({
    treatment_plant_id: plantNoord,
    title: 'Losse afwijking',
  }).select('id').single()
  const logCount = await admin.from('logbook_entries').select('id', { count: 'exact', head: true }).eq('treatment_plant_id', plantNoord)
  ok(Boolean(wrongLink.error), 'afwijking kan niet aan een logboekregel van een andere zuivering')
  ok(Boolean(separate.data?.id) && logCount.count >= 1, 'afwijking bestaat zonder zelf een logboekregel te zijn')

  const hiddenLog = await zuid.client.from('logbook_entries').select('id').eq('id', logbook.data.id)
  const hiddenDeviation = await zuid.client.from('deviations').select('id').eq('id', separate.data.id)
  ok(!hiddenLog.data?.length && !hiddenDeviation.data?.length, 'Zuid leest logboek en afwijking van Noord niet')

  await admin.from('work_units').update({ active: false }).eq('id', tijdelijkId)
  const tijdelijkUser = await ensureUser(admin, 'tijdelijk@example.com')
  await admin.from('profiles').update({
    role: 'unit_admin',
    work_unit_id: tijdelijkId,
    active: true,
    full_name: 'Beheerder Tijdelijk',
  }).eq('id', tijdelijkUser.id)
  const tijdelijk = await signIn(url, anon, 'tijdelijk@example.com')
  const hiddenPlants = await tijdelijk.client.from('treatment_plants').select('id')
  ok(!tijdelijk.error && hiddenPlants.data?.length === 0, 'gedeactiveerde werkeenheid ziet geen zuiveringen')
  await admin.from('work_units').update({ active: true }).eq('id', tijdelijkId)

  const denied = await noord.client.functions.invoke('admin-users', {
    body: { action: 'create', email: 'hack@example.com', full_name: 'Hack', role: 'central_admin' },
  })
  ok(Boolean(denied.error), 'werkeenheidbeheerder mag de gebruikersfunctie niet aanroepen')

  const selfBan = await centraal.client.functions.invoke('admin-users', {
    body: { action: 'deactivate', target_id: centraalUser.id },
  })
  ok(Boolean(selfBan.error), 'centrale beheerder kan zichzelf niet deactiveren')

  const invite = await centraal.client.functions.invoke('admin-users', {
    headers: { origin: 'http://localhost:5173' },
    body: {
      action: 'create',
      email: `nieuw-${stamp}@example.com`,
      full_name: 'Nieuwe collega',
      role: 'employee',
      work_unit_id: noordId,
    },
  })
  ok(!invite.error && invite.data?.ok, `uitnodiging verstuurd${invite.error ? `: ${invite.error.message}` : ''}`)

  const resetActive = await centraal.client.functions.invoke('admin-users', {
    headers: { origin: 'http://localhost:5173' },
    body: { action: 'reset_password', target_id: noordUser.id },
  })
  const deactivated = await centraal.client.functions.invoke('admin-users', {
    body: { action: 'deactivate', target_id: medeUser.id },
  })
  const resetWhileInactive = await centraal.client.functions.invoke('admin-users', {
    body: { action: 'reset_password', target_id: medeUser.id },
  })
  let inactiveMessage = resetWhileInactive.error?.message || ''
  if (resetWhileInactive.error?.context?.json) {
    const payload = await resetWhileInactive.error.context.json().catch(() => null)
    if (payload?.error) inactiveMessage = payload.error
  }
  const blockedLogin = await signIn(url, anon, 'medewerker@example.com')
  const reactivated = await centraal.client.functions.invoke('admin-users', {
    body: { action: 'reactivate', target_id: medeUser.id },
  })
  const restoredLogin = await signIn(url, anon, 'medewerker@example.com')

  ok(!resetActive.error, 'resetmail naar een actieve gebruiker lukt')
  ok(!deactivated.error, 'deactiveren blokkeert het account')
  ok(
    inactiveMessage.includes('Activeer de gebruiker eerst'),
    'geen resetmail zolang het account inactief is',
  )
  ok(Boolean(blockedLogin.error), 'gedeactiveerde gebruiker kan niet inloggen')
  ok(!reactivated.error && !restoredLogin.error, 'opnieuw activeren maakt inloggen weer mogelijk')

  console.log('')
  console.log('Lokale testaccounts, wachtwoord Lokale-Test-12')
  console.log('centraal@example.com  noord@example.com  zuid@example.com  medewerker@example.com')
  if (failed) {
    console.error(`${failed} controle(s) gefaald`)
    process.exit(1)
  }
  console.log('Alle RLS- en slotcontroles geslaagd')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
