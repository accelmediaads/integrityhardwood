import { useEffect, useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { roleLabel } from '../services/auth'
import { LoginScreen } from '../screens/LoginScreen'
import { useAuthStore } from '../store/useAuthStore'
import { applyColorMode, useUiStore, type ColorMode } from '../store/useUiStore'
import { Button } from './Button'

function navClass({ isActive }: { isActive: boolean }): string {
  return `rounded-[4px] px-3 py-2 text-xs font-medium uppercase tracking-[0.12em] transition ${
    isActive
      ? 'text-gold'
      : 'text-cream/60 hover:text-cream'
  }`
}

function ThemeToggle() {
  const colorMode = useUiStore((s) => s.colorMode)
  const setColorMode = useUiStore((s) => s.setColorMode)

  const modes: { id: ColorMode; label: string }[] = [
    { id: 'dark', label: 'Dark' },
    { id: 'light', label: 'Light' },
  ]

  return (
    <div
      className="flex shrink-0 rounded-[4px] border border-cream/15 bg-dark/60 p-0.5"
      role="group"
      aria-label="Color theme"
    >
      {modes.map((mode) => {
        const active = colorMode === mode.id
        return (
          <button
            key={mode.id}
            type="button"
            onClick={() => setColorMode(mode.id)}
            className={`min-h-9 rounded-[3px] px-3 text-[0.65rem] font-semibold uppercase tracking-[0.14em] transition ${
              active
                ? 'bg-gold/20 text-gold'
                : 'text-cream/50 hover:text-cream'
            }`}
          >
            {mode.label}
          </button>
        )
      })}
    </div>
  )
}

export function Layout() {
  const colorMode = useUiStore((s) => s.colorMode)
  const role = useAuthStore((s) => s.role)
  const logout = useAuthStore((s) => s.logout)
  const isOwner = role === 'owner'
  const [authReady, setAuthReady] = useState(() =>
    useAuthStore.persist.hasHydrated(),
  )

  useEffect(() => {
    applyColorMode(colorMode)
  }, [colorMode])

  useEffect(() => {
    const unsub = useAuthStore.persist.onFinishHydration(() => {
      setAuthReady(true)
    })
    setAuthReady(useAuthStore.persist.hasHydrated())
    return unsub
  }, [])

  if (!authReady) {
    return <div className="min-h-full bg-dark" aria-busy="true" />
  }

  if (!role) {
    return (
      <div className="flex min-h-full flex-col">
        <LoginScreen />
      </div>
    )
  }

  return (
    <div className="flex min-h-full flex-col">
      <header className="no-print sticky top-0 z-20 border-b border-cream/10 bg-dark/85 backdrop-blur pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-4">
          <NavLink to="/" className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-[4px] bg-gold/10 ring-1 ring-gold/30">
              <span className="font-display text-lg font-bold text-gold">I</span>
            </span>
            <span className="flex flex-col leading-none">
              <span className="font-display text-lg font-bold tracking-tight text-cream">
                Integrity Hardwood
              </span>
              <span className="mt-0.5 text-[0.6rem] uppercase tracking-[0.3em] text-gold">
                Estimator
              </span>
            </span>
          </NavLink>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[0.65rem] uppercase tracking-[0.14em] text-cream/45">
              {roleLabel(role)}
            </span>
            <ThemeToggle />
            <nav className="flex items-center gap-1 sm:gap-2">
              <NavLink to="/" end className={navClass}>
                Estimates
              </NavLink>
              <NavLink to="/schedule" className={navClass}>
                Schedule
              </NavLink>
              <NavLink to="/reports" className={navClass}>
                Reports
              </NavLink>
              {isOwner ? (
                <NavLink to="/settings" className={navClass}>
                  Settings
                </NavLink>
              ) : null}
            </nav>
            <Button type="button" variant="ghost" onClick={logout}>
              Log out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}
