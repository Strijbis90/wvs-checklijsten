import { useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { seesAllUnits } from '../lib/roles'
import { listWorkUnits, saveWorkUnit, setWorkUnitActive } from '../services/workUnits'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Feedback } from '../components/ui/Feedback'
import { StatusBadge } from '../components/ui/StatusBadge'

const emptyForm = { id: null, name: '', description: '' }

export function WorkUnitsPage() {
  const { profile } = useAuth()
  const canManage = profile.role === 'central_admin'
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function reload() {
    setRows(await listWorkUnits())
  }

  useEffect(() => {
    reload().catch((caught) => setError(caught.message))
  }, [])

  function edit(row) {
    setForm({ id: row.id, name: row.name, description: row.description || '' })
    setOpen(true)
    setError('')
    setNotice('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!form.name.trim()) {
      setError('Vul een naam in.')
      return
    }
    setBusy(true)
    try {
      await saveWorkUnit(form)
      setForm(emptyForm)
      setOpen(false)
      setNotice(form.id ? 'Werkeenheid bijgewerkt.' : 'Werkeenheid toegevoegd.')
      await reload()
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  async function toggle(row) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await setWorkUnitActive(row.id, !row.active)
      setNotice(row.active ? 'Werkeenheid gedeactiveerd.' : 'Werkeenheid opnieuw geactiveerd.')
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
          <h1>Werkeenheden</h1>
          <p className="lead">
            {canManage
              ? 'Elke werkeenheid heeft een eigen omgeving.'
              : seesAllUnits(profile.role)
                ? 'Overzicht van alle werkeenheden.'
                : 'Je ziet alleen je eigen werkeenheid.'}
          </p>
        </div>
        {canManage ? (
          <Button type="button" onClick={() => { setForm(emptyForm); setOpen(true) }}>
            Nieuwe werkeenheid
          </Button>
        ) : null}
      </div>
      <Feedback error={error} notice={notice} />
      {open && canManage ? (
        <form className="panel" onSubmit={handleSubmit}>
          <Field id="unit-name" label="Naam">
            <input id="unit-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
          </Field>
          <Field id="unit-description" label="Omschrijving">
            <textarea id="unit-description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={3} />
          </Field>
          <div className="actions">
            <Button type="submit" disabled={busy}>{busy ? 'Bezig…' : 'Opslaan'}</Button>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Annuleren</Button>
          </div>
        </form>
      ) : null}
      {rows.length === 0 ? <p>Geen werkeenheden gevonden.</p> : (
        <div className="table-wrap">
          <table>
            <caption>Werkeenheden binnen jouw rechten</caption>
            <thead>
              <tr>
                <th>Naam</th>
                <th>Omschrijving</th>
                <th>Status</th>
                {canManage ? <th>Acties</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{row.description}</td>
                  <td><StatusBadge active={row.active} /></td>
                  {canManage ? (
                    <td className="actions">
                      <Button type="button" variant="secondary" onClick={() => edit(row)}>Wijzigen</Button>
                      <Button type="button" variant="secondary" onClick={() => toggle(row)} disabled={busy}>
                        {row.active ? 'Deactiveren' : 'Activeren'}
                      </Button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
