import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import { isSupabaseConfigured } from './lib/supabaseClient'
import { AppShell } from './components/layout/AppShell'
import { LoginPage } from './pages/LoginPage'
import { PasswordPage } from './pages/PasswordPage'
import { DashboardPage } from './pages/DashboardPage'
import { WorkUnitsPage } from './pages/WorkUnitsPage'
import { TreatmentPlantsPage } from './pages/TreatmentPlantsPage'
import { UsersPage } from './pages/UsersPage'
import { AuditPage } from './pages/AuditPage'
import { PlaceholderPage } from './pages/PlaceholderPage'

function RequireAuth() {
  const { session, loading } = useAuth()
  if (!isSupabaseConfigured) return <LoginPage />
  if (loading) return <main className="page" id="inhoud"><p>Laden…</p></main>
  if (!session) return <Navigate to="/inloggen" replace />
  return <AppShell />
}

export default function App() {
  return (
    <Routes>
      <Route path="/inloggen" element={<LoginPage />} />
      <Route path="/wachtwoord" element={<PasswordPage />} />
      <Route element={<RequireAuth />}>
        <Route index element={<DashboardPage />} />
        <Route path="werkeenheden" element={<WorkUnitsPage />} />
        <Route path="zuiveringen" element={<TreatmentPlantsPage />} />
        <Route
          path="checklijsten"
          element={(
            <PlaceholderPage
              title="Checklijsten"
              text="Checklijsten volgen nadat fase 2 is getest en goedgekeurd. Een gepubliceerde versie en haar controlepunten zijn in de database al onveranderbaar."
            />
          )}
        />
        <Route
          path="logboeken"
          element={(
            <PlaceholderPage
              title="Logboeken"
              text="Logboeken volgen later. Een afwijking is een apart gegeven en kan daarna gekoppeld worden aan een logboekregel."
            />
          )}
        />
        <Route path="gebruikers" element={<UsersPage />} />
        <Route path="wijzigingen" element={<AuditPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
