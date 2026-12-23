import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import logo from '../../assets/logo-vechtstromen.svg'
import { roleLabels } from '../../lib/labels'
import { signOut } from '../../services/auth'
import { useAuth } from '../../hooks/useAuth'
import { canSeeAudit, canSeeUsers } from '../../lib/roles'
import { Button } from '../ui/Button'

const links = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/werkeenheden', label: 'Werkeenheden' },
  { to: '/zuiveringen', label: 'Zuiveringen' },
  { to: '/checklijsten', label: 'Checklijsten' },
  { to: '/logboeken', label: 'Logboeken' },
  { to: '/gebruikers', label: 'Gebruikers', visible: canSeeUsers },
  { to: '/wijzigingen', label: 'Wijzigingen', visible: canSeeAudit },
]

export function AppShell() {
  const { profile, profileError } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)

  async function handleSignOut() {
    await signOut()
  }

  if (profileError) {
    return (
      <main className="page narrow" id="inhoud">
        <p role="alert" className="message error">{profileError}</p>
        <Button type="button" onClick={handleSignOut}>Uitloggen</Button>
      </main>
    )
  }

  if (!profile) {
    return (
      <main className="page narrow" id="inhoud">
        <p>Profiel niet gevonden. Vraag de beheerder of de databasemigratie is uitgevoerd.</p>
        <Button type="button" onClick={handleSignOut}>Uitloggen</Button>
      </main>
    )
  }

  if (!profile.active) {
    return (
      <main className="page narrow" id="inhoud">
        <img className="logo" src={logo} alt="Logo waterschap Vechtstromen" />
        <h1>Account niet actief</h1>
        <p>Je account is gedeactiveerd. Een centrale beheerder kan het opnieuw activeren.</p>
        <Button type="button" onClick={handleSignOut}>Uitloggen</Button>
      </main>
    )
  }

  const visible = links.filter((link) => !link.visible || link.visible(profile.role))

  return (
    <>
      <a className="skip" href="#inhoud">Ga naar de inhoud</a>
      <header className="topbar">
        <img className="logo" src={logo} alt="Logo waterschap Vechtstromen" />
        <div className="titles">
          <p className="appname">Controle en checklijsten</p>
        </div>
        <div className="userbox">
          <strong>{profile.full_name || profile.email}</strong>
          <span>{roleLabels[profile.role] || profile.role}</span>
          <Button type="button" variant="secondary" onClick={handleSignOut}>Uitloggen</Button>
        </div>
      </header>
      <button
        type="button"
        className="menu-toggle"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        Menu
      </button>
      <nav className={menuOpen ? 'open' : undefined} aria-label="Hoofdmenu">
        {visible.map((link) => (
          <NavLink key={link.to} to={link.to} end={link.end} onClick={() => setMenuOpen(false)}>
            {link.label}
          </NavLink>
        ))}
      </nav>
      <main className="page" id="inhoud">
        <Outlet />
      </main>
    </>
  )
}
