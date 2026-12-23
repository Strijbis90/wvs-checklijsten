import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { canSeeUsers, seesAllUnits } from '../lib/roles'
import { loadDashboard } from '../services/dashboard'
import { frequencyLabels } from '../lib/labels'
import { Feedback } from '../components/ui/Feedback'
import { StatusBadge } from '../components/ui/StatusBadge'

export function DashboardPage() {
  const { profile } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    loadDashboard(profile)
      .then((result) => {
        if (active) setData(result)
      })
      .catch((caught) => {
        if (active) setError(caught.message)
      })
    return () => {
      active = false
    }
  }, [profile])

  const seesAll = seesAllUnits(profile.role)
  const showUsers = canSeeUsers(profile.role)

  return (
    <>
      <h1>Dashboard</h1>
      <p className="lead">
        {seesAll
          ? 'Overzicht van alle werkeenheden.'
          : 'Overzicht van je eigen werkeenheid. Gegevens van andere eenheden zijn niet zichtbaar.'}
      </p>
      <Feedback error={error} />
      {!data && !error ? <p>Laden…</p> : null}
      {data ? (
        <>
          <section className="cards" aria-label="Aantallen">
            {seesAll ? (
              <article className="card">
                <p>Werkeenheden</p>
                <strong>{data.units}</strong>
              </article>
            ) : (
              <article className="card">
                <p>Werkeenheid</p>
                <strong>{data.unit?.name || 'Niet gekoppeld'}</strong>
              </article>
            )}
            <article className="card">
              <p>Zuiveringen</p>
              <strong>{data.plants}</strong>
            </article>
            {showUsers ? (
              <article className="card">
                <p>Gebruikers</p>
                <strong>{data.users}</strong>
              </article>
            ) : null}
            <article className="card">
              <p>Nog uit te voeren</p>
              <strong>{data.due.length}</strong>
            </article>
            <article className="card">
              <p>Open afwijkingen</p>
              <strong>{data.openDeviations}</strong>
            </article>
          </section>
          <section>
            <h2>Openstaande controles</h2>
            {data.due.length === 0 ? <p>Er staan geen checklijsten open.</p> : (
              <ul className="plain-list">
                {data.due.map((row) => (
                  <li key={row.id}>
                    <span>
                      <Link to={`/checklijsten/${row.id}`}>{row.name}</Link>
                      {' · '}
                      {row.treatment_plants?.name}
                      {' · '}
                      {frequencyLabels[row.frequency]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {!seesAll ? (
            <section>
              <h2>Eigen zuiveringen</h2>
              {data.plantsList.length === 0 ? <p>Er zijn nog geen zuiveringen in je werkeenheid.</p> : (
                <ul className="plain-list">
                  {data.plantsList.map((plant) => (
                    <li key={plant.id}>
                      <span>{plant.name}</span>
                      <StatusBadge active={plant.active} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ) : null}
        </>
      ) : null}
    </>
  )
}
