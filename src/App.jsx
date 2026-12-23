import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import { isSupabaseConfigured } from './lib/supabaseClient'
import { canSeeAudit, canSeeUsers } from './lib/roles'
import { AppShell } from './components/layout/AppShell'
import { LoginPage } from './pages/LoginPage'
import { PasswordPage } from './pages/PasswordPage'
import { DashboardPage } from './pages/DashboardPage'
import { WorkUnitsPage } from './pages/WorkUnitsPage'
import { TreatmentPlantsPage } from './pages/TreatmentPlantsPage'
import { UsersPage } from './pages/UsersPage'
import { AuditPage } from './pages/AuditPage'
import { ChecklistsPage } from './pages/ChecklistsPage'
import { ChecklistDetailPage } from './pages/ChecklistDetailPage'
import { ChecklistRunPage } from './pages/ChecklistRunPage'
import { LogbooksPage } from './pages/LogbooksPage'

function RequireAuth() {
  const { session, loading } = useAuth()
  if (!isSupabaseConfigured) return <LoginPage />
  if (loading) return <main className="page" id="inhoud"><p>Laden…</p></main>
  if (!session) return <Navigate to="/inloggen" replace />
  return <AppShell />
}

function RequirePage({ allow, children }) {
  const { profile } = useAuth()
  if (!profile || !allow(profile.role)) return <Navigate to="/" replace />
  return children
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
        <Route path="checklijsten" element={<ChecklistsPage />} />
        <Route path="checklijsten/:checklistId" element={<ChecklistDetailPage />} />
        <Route path="registraties/:runId" element={<ChecklistRunPage />} />
        <Route path="logboeken" element={<LogbooksPage />} />
        <Route path="gebruikers" element={<RequirePage allow={canSeeUsers}><UsersPage /></RequirePage>} />
        <Route path="wijzigingen" element={<RequirePage allow={canSeeAudit}><AuditPage /></RequirePage>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
