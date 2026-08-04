import { useEffect, useState } from 'react'
import { useAuthStore } from '../../store/useAuthStore'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { PasswordField } from '../../ui/inputs'

export function ShopPasswordsCard() {
  const ownerPassword = useAuthStore((s) => s.ownerPassword)
  const employeePassword = useAuthStore((s) => s.employeePassword)
  const setShopPasswords = useAuthStore((s) => s.setShopPasswords)

  const [draftOwner, setDraftOwner] = useState(ownerPassword)
  const [draftEmployee, setDraftEmployee] = useState(employeePassword)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setDraftOwner(ownerPassword)
    setDraftEmployee(employeePassword)
  }, [ownerPassword, employeePassword])

  const save = () => {
    setMessage('')
    setError('')
    const result = setShopPasswords({
      ownerPassword: draftOwner,
      employeePassword: draftEmployee,
    })
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMessage('Shop passwords saved. Share the new codes with the crew.')
  }

  return (
    <Card
      id="shop-passwords"
      title="Shop login passwords"
      description="Shared codes for signing into this app. Owner can open Settings; employees cannot."
    >
      <div className="grid gap-3 md:grid-cols-2">
        <PasswordField
          id="owner-password"
          label="Owner password"
          autoComplete="new-password"
          value={draftOwner}
          onChange={(e) => {
            setDraftOwner(e.target.value)
            setMessage('')
            setError('')
          }}
        />
        <PasswordField
          id="employee-password"
          label="Employee password"
          autoComplete="new-password"
          value={draftEmployee}
          onChange={(e) => {
            setDraftEmployee(e.target.value)
            setMessage('')
            setError('')
          }}
        />
      </div>
      <p className="mt-3 text-xs text-cream/40">
        Saved on this device. After changing, use the new codes to sign in here
        and update any other devices the same way. Minimum 4 characters; owner
        and employee must differ.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save}>
          Save passwords
        </Button>
        {message ? (
          <span className="text-sm text-emerald-400">{message}</span>
        ) : null}
        {error ? (
          <span className="text-sm text-red-400" role="alert">
            {error}
          </span>
        ) : null}
      </div>
    </Card>
  )
}
