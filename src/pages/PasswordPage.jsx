import { useState } from 'react'
import { Link } from 'react-router-dom'
import logo from '../assets/logo-vechtstromen.svg'
import { useAuth } from '../hooks/useAuth'
import { requestPasswordReset, updatePassword } from '../services/auth'
import { Button } from '../components/ui/Button'
import { Field } from '../components/ui/Field'
import { Feedback } from '../components/ui/Feedback'

export function PasswordPage() {
  const { session } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleRequest(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!email.trim()) {
      setError('Vul je e-mailadres in.')
      return
    }
    setBusy(true)
    try {
      await requestPasswordReset(email)
      setNotice('Als dit adres bij ons bekend is, sturen we een mail om een nieuw wachtwoord te kiezen.')
    } catch (caught) {
      setError(caught.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleUpdate(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    if (password.length < 8) {
      setError('Kies een wachtwoord van minstens 8 tekens.')
      return
    }
    setBusy(true)
    try {
      await updatePassword(password)
      setPassword('')
      setNotice('Het wachtwoord is opgeslagen. Je kunt nu verder werken.')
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
        <h1>{session ? 'Nieuw wachtwoord' : 'Wachtwoord vergeten'}</h1>
        {session ? (
          <form onSubmit={handleUpdate}>
            <Field id="new-password" label="Nieuw wachtwoord" hint="Minstens 8 tekens. Je ontvangt geen wachtwoord van een beheerder.">
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={8}
              />
            </Field>
            <Feedback error={error} notice={notice} />
            <Button type="submit" disabled={busy}>{busy ? 'Bezig…' : 'Wachtwoord opslaan'}</Button>
          </form>
        ) : (
          <form onSubmit={handleRequest}>
            <Field id="reset-email" label="E-mailadres">
              <input
                id="reset-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />
            </Field>
            <Feedback error={error} notice={notice} />
            <Button type="submit" disabled={busy}>{busy ? 'Bezig…' : 'Verstuur resetmail'}</Button>
          </form>
        )}
        <p className="aside">
          <Link to="/inloggen">Terug naar inloggen</Link>
          {session ? <> · <Link to="/">Naar het dashboard</Link></> : null}
        </p>
      </section>
    </main>
  )
}
