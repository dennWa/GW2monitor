import React, { useEffect, useState } from 'react'
import { LogIn, LogOut, UserRound } from 'lucide-react'
import { Modal } from './ui'
import { supabase } from './supabase'

function message(error) {
  if (error.code === 'invalid_credentials') return 'E-Mail-Adresse oder Passwort ist falsch.'
  if (error.code === 'email_not_confirmed') return 'Bestätige zuerst deine E-Mail-Adresse.'
  if (error.status === 429) return 'Zu viele Versuche. Bitte warte kurz und versuche es erneut.'
  return 'Die Anmeldung konnte nicht verarbeitet werden. Bitte versuche es erneut.'
}

function AccountDialog({ user, close }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const { error } = user
        ? await supabase.auth.signOut({ scope: 'local' })
        : await supabase.auth.signInWithPassword({
            email: form.get('email').trim(),
            password: form.get('password'),
          })
      if (error) {
        setError(user ? 'Abmeldung fehlgeschlagen. Bitte versuche es erneut.' : message(error))
      } else {
        close()
      }
    } catch {
      setError('Supabase ist momentan nicht erreichbar. Bitte prüfe deine Verbindung.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={user ? 'Mein Konto' : 'Bei GW2 Monitor anmelden'} close={close} className="account-dialog">
      <form className="form" onSubmit={submit} aria-busy={busy}>
        {user ? (
          <div className="account-email">
            <UserRound aria-hidden="true" />
            <span>{user.email}</span>
          </div>
        ) : (
          <>
            <label>
              E-Mail-Adresse
              <input className="input" type="email" name="email" autoComplete="username" required autoFocus />
            </label>
            <label>
              Passwort
              <input
                className="input"
                type="password"
                name="password"
                autoComplete="current-password"
                required
              />
            </label>
          </>
        )}
        {error && (
          <span className="negative" role="alert">
            {error}
          </span>
        )}
        <button className="button primary" disabled={busy}>
          {user ? <LogOut aria-hidden="true" /> : <LogIn aria-hidden="true" />}
          {user ? (busy ? 'Melde ab …' : 'Abmelden') : busy ? 'Melde an …' : 'Anmelden'}
        </button>
      </form>
    </Modal>
  )
}

export default function AccountLogin() {
  const [user, setUser] = useState(undefined)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null)
    })
    return () => subscription.unsubscribe()
  }, [])

  return (
    <>
      <button
        className="button primary account-login"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        disabled={user === undefined}
      >
        {user ? <UserRound aria-hidden="true" /> : <LogIn aria-hidden="true" />}
        {user ? 'Mein Konto' : 'Anmelden'}
      </button>
      {open && <AccountDialog user={user} close={() => setOpen(false)} />}
    </>
  )
}
