import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAppData } from '@/data/AppData'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Wordmark } from '@/components/brand/Wordmark'
import { GoogleLogo } from '@/components/brand/GoogleLogo'

export function Welcome() {
  const { signIn, signUp, signInWithGoogle, backendConfigured } = useAppData()
  const [mode, setMode] = useState<'in' | 'up'>('up')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function google() {
    setBusy(true)
    setError(null)
    setNotice(null)
    const err = await signInWithGoogle()
    if (err) {
      setError(err)
      setBusy(false)
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    const err = mode === 'in' ? await signIn(email, password) : await signUp(email, password)
    setBusy(false)
    if (err) setError(err)
    else if (mode === 'up')
      setNotice('Check your email for a link to confirm your account, then sign in.')
  }

  return (
    <div className="mx-auto grid min-h-dvh max-w-5xl items-center gap-10 px-5 py-10 md:grid-cols-[1.1fr_1fr]">
      <div>
        <Wordmark className="mb-8 text-[22px]" />
        <h1 className="max-w-md text-4xl font-semibold leading-[1.05] tracking-tight md:text-5xl">
          A budget that bends with your income.
        </h1>
        <p className="mt-4 max-w-md text-[15px] text-ink-2">
          No bank login. Free. Export or delete your data any time.
        </p>
        <p className="mt-8 flex gap-4 text-sm text-ink-2">
          <Link to="/privacy" className="underline underline-offset-2">
            Privacy
          </Link>
          <Link to="/terms" className="underline underline-offset-2">
            Terms
          </Link>
        </p>
      </div>

      <Card className="p-6">
        <div className="mb-4 flex gap-1 rounded-ctl border border-ring bg-plane p-[3px] text-sm">
          {(['up', 'in'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`flex-1 rounded-[7px] py-1.5 font-medium ${mode === m ? 'bg-surface text-ink ring-1 ring-ring' : 'text-ink-2'}`}
            >
              {m === 'up' ? 'Create account' : 'Sign in'}
            </button>
          ))}
        </div>
        <Button
          type="button"
          variant="secondary"
          onClick={google}
          disabled={busy || !backendConfigured}
          className="w-full"
        >
          Continue with Google
          <GoogleLogo />
        </Button>
        <div className="my-4 flex items-center gap-3 text-xs text-ink-2" aria-hidden>
          <span className="h-px flex-1 bg-grid" />
          or use email
          <span className="h-px flex-1 bg-grid" />
        </div>
        <form onSubmit={submit} className="grid gap-3">
          <label className="grid gap-1.5 text-[13px] font-medium">
            Email
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 rounded-ctl border border-ctl bg-surface px-3 text-sm font-normal"
            />
          </label>
          <label className="grid gap-1.5 text-[13px] font-medium">
            Password
            <input
              type="password"
              required
              minLength={8}
              autoComplete={mode === 'up' ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-10 rounded-ctl border border-ctl bg-surface px-3 text-sm font-normal"
            />
            {mode === 'up' && (
              <span className="text-xs font-normal text-ink-2">At least 8 characters.</span>
            )}
          </label>
          {error && (
            <p role="alert" className="text-[13px] text-ink">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="text-[13px] text-ink-2">
              {notice}
            </p>
          )}
          <Button type="submit" disabled={busy}>
            {mode === 'up' ? 'Create account' : 'Sign in'}
          </Button>
        </form>
        {!backendConfigured && (
          <p className="mt-4 text-xs text-ink-2">
            No backend is connected, so accounts are switched off. Add your Supabase URL and key to
            .env.
          </p>
        )}
      </Card>
    </div>
  )
}
