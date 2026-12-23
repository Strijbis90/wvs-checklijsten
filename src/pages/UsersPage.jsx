import { useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { roleHasNoUnit } from '../lib/roles'
import { listWorkUnits } from '../services/workUnits'
import {
  createUser,
  deactivateUser,
  listUsers,
  reactivateUser,
  sendPasswordReset,
  updateUserRights,
} from '../services/users'
import { roleLabels } from '../lib/labels'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Feedback } from '../components/ui/Feedback'
import { StatusBadge } from '../components/ui/StatusBadge'

const emptyForm = { email: '', fullName: '', role: 'unit_admin', workUnitId: '' }

export function UsersPage() {
  const { profile } = useAuth()
  const canManage = profile.role === 'central_admin'
  const [rows, setRows] = useState([])
  const [units, setUnits] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function reload() {
    const [users, workUnits] = await Promise.all([listUsers(), listWorkUnits()])
    setRows(users)
    setUnits(workUnits)
  }

  useEffect(() => {
    reload().catch((caught) => setError(caught.message))
  }, [])

  async function handleCreate(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await createUser({
        email: form.email,
        full_name: form.fullName,
        role: form.role,
        work_unit_id: roleHasNoUnit(form.role) ? null : form.workUnitId,
      })
      setForm(emptyForm)
      setOpen(false)
      setNotice('Uitnodiging verstuurd. De gebruiker kiest zelf een wachtwoord.')
      await reload()
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleRights(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await updateUserRights(editing.id, editing)
      setEditing(null)
      setNotice('Gebruikersrechten opgeslagen.')
      await reload()
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  async function run(action, row) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      if (action === 'deactivate') {
        await deactivateUser(row.id)
        setNotice('Gebruiker gedeactiveerd en aanmelding geblokkeerd.')
      } else if (action === 'reactivate') {
        await reactivateUser(row.id)
        setNotice('Gebruiker opnieuw geactiveerd. Stuur daarna zo nodig een resetmail.')
      } else {
        await sendPasswordReset(row.id)
        setNotice(`Resetmail verstuurd naar ${row.email}. Het wachtwoord blijft onzichtbaar.`)
      }
      await reload()
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Gebruikers</h1>
          <p className="lead">
            {canManage
              ? 'Iedereen heeft een eigen account. Wachtwoorden worden niet gedeeld en niet door een beheerder gekozen.'
              : 'Collega’s van je eigen werkeenheid.'}
          </p>
        </div>
        {canManage ? <Button type="button" onClick={() => { setEditing(null); setOpen(true) }}>Nieuwe gebruiker</Button> : null}
      </div>
      <Feedback error={error} notice={notice} />
      {open && canManage ? (
        <form className="panel" onSubmit={handleCreate}>
          <Field id="user-name" label="Naam">
            <input id="user-name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} required />
          </Field>
          <Field id="user-email" label="E-mailadres">
            <input id="user-email" type="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} required />
          </Field>
            <Field id="user-role" label="Rol" hint="Medewerkers voeren checklijsten uit en schrijven in het logboek. Zij beheren geen checklijsten.">
            <select id="user-role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
              <option value="central_admin">Centrale beheerder</option>
              <option value="coordinator">Organisatiebeheerder</option>
              <option value="unit_admin">Werkeenheidbeheerder</option>
              <option value="employee">Medewerker</option>
            </select>
          </Field>
          {roleHasNoUnit(form.role) ? null : (
            <Field id="user-unit" label="Werkeenheid">
              <select id="user-unit" value={form.workUnitId} onChange={(event) => setForm({ ...form, workUnitId: event.target.value })} required>
                <option value="">Kies een werkeenheid</option>
                {units.filter((unit) => unit.active).map((unit) => (
                  <option key={unit.id} value={unit.id}>{unit.name}</option>
                ))}
              </select>
            </Field>
          )}
          <div className="actions">
            <Button type="submit" disabled={busy}>{busy ? 'Bezig…' : 'Uitnodiging sturen'}</Button>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Annuleren</Button>
          </div>
        </form>
      ) : null}
      {rows.length === 0 ? <p>Geen gebruikers gevonden.</p> : (
        <div className="table-wrap">
          <table>
            <caption>Gebruikers binnen jouw rechten</caption>
            <thead>
              <tr>
                <th>Naam</th>
                <th>E-mail</th>
                <th>Rol</th>
                <th>Werkeenheid</th>
                <th>Status</th>
                {canManage ? <th>Acties</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.full_name}</td>
                  <td>{row.email}</td>
                  <td>{roleLabels[row.role]}</td>
                  <td>{row.work_units?.name || '—'}</td>
                  <td><StatusBadge active={row.active} /></td>
                  {canManage ? (
                    <td className="actions">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                          setOpen(false)
                          setEditing({
                            id: row.id,
                            fullName: row.full_name,
                            role: row.role,
                            workUnitId: row.work_unit_id || '',
                          })
                        }}
                      >
                        Rechten
                      </Button>
                      {row.active ? (
                        <Button type="button" variant="secondary" disabled={busy || row.id === profile.id} onClick={() => run('deactivate', row)}>
                          Deactiveren
                        </Button>
                      ) : (
                        <Button type="button" variant="secondary" disabled={busy} onClick={() => run('reactivate', row)}>
                          Opnieuw activeren
                        </Button>
                      )}
                      <Button type="button" variant="secondary" disabled={busy || !row.active} onClick={() => run('reset', row)}>
                        Resetmail
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing ? (
        <form className="panel" onSubmit={handleRights}>
          <h2>Rechten wijzigen</h2>
          <Field id="rights-name" label="Naam">
            <input id="rights-name" value={editing.fullName} onChange={(event) => setEditing({ ...editing, fullName: event.target.value })} required />
          </Field>
          <Field id="rights-role" label="Rol">
            <select id="rights-role" value={editing.role} onChange={(event) => setEditing({ ...editing, role: event.target.value })}>
              <option value="central_admin">Centrale beheerder</option>
              <option value="coordinator">Organisatiebeheerder</option>
              <option value="unit_admin">Werkeenheidbeheerder</option>
              <option value="employee">Medewerker</option>
            </select>
          </Field>
          {roleHasNoUnit(editing.role) ? null : (
            <Field id="rights-unit" label="Werkeenheid">
              <select id="rights-unit" value={editing.workUnitId} onChange={(event) => setEditing({ ...editing, workUnitId: event.target.value })} required>
                <option value="">Kies een werkeenheid</option>
                {units.map((unit) => (
                  <option key={unit.id} value={unit.id}>{unit.name}{unit.active ? '' : ' (inactief)'}</option>
                ))}
              </select>
            </Field>
          )}
          <div className="actions">
            <Button type="submit" disabled={busy}>Opslaan</Button>
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Annuleren</Button>
          </div>
        </form>
      ) : null}
    </>
  )
}
