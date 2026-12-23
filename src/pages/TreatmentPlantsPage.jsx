import { useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { canManagePlants, seesAllUnits } from '../lib/roles'
import { listWorkUnits } from '../services/workUnits'
import {
  listTreatmentPlants,
  saveTreatmentPlant,
  setTreatmentPlantActive,
} from '../services/treatmentPlants'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Feedback } from '../components/ui/Feedback'
import { StatusBadge } from '../components/ui/StatusBadge'

const emptyForm = { id: null, name: '', description: '', workUnitId: '' }

export function TreatmentPlantsPage() {
  const { profile } = useAuth()
  const canManage = canManagePlants(profile.role)
  const picksUnit = seesAllUnits(profile.role)
  const [rows, setRows] = useState([])
  const [units, setUnits] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function reload() {
    const [plants, workUnits] = await Promise.all([listTreatmentPlants(), listWorkUnits()])
    setRows(plants)
    setUnits(workUnits)
  }

  useEffect(() => {
    reload().catch((caught) => setError(caught.message))
  }, [])

  function startCreate() {
    setForm({
      ...emptyForm,
      workUnitId: picksUnit ? '' : profile.work_unit_id,
    })
    setOpen(true)
    setError('')
    setNotice('')
  }

  function edit(row) {
    setForm({
      id: row.id,
      name: row.name,
      description: row.description || '',
      workUnitId: row.work_unit_id,
    })
    setOpen(true)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!form.name.trim() || !form.workUnitId) {
      setError('Vul een naam en een werkeenheid in.')
      return
    }
    setBusy(true)
    try {
      await saveTreatmentPlant(form)
      setOpen(false)
      setNotice(form.id ? 'Zuivering bijgewerkt.' : 'Zuivering toegevoegd.')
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
      await setTreatmentPlantActive(row.id, !row.active)
      setNotice(row.active ? 'Zuivering gedeactiveerd.' : 'Zuivering opnieuw geactiveerd.')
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
          <h1>Zuiveringen</h1>
          <p className="lead">Een zuivering hoort bij één werkeenheid.</p>
        </div>
        {canManage ? <Button type="button" onClick={startCreate}>Nieuwe zuivering</Button> : null}
      </div>
      <Feedback error={error} notice={notice} />
      {open && canManage ? (
        <form className="panel" onSubmit={handleSubmit}>
          <Field id="plant-name" label="Naam">
            <input id="plant-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
          </Field>
          <Field id="plant-description" label="Omschrijving">
            <textarea id="plant-description" rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          <Field id="plant-unit" label="Werkeenheid">
            {picksUnit ? (
              <select id="plant-unit" value={form.workUnitId} onChange={(event) => setForm({ ...form, workUnitId: event.target.value })} required>
                <option value="">Kies een werkeenheid</option>
                {units.filter((unit) => unit.active || unit.id === form.workUnitId).map((unit) => (
                  <option key={unit.id} value={unit.id}>{unit.name}</option>
                ))}
              </select>
            ) : (
              <input id="plant-unit" value={units.find((unit) => unit.id === profile.work_unit_id)?.name || ''} readOnly />
            )}
          </Field>
          <div className="actions">
            <Button type="submit" disabled={busy}>{busy ? 'Bezig…' : 'Opslaan'}</Button>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Annuleren</Button>
          </div>
        </form>
      ) : null}
      {rows.length === 0 ? <p>Geen zuiveringen gevonden.</p> : (
        <div className="table-wrap">
          <table>
            <caption>Zuiveringen binnen jouw rechten</caption>
            <thead>
              <tr>
                <th>Naam</th>
                <th>Werkeenheid</th>
                <th>Status</th>
                {canManage ? <th>Acties</th> : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.name}</td>
                  <td>{row.work_units?.name}</td>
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
