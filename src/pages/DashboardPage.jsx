import { useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { loadDashboard } from '../services/dashboard'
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

  const isCentral = profile.role === 'central_admin'

  return (
    <>
      <h1>Dashboard</h1>
      <p className="lead">
        {isCentral
          ? 'Overzicht van alle werkeenheden.'
          : 'Overzicht van je eigen werkeenheid. Gegevens van andere eenheden zijn niet zichtbaar.'}
      </p>
      <Feedback error={error} />
      {!data && !error ? <p>Laden…</p> : null}
      {data ? (
        <>
          <section className="cards" aria-label="Aantallen">
            {isCentral ? (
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
            <article className="card">
              <p>Gebruikers</p>
              <strong>{data.users}</strong>
            </article>
          </section>
          {!isCentral ? (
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
