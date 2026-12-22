import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import {
  completeRun,
  getRun,
  listAnswers,
  listItems,
  saveAnswer,
} from '../services/checklists'
import { createDeviation } from '../services/logbooks'
import { answerTypeLabels, formatWhen, runStatusLabels } from '../lib/labels'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Feedback } from '../components/ui/Feedback'

function emptyAnswer(item) {
  return {
    isNotApplicable: false,
    valueBool: item.answer_type === 'checkbox' ? false : null,
    valueNumber: '',
    valueText: '',
  }
}

function fromStored(item, stored) {
  if (!stored) return emptyAnswer(item)
  return {
    isNotApplicable: stored.is_not_applicable,
    valueBool: stored.value_bool,
    valueNumber: stored.value_number ?? '',
    valueText: stored.value_text ?? '',
  }
}

function isFilled(item, answer) {
  if (answer.isNotApplicable) return true
  if (item.answer_type === 'checkbox' || item.answer_type === 'yes_no') return answer.valueBool !== null
  if (item.answer_type === 'number') return answer.valueNumber !== '' && answer.valueNumber !== null
  return Boolean(String(answer.valueText || '').trim())
}

export function ChecklistRunPage() {
  const { runId } = useParams()
  const { profile } = useAuth()
  const [run, setRun] = useState(null)
  const [items, setItems] = useState([])
  const [answers, setAnswers] = useState({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  const locked = run?.status === 'completed'
  const checklistId = run?.checklist_versions?.checklist_id
  const plantId = run?.checklist_versions?.checklists?.treatment_plant_id

  async function reload() {
    const nextRun = await getRun(runId)
    const [nextItems, stored] = await Promise.all([
      listItems(nextRun.checklist_version_id),
      listAnswers(runId),
    ])
    const nextAnswers = {}
    for (const item of nextItems) {
      const found = stored.find((row) => row.checklist_item_id === item.id)
      nextAnswers[item.id] = fromStored(item, found)
    }
    setRun(nextRun)
    setItems(nextItems)
    setAnswers(nextAnswers)
  }

  useEffect(() => {
    reload().catch((caught) => setError(caught.message))
  }, [runId])

  function patch(itemId, changes) {
    setAnswers((current) => ({ ...current, [itemId]: { ...current[itemId], ...changes } }))
  }

  async function persist() {
    for (const item of items) {
      const answer = answers[item.id]
      if (!isFilled(item, answer)) continue
      await saveAnswer(runId, item.id, {
        isNotApplicable: answer.isNotApplicable,
        valueBool: answer.valueBool,
        valueNumber: answer.valueNumber === '' ? null : Number(answer.valueNumber),
        valueText: answer.valueText,
      })
    }
  }

  async function handleSave(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await persist()
      setNotice('Antwoorden opgeslagen.')
      await reload()
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleComplete() {
    setError('')
    setNotice('')
    if (items.some((item) => !isFilled(item, answers[item.id] || emptyAnswer(item)))) {
      setError('Beantwoord eerst alle controlepunten, of kies niet van toepassing.')
      return
    }
    setBusy(true)
    try {
      await persist()
      await completeRun(runId)
      setNotice('Registratie afgerond.')
      await reload()
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  async function makeDeviation(item) {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await persist()
      const stored = await listAnswers(runId)
      const answer = stored.find((row) => row.checklist_item_id === item.id)
      await createDeviation({
        plantId,
        title: item.label,
        description: `Afwijking bij ${run.checklist_versions?.name || 'checklijst'}.`,
        createdBy: profile.id,
        answerId: answer?.id,
      })
      setNotice('Afwijking vastgelegd. Die staat los van het logboek.')
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  if (!run && !error) return <p>Laden…</p>

  return (
    <>
      <p>
        {checklistId ? <Link to={`/checklijsten/${checklistId}`}>Terug naar de checklijst</Link> : <Link to="/checklijsten">Terug naar checklijsten</Link>}
      </p>
      {run ? (
        <>
          <h1>{run.checklist_versions?.name}</h1>
          <p className="lead">
            {run.checklist_versions?.checklists?.treatment_plants?.name}
            {' · '}versie {run.checklist_versions?.version_number}
            {' · '}{runStatusLabels[run.status]}
            {' · '}{run.performer_name}
            {' · '}{formatWhen(run.started_at)}
          </p>
          <Feedback error={error} notice={notice} />
          <form className="panel" onSubmit={handleSave}>
            {items.map((item) => {
              const answer = answers[item.id] || emptyAnswer(item)
              return (
                <fieldset key={item.id} className="answer-block" disabled={locked || busy}>
                  <legend>{item.label}</legend>
                  <p className="hint">{answerTypeLabels[item.answer_type]}{item.help_text ? ` · ${item.help_text}` : ''}</p>
                  <label className="check-line">
                    <input
                      type="checkbox"
                      checked={answer.isNotApplicable}
                      onChange={(event) => patch(item.id, { isNotApplicable: event.target.checked })}
                    />
                    Niet van toepassing
                  </label>
                  {answer.isNotApplicable ? null : item.answer_type === 'checkbox' ? (
                    <label className="check-line">
                      <input
                        type="checkbox"
                        checked={Boolean(answer.valueBool)}
                        onChange={(event) => patch(item.id, { valueBool: event.target.checked })}
                      />
                      Afgevinkt
                    </label>
                  ) : item.answer_type === 'yes_no' ? (
                    <Field id={`yesno-${item.id}`} label="Antwoord">
                      <select
                        id={`yesno-${item.id}`}
                        value={answer.valueBool === null ? '' : answer.valueBool ? 'yes' : 'no'}
                        onChange={(event) => patch(item.id, { valueBool: event.target.value === '' ? null : event.target.value === 'yes' })}
                      >
                        <option value="">Kies</option>
                        <option value="yes">Ja</option>
                        <option value="no">Nee</option>
                      </select>
                    </Field>
                  ) : item.answer_type === 'number' ? (
                    <Field id={`num-${item.id}`} label="Getal">
                      <input
                        id={`num-${item.id}`}
                        type="number"
                        step="any"
                        value={answer.valueNumber}
                        onChange={(event) => patch(item.id, { valueNumber: event.target.value })}
                      />
                    </Field>
                  ) : (
                    <Field id={`text-${item.id}`} label="Tekst">
                      <textarea
                        id={`text-${item.id}`}
                        rows={3}
                        value={answer.valueText}
                        onChange={(event) => patch(item.id, { valueText: event.target.value })}
                      />
                    </Field>
                  )}
                  {item.answer_type === 'yes_no' && answer.valueBool === false && !answer.isNotApplicable ? (
                    <Button type="button" variant="secondary" disabled={busy} onClick={() => makeDeviation(item)}>
                      Afwijking vastleggen
                    </Button>
                  ) : null}
                </fieldset>
              )
            })}
            {locked ? <p>Deze registratie is afgerond en kan niet meer worden gewijzigd.</p> : (
              <div className="actions">
                <Button type="submit" disabled={busy}>Opslaan</Button>
                <Button type="button" disabled={busy} onClick={handleComplete}>Afronden</Button>
              </div>
            )}
          </form>
        </>
      ) : <Feedback error={error} />}
    </>
  )
}
