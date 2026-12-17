import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import logo from '../assets/logo-vechtstromen.svg'
import { isSupabaseConfigured } from '../lib/supabaseClient'
import { useAuth } from '../hooks/useAuth'
import { signIn } from '../services/auth'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Feedback } from '../components/ui/Feedback'

export function LoginPage() {
  const { session, loading } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!isSupabaseConfigured) {
    return (
      <main className="auth-screen" id="inhoud">
        <section className="auth-card">
          <h1>Supabase ontbreekt</h1>
          <p>Maak <code>.env.local</code> met <code>VITE_SUPABASE_URL</code> en <code>VITE_SUPABASE_ANON_KEY</code>.</p>
        </section>
      </main>
    )
  }

  if (!loading && session) return <Navigate to="/" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (!email.trim() || !password) {
      setError('Vul e-mailadres en wachtwoord in.')
      return
    }
    setBusy(true)
    try {
      await signIn(email, password)
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-screen" id="inhoud">
      <section className="auth-card">
        <img className="logo" src={logo} alt="Logo waterschap Vechtstromen" />
        <h1>Inloggen</h1>
        <p className="lead">Controle en checklijsten voor de zuiveringen.</p>
        <form onSubmit={handleSubmit}>
          <Field id="email" label="E-mailadres">
            <input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
          </Field>
          <Field id="password" label="Wachtwoord">
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </Field>
          <Feedback error={error} />
          <Button type="submit" disabled={busy}>{busy ? 'Bezig…' : 'Inloggen'}</Button>
        </form>
        <p className="aside">
          <Link to="/wachtwoord">Wachtwoord vergeten</Link>
        </p>
      </section>
    </main>
  )
}
