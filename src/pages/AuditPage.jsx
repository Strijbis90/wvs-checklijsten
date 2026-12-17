import { useEffect, useState } from 'react'
import { listAudit } from '../services/audit'
import { entityLabels, formatWhen } from '../lib/labels'
import { Feedback } from '../components/ui/Feedback'

export function AuditPage() {
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    listAudit()
      .then(setRows)
      .catch((caught) => setError(caught.message))
  }, [])

  return (
    <>
      <h1>Wijzigingen</h1>
      <p className="lead">
        Rechten, werkeenheden, zuiveringen en checklijsten blijven hier terug te lezen. Het logboek zelf is geen wijziging.
      </p>
      <Feedback error={error} />
      {rows.length === 0 && !error ? <p>Nog geen wijzigingen.</p> : null}
      {rows.length > 0 ? (
        <div className="table-wrap">
          <table>
            <caption>Laatste 100 wijzigingen binnen jouw rechten</caption>
            <thead>
              <tr>
                <th>Wanneer</th>
                <th>Wie</th>
                <th>Onderdeel</th>
                <th>Wat</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{formatWhen(row.occurred_at)}</td>
                  <td>{row.actor_name || row.actor_email || 'Systeem'}</td>
                  <td>{entityLabels[row.entity_type] || row.entity_type}</td>
                  <td>
                    {row.summary}
                    <details>
                      <summary>Details</summary>
                      <pre>{JSON.stringify(row.changes, null, 2)}</pre>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </>
  )
}
