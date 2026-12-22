import { useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { listTreatmentPlants } from '../services/treatmentPlants'
import {
  createDeviation,
  createLogbookEntry,
  linkDeviationToLogbook,
  listDeviations,
  listLogbookEntries,
  setDeviationStatus,
} from '../services/logbooks'
import { deviationStatusLabels, formatWhen } from '../lib/labels'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Feedback } from '../components/ui/Feedback'

function nowLocal() {
  const date = new Date()
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
  return date.toISOString().slice(0, 16)
}

export function LogbooksPage() {
  const { profile } = useAuth()
  const [plants, setPlants] = useState([])
  const [plantId, setPlantId] = useState('')
  const [entries, setEntries] = useState([])
  const [deviations, setDeviations] = useState([])
  const [entryForm, setEntryForm] = useState({
    plantId: '',
    occurredAt: nowLocal(),
    subject: '',
    body: '',
    category: '',
  })
  const [deviationForm, setDeviationForm] = useState({
    plantId: '',
    title: '',
    description: '',
    logbookEntryId: '',
  })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function reload(nextPlant = plantId) {
    const [treatmentPlants, logRows, deviationRows] = await Promise.all([
      listTreatmentPlants(),
      listLogbookEntries(nextPlant || null),
      listDeviations(nextPlant || null),
    ])
    setPlants(treatmentPlants)
    setEntries(logRows)
    setDeviations(deviationRows)
  }

  useEffect(() => {
    reload().catch((caught) => setError(caught.message))
  }, [])

  async function handleEntry(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await createLogbookEntry({
        ...entryForm,
        occurredAt: new Date(entryForm.occurredAt).toISOString(),
        authorId: profile.id,
      })
      setEntryForm({ ...entryForm, subject: '', body: '', occurredAt: nowLocal() })
      setNotice('Logboekregel opgeslagen.')
      await reload()
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleDeviation(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await createDeviation({
        plantId: deviationForm.plantId,
        title: deviationForm.title,
        description: deviationForm.description,
        createdBy: profile.id,
        logbookEntryId: deviationForm.logbookEntryId || null,
      })
      setDeviationForm({ ...deviationForm, title: '', description: '', logbookEntryId: '' })
      setNotice('Afwijking vastgelegd.')
      await reload()
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  async function toggleDeviation(row) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await setDeviationStatus(row.id, row.status === 'open' ? 'handled' : 'open')
      setNotice(row.status === 'open' ? 'Afwijking afgehandeld.' : 'Afwijking weer opengezet.')
      await reload()
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  async function attach(row, logbookEntryId) {
    setError('')
    setNotice('')
    try {
      await linkDeviationToLogbook(row.id, logbookEntryId)
      setNotice(logbookEntryId ? 'Afwijking gekoppeld aan het logboek.' : 'Koppeling weggehaald.')
      await reload()
    } catch (caught) {
      setError(caught.message)
    }
  }

  const plantEntries = entries.filter((entry) => !deviationForm.plantId || entry.treatment_plant_id === deviationForm.plantId)

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Logboeken</h1>
          <p className="lead">Het logboek en afwijkingen zijn twee aparte registraties. Een afwijking kan later aan een logboekregel hangen.</p>
        </div>
      </div>
      <Feedback error={error} notice={notice} />
      <Field id="plant-filter" label="Zuivering">
        <select
          id="plant-filter"
          value={plantId}
          onChange={(event) => {
            const next = event.target.value
            setPlantId(next)
            reload(next).catch((caught) => setError(caught.message))
          }}
        >
          <option value="">Alle zuiveringen</option>
          {plants.map((plant) => (
            <option key={plant.id} value={plant.id}>{plant.name}</option>
          ))}
        </select>
      </Field>

      <form className="panel" onSubmit={handleEntry}>
        <h2>Nieuwe logboekregel</h2>
        <Field id="log-plant" label="Zuivering">
          <select id="log-plant" value={entryForm.plantId} onChange={(event) => setEntryForm({ ...entryForm, plantId: event.target.value })} required>
            <option value="">Kies een zuivering</option>
            {plants.filter((plant) => plant.active).map((plant) => (
              <option key={plant.id} value={plant.id}>{plant.name}</option>
            ))}
          </select>
        </Field>
        <Field id="log-when" label="Datum en tijd">
          <input id="log-when" type="datetime-local" value={entryForm.occurredAt} onChange={(event) => setEntryForm({ ...entryForm, occurredAt: event.target.value })} required />
        </Field>
        <Field id="log-subject" label="Onderwerp">
          <input id="log-subject" value={entryForm.subject} onChange={(event) => setEntryForm({ ...entryForm, subject: event.target.value })} required />
        </Field>
        <Field id="log-category" label="Categorie">
          <input id="log-category" value={entryForm.category} onChange={(event) => setEntryForm({ ...entryForm, category: event.target.value })} required />
        </Field>
        <Field id="log-body" label="Bericht">
          <textarea id="log-body" rows={4} value={entryForm.body} onChange={(event) => setEntryForm({ ...entryForm, body: event.target.value })} required />
        </Field>
        <Button type="submit" disabled={busy}>Opslaan</Button>
      </form>

      <section>
        <h2>Logboek</h2>
        {entries.length === 0 ? <p>Nog geen logboekregels.</p> : (
          <ul className="plain-list stacked">
            {entries.map((entry) => (
              <li key={entry.id}>
                <div>
                  <strong>{entry.subject}</strong>
                  <p className="hint">{entry.treatment_plants?.name} · {entry.category} · {entry.author_name} · {formatWhen(entry.occurred_at)}</p>
                  <p>{entry.body}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <form className="panel" onSubmit={handleDeviation}>
        <h2>Nieuwe afwijking</h2>
        <Field id="dev-plant" label="Zuivering">
          <select id="dev-plant" value={deviationForm.plantId} onChange={(event) => setDeviationForm({ ...deviationForm, plantId: event.target.value, logbookEntryId: '' })} required>
            <option value="">Kies een zuivering</option>
            {plants.filter((plant) => plant.active).map((plant) => (
              <option key={plant.id} value={plant.id}>{plant.name}</option>
            ))}
          </select>
        </Field>
        <Field id="dev-title" label="Titel">
          <input id="dev-title" value={deviationForm.title} onChange={(event) => setDeviationForm({ ...deviationForm, title: event.target.value })} required />
        </Field>
        <Field id="dev-description" label="Omschrijving">
          <textarea id="dev-description" rows={3} value={deviationForm.description} onChange={(event) => setDeviationForm({ ...deviationForm, description: event.target.value })} />
        </Field>
        <Field id="dev-log" label="Logboekregel" hint="Niet verplicht. Een afwijking kan ook zonder logboekregel bestaan.">
          <select id="dev-log" value={deviationForm.logbookEntryId} onChange={(event) => setDeviationForm({ ...deviationForm, logbookEntryId: event.target.value })}>
            <option value="">Geen koppeling</option>
            {plantEntries.map((entry) => (
              <option key={entry.id} value={entry.id}>{entry.subject}</option>
            ))}
          </select>
        </Field>
        <Button type="submit" disabled={busy}>Afwijking opslaan</Button>
      </form>

      <section>
        <h2>Afwijkingen</h2>
        {deviations.length === 0 ? <p>Nog geen afwijkingen.</p> : (
          <div className="table-wrap">
            <table>
              <caption>Afwijkingen binnen jouw rechten</caption>
              <thead>
                <tr>
                  <th>Titel</th>
                  <th>Zuivering</th>
                  <th>Logboek</th>
                  <th>Status</th>
                  <th>Acties</th>
                </tr>
              </thead>
              <tbody>
                {deviations.map((row) => (
                  <tr key={row.id}>
                    <td>
                      {row.title}
                      {row.description ? <p className="hint">{row.description}</p> : null}
                    </td>
                    <td>{row.treatment_plants?.name}</td>
                    <td>
                      <select
                        aria-label={`Logboekregel voor ${row.title}`}
                        value={row.logbook_entry_id || ''}
                        onChange={(event) => attach(row, event.target.value)}
                      >
                        <option value="">Geen koppeling</option>
                        {entries
                          .filter((entry) => entry.treatment_plant_id === row.treatment_plant_id)
                          .map((entry) => (
                            <option key={entry.id} value={entry.id}>{entry.subject}</option>
                          ))}
                      </select>
                    </td>
                    <td>{deviationStatusLabels[row.status]}</td>
                    <td>
                      <Button type="button" variant="secondary" disabled={busy} onClick={() => toggleDeviation(row)}>
                        {row.status === 'open' ? 'Afhandelen' : 'Heropenen'}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
