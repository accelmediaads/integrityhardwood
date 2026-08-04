import { useState } from 'react'
import type { FormEvent } from 'react'
import { useAuthStore } from '../store/useAuthStore'
import { Button } from '../ui/Button'
import { TextField } from '../ui/inputs'

export function LoginScreen() {
  const login = useAuthStore((s) => s.login)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    const ok = login(password)
    if (!ok) {
      setError('Wrong password. Ask the owner for the shop code.')
      return
    }
    setError(null)
    setPassword('')
  }

  return (
    <div className="flex min-h-full flex-col items-center justify-center px-6 py-16">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-[4px] bg-gold/10 ring-1 ring-gold/30">
            <span className="font-display text-2xl font-bold text-gold">I</span>
          </span>
          <h1 className="font-display text-2xl font-bold tracking-tight text-cream">
            Integrity Hardwood
          </h1>
          <p className="mt-1 text-[0.65rem] uppercase tracking-[0.3em] text-gold">
            Estimator
          </p>
          <p className="mt-4 text-sm text-cream/55">
            Enter the shop password to continue.
          </p>
        </div>

        <form
          onSubmit={onSubmit}
          className="rounded-[4px] border border-cream/10 bg-deep p-6"
        >
          <TextField
            id="shop-password"
            label="Password"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              if (error) setError(null)
            }}
          />
          {error ? (
            <p className="mt-3 text-sm text-red-300" role="alert">
              {error}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="mt-5 w-full">
            Sign in
          </Button>
        </form>
      </div>
    </div>
  )
}
