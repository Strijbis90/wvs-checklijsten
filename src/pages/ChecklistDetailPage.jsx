import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { canManagePlants } from '../lib/roles'
import {
  addItem,
  createNextDraft,
  deleteItem,
  getChecklist,
  listItems,
  listRuns,
  listVersions,
  publishVersion,
  saveDraft,
  startRun,
  updateItem,
} from '../services/checklists'
import {
  answerTypeLabels,
  formatWhen,
  frequencyLabels,
  runStatusLabels,
  versionStatusLabels,
} from '../lib/labels'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Feedback } from '../components/ui/Feedback'
import { StatusBadge } from '../components/ui/StatusBadge'

const emptyItem = { id: null, label: '', helpText: '', answerType: 'yes_no' }

export function ChecklistDetailPage() {
  const { checklistId } = useParams()
  const navigate = useNavigate()
  const { profile } = useAuth()
  const canManage = canManagePlants(profile.role)
  const [checklist, setChecklist] = useState(null)
  const [versions, setVersions] = useState([])
  const [items, setItems] = useState([])
  const [runs, setRuns] = useState([])
  const [draftForm, setDraftForm] = useState({ name: '', description: '', frequency: 'daily' })
  const [itemForm, setItemForm] = useState(emptyItem)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const draft = versions.find((version) => version.status === 'draft')
  const published = versions.find((version) => version.status === 'published')
  const activeVersion = draft || published

  async function reload() {
    const nextChecklist = await getChecklist(checklistId)
    const nextVersions = await listVersions(checklistId)
    const current = nextVersions.find((version) => version.status === 'draft')
      || nextVersions.find((version) => version.status === 'published')
    const [nextItems, nextRuns] = await Promise.all([
      current ? listItems(current.id) : Promise.resolve([]),
      listRuns(nextVersions.map((version) => version.id)),
    ])
    setChecklist(nextChecklist)
    setVersions(nextVersions)
    setItems(nextItems)
    setRuns(nextRuns)
    if (current) {
      setDraftForm({
        name: current.name,
        description: current.description,
        frequency: current.frequency,
      })
    }
  }

  useEffect(() => {
    reload().catch((caught) => setError(caught.message))
  }, [checklistId])

  async function run(action, success) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await action()
      setNotice(success)
      await reload()
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleDraft(event) {
    event.preventDefault()
    await run(() => saveDraft(draft.id, draftForm), 'Concept opgeslagen.')
  }

  async function handleItem(event) {
    event.preventDefault()
    await run(async () => {
      if (itemForm.id) {
        await updateItem(itemForm.id, itemForm)
      } else {
        await addItem(draft.id, { ...itemForm, position: items.length + 1 })
      }
      setItemForm(emptyItem)
    }, itemForm.id ? 'Controlepunt bijgewerkt.' : 'Controlepunt toegevoegd.')
  }

  async function handleStart() {
    setError('')
    setBusy(true)
    try {
      const runId = await startRun(published.id, profile.id)
      navigate(`/registraties/${runId}`)
    } catch (caught) {
      setError(caught.message)
      setBusy(false)
    }
  }

  if (!checklist && !error) return <p>Laden…</p>

  return (
    <>
      <p><Link to="/checklijsten">Terug naar checklijsten</Link></p>
      {checklist ? (
        <>
          <div className="page-head">
            <div>
              <h1>{checklist.name}</h1>
              <p className="lead">
                {checklist.treatment_plants?.name} · {frequencyLabels[checklist.frequency]}
              </p>
            </div>
            <StatusBadge active={checklist.active} />
          </div>
          <Feedback error={error} notice={notice} />
          <section className="panel">
            <h2>Versies</h2>
            <ul className="plain-list">
              {versions.map((version) => (
                <li key={version.id}>
                  <span>Versie {version.version_number} · {versionStatusLabels[version.status]}</span>
                  <span>{version.published_at ? formatWhen(version.published_at) : 'Nog niet gepubliceerd'}</span>
                </li>
              ))}
            </ul>
            {canManage && checklist.active ? (
              <div className="actions">
                {draft ? (
                  <Button type="button" disabled={busy} onClick={() => run(() => publishVersion(draft.id), 'Versie gepubliceerd.')}>
                    Publiceren
                  </Button>
                ) : (
                  <Button type="button" variant="secondary" disabled={busy} onClick={() => run(() => createNextDraft(checklist.id), 'Nieuwe conceptversie gemaakt.')}>
                    Nieuwe versie
                  </Button>
                )}
                {published && checklist.active ? (
                  <Button type="button" disabled={busy} onClick={handleStart}>Uitvoeren</Button>
                ) : null}
              </div>
            ) : published && checklist.active ? (
              <Button type="button" disabled={busy} onClick={handleStart}>Uitvoeren</Button>
            ) : null}
          </section>
          {draft && canManage ? (
            <form className="panel" onSubmit={handleDraft}>
              <h2>Concept versie {draft.version_number}</h2>
              <Field id="draft-name" label="Naam">
                <input id="draft-name" value={draftForm.name} onChange={(event) => setDraftForm({ ...draftForm, name: event.target.value })} required />
              </Field>
              <Field id="draft-description" label="Omschrijving">
                <textarea id="draft-description" rows={3} value={draftForm.description} onChange={(event) => setDraftForm({ ...draftForm, description: event.target.value })} />
              </Field>
              <Field id="draft-frequency" label="Frequentie">
                <select id="draft-frequency" value={draftForm.frequency} onChange={(event) => setDraftForm({ ...draftForm, frequency: event.target.value })}>
                  <option value="daily">Dagelijks</option>
                  <option value="weekly">Wekelijks</option>
                  <option value="monthly">Maandelijks</option>
                </select>
              </Field>
              <Button type="submit" disabled={busy}>Concept opslaan</Button>
            </form>
          ) : null}
          <section className="panel">
            <h2>Controlepunten {activeVersion ? `van versie ${activeVersion.version_number}` : ''}</h2>
            {items.length === 0 ? <p>Nog geen controlepunten.</p> : (
              <ol className="item-list">
                {items.map((item) => (
                  <li key={item.id}>
                    <div>
                      <strong>{item.label}</strong>
                      <p className="hint">{answerTypeLabels[item.answer_type]}{item.help_text ? ` · ${item.help_text}` : ''}</p>
                    </div>
                    {draft && canManage ? (
                      <div className="actions">
                        <Button type="button" variant="secondary" onClick={() => setItemForm({
                          id: item.id,
                          label: item.label,
                          helpText: item.help_text,
                          answerType: item.answer_type,
                        })}
                        >
                          Wijzigen
                        </Button>
                        <Button type="button" variant="secondary" disabled={busy} onClick={() => run(() => deleteItem(item.id), 'Controlepunt verwijderd.')}>
                          Verwijderen
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ol>
            )}
          </section>
          {draft && canManage ? (
            <form className="panel" onSubmit={handleItem}>
              <h2>{itemForm.id ? 'Controlepunt wijzigen' : 'Controlepunt toevoegen'}</h2>
              <Field id="item-label" label="Vraag">
                <input id="item-label" value={itemForm.label} onChange={(event) => setItemForm({ ...itemForm, label: event.target.value })} required />
              </Field>
              <Field id="item-help" label="Toelichting">
                <input id="item-help" value={itemForm.helpText} onChange={(event) => setItemForm({ ...itemForm, helpText: event.target.value })} />
              </Field>
              <Field id="item-type" label="Antwoordtype" hint="Niet van toepassing kan later bij elk type.">
                <select id="item-type" value={itemForm.answerType} onChange={(event) => setItemForm({ ...itemForm, answerType: event.target.value })}>
                  <option value="checkbox">Afvinken</option>
                  <option value="yes_no">Ja/nee</option>
                  <option value="number">Getal</option>
                  <option value="text">Vrije tekst</option>
                </select>
              </Field>
              <div className="actions">
                <Button type="submit" disabled={busy}>{itemForm.id ? 'Opslaan' : 'Toevoegen'}</Button>
                {itemForm.id ? <Button type="button" variant="secondary" onClick={() => setItemForm(emptyItem)}>Annuleren</Button> : null}
              </div>
            </form>
          ) : null}
          <section>
            <h2>Registraties</h2>
            {runs.length === 0 ? <p>Nog geen registraties.</p> : (
              <div className="table-wrap">
                <table>
                  <caption>Uitvoeringen van deze checklijst</caption>
                  <thead>
                    <tr>
                      <th>Gestart</th>
                      <th>Uitvoerder</th>
                      <th>Status</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {runs.map((item) => (
                      <tr key={item.id}>
                        <td>{formatWhen(item.started_at)}</td>
                        <td>{item.performer_name}</td>
                        <td>{runStatusLabels[item.status]}</td>
                        <td><Link to={`/registraties/${item.id}`}>Openen</Link></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : <Feedback error={error} />}
    </>
  )
}
