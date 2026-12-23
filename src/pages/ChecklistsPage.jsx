import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { canManagePlants } from '../lib/roles'
import { listTreatmentPlants } from '../services/treatmentPlants'
import {
  createChecklist,
  listChecklists,
  listCompletedRuns,
  setChecklistActive,
} from '../services/checklists'
import { frequencyLabels } from '../lib/labels'
import { isDue } from '../lib/frequency'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Feedback } from '../components/ui/Feedback'
import { StatusBadge } from '../components/ui/StatusBadge'

const emptyForm = { plantId: '', name: '', description: '', frequency: 'daily' }

function publishedVersion(row) {
  return (row.checklist_versions || [])
    .filter((version) => version.status === 'published')
    .sort((a, b) => b.version_number - a.version_number)[0]
}

export function ChecklistsPage() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const canManage = canManagePlants(profile.role)
  const [rows, setRows] = useState([])
  const [plants, setPlants] = useState([])
  const [dueIds, setDueIds] = useState(new Set())
  const [form, setForm] = useState(emptyForm)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function reload() {
    const [checklists, treatmentPlants, runs] = await Promise.all([
      listChecklists(),
      listTreatmentPlants(),
      listCompletedRuns(),
    ])
    const lastByChecklist = {}
    for (const run of runs) {
      const checklistId = run.checklist_versions?.checklist_id
      if (checklistId && !lastByChecklist[checklistId]) lastByChecklist[checklistId] = run.completed_at
    }
    setRows(checklists)
    setPlants(treatmentPlants)
    setDueIds(new Set(
      checklists
        .filter((row) => row.active && publishedVersion(row) && isDue(row.frequency, lastByChecklist[row.id]))
        .map((row) => row.id),
    ))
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
      const id = await createChecklist(form)
      setForm(emptyForm)
      setOpen(false)
      navigate(`/checklijsten/${id}`)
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
      await setChecklistActive(row.id, !row.active)
      setNotice(row.active ? 'Checklijst gedeactiveerd.' : 'Checklijst opnieuw geactiveerd.')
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
          <h1>Checklijsten</h1>
          <p className="lead">Een checklijst hoort bij één zuivering. Een gepubliceerde versie blijft bewaard.</p>
        </div>
        {canManage ? (
          <Button type="button" onClick={() => { setForm(emptyForm); setOpen(true) }}>Nieuwe checklijst</Button>
        ) : null}
      </div>
      <Feedback error={error} notice={notice} />
      {open && canManage ? (
        <form className="panel" onSubmit={handleCreate}>
          <Field id="checklist-plant" label="Zuivering">
            <select id="checklist-plant" value={form.plantId} onChange={(event) => setForm({ ...form, plantId: event.target.value })} required>
              <option value="">Kies een zuivering</option>
              {plants.filter((plant) => plant.active).map((plant) => (
                <option key={plant.id} value={plant.id}>{plant.name}</option>
              ))}
            </select>
          </Field>
          <Field id="checklist-name" label="Naam">
            <input id="checklist-name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
          </Field>
          <Field id="checklist-description" label="Omschrijving">
            <textarea id="checklist-description" rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </Field>
          <Field id="checklist-frequency" label="Frequentie">
            <select id="checklist-frequency" value={form.frequency} onChange={(event) => setForm({ ...form, frequency: event.target.value })}>
              <option value="daily">Dagelijks</option>
              <option value="weekly">Wekelijks</option>
              <option value="monthly">Maandelijks</option>
            </select>
          </Field>
          <div className="actions">
            <Button type="submit" disabled={busy}>{busy ? 'Bezig…' : 'Aanmaken'}</Button>
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Annuleren</Button>
          </div>
        </form>
      ) : null}
      {rows.length === 0 ? <p>Geen checklijsten gevonden.</p> : (
        <div className="table-wrap">
          <table>
            <caption>Checklijsten binnen jouw rechten</caption>
            <thead>
              <tr>
                <th>Naam</th>
                <th>Zuivering</th>
                <th>Frequentie</th>
                <th>Versie</th>
                <th>Controle</th>
                <th>Status</th>
                <th>Acties</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const published = publishedVersion(row)
                return (
                  <tr key={row.id}>
                    <td><Link to={`/checklijsten/${row.id}`}>{row.name}</Link></td>
                    <td>{row.treatment_plants?.name}</td>
                    <td>{frequencyLabels[row.frequency]}</td>
                    <td>{published ? `Versie ${published.version_number}` : 'Nog niet gepubliceerd'}</td>
                    <td>{dueIds.has(row.id) ? 'Nog doen' : published ? 'Gedaan' : '—'}</td>
                    <td><StatusBadge active={row.active} /></td>
                    <td className="actions">
                      <Link to={`/checklijsten/${row.id}`}>Openen</Link>
                      {canManage ? (
                        <Button type="button" variant="secondary" disabled={busy} onClick={() => toggle(row)}>
                          {row.active ? 'Deactiveren' : 'Activeren'}
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
