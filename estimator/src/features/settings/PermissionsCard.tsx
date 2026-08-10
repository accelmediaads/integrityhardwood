import { useEffect, useState } from 'react'
import {
  ADMIN_ROLE_ID,
  ASSIGNABLE_PERMISSIONS,
  PERMISSION_LABELS,
  type Permission,
  type ShopRole,
} from '../../services/auth'
import { useAuthStore } from '../../store/useAuthStore'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { PasswordField, TextField } from '../../ui/inputs'

type DraftRole = {
  id?: string
  name: string
  password: string
  permissions: Permission[]
}

const emptyDraft = (): DraftRole => ({
  name: '',
  password: '',
  permissions: [
    'createEstimates',
    'editDraftEstimates',
    'viewSchedule',
  ],
})

function PermissionChecks({
  value,
  onChange,
}: {
  value: Permission[]
  onChange: (next: Permission[]) => void
}) {
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {ASSIGNABLE_PERMISSIONS.map((perm) => {
        const checked = value.includes(perm)
        return (
          <label
            key={perm}
            className="flex items-start gap-2 text-sm text-cream/80"
          >
            <input
              type="checkbox"
              className="mt-1"
              checked={checked}
              onChange={() => {
                onChange(
                  checked
                    ? value.filter((p) => p !== perm)
                    : [...value, perm],
                )
              }}
            />
            <span>{PERMISSION_LABELS[perm]}</span>
          </label>
        )
      })}
    </div>
  )
}

function RoleEditor({
  draft,
  onChange,
  onSave,
  onCancel,
  saveLabel,
}: {
  draft: DraftRole
  onChange: (next: DraftRole) => void
  onSave: () => void
  onCancel: () => void
  saveLabel: string
}) {
  return (
    <div className="mt-3 grid gap-3 rounded-[4px] border border-cream/10 bg-dark/40 p-3">
      <div className="grid gap-3 md:grid-cols-2">
        <TextField
          label="Role name"
          value={draft.name}
          onChange={(e) => onChange({ ...draft, name: e.target.value })}
        />
        <PasswordField
          label="Password"
          autoComplete="new-password"
          value={draft.password}
          onChange={(e) => onChange({ ...draft, password: e.target.value })}
        />
      </div>
      <PermissionChecks
        value={draft.permissions}
        onChange={(permissions) => onChange({ ...draft, permissions })}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={onSave}>
          {saveLabel}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

export function PermissionsCard() {
  const roles = useAuthStore((s) => s.roles)
  const canManage = useAuthStore((s) => s.hasPermission('manageRoles'))
  const upsertRole = useAuthStore((s) => s.upsertRole)
  const deleteRole = useAuthStore((s) => s.deleteRole)
  const setAdminPassword = useAuthStore((s) => s.setAdminPassword)

  const admin = roles.find((r) => r.id === ADMIN_ROLE_ID)
  const otherRoles = roles.filter((r) => r.id !== ADMIN_ROLE_ID)

  const [adminPassword, setAdminPasswordDraft] = useState(
    admin?.password ?? '',
  )
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<DraftRole | null>(null)
  const [adding, setAdding] = useState(false)
  const [newDraft, setNewDraft] = useState<DraftRole>(emptyDraft)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    setAdminPasswordDraft(admin?.password ?? '')
  }, [admin?.password])

  if (!canManage) return null

  const clearFeedback = () => {
    setMessage('')
    setError('')
  }

  const saveAdminPassword = () => {
    clearFeedback()
    const result = setAdminPassword(adminPassword)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setMessage('Admin password saved.')
  }

  const startEdit = (role: ShopRole) => {
    clearFeedback()
    setAdding(false)
    setEditingId(role.id)
    setDraft({
      id: role.id,
      name: role.name,
      password: role.password,
      permissions: [...role.permissions],
    })
  }

  const saveEdit = () => {
    if (!draft?.id) return
    clearFeedback()
    const result = upsertRole(draft)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setEditingId(null)
    setDraft(null)
    setMessage(`Saved “${result.role.name}”.`)
  }

  const saveNew = () => {
    clearFeedback()
    const result = upsertRole(newDraft)
    if (!result.ok) {
      setError(result.error)
      return
    }
    setAdding(false)
    setNewDraft(emptyDraft())
    setMessage(`Created “${result.role.name}”.`)
  }

  const onDelete = (role: ShopRole) => {
    if (
      !window.confirm(
        `Delete role “${role.name}”? Anyone using that password will be signed out.`,
      )
    ) {
      return
    }
    clearFeedback()
    const result = deleteRole(role.id)
    if (!result.ok) {
      setError(result.error)
      return
    }
    if (editingId === role.id) {
      setEditingId(null)
      setDraft(null)
    }
    setMessage(`Deleted “${role.name}”.`)
  }

  return (
    <Card
      id="permissions"
      title="Roles & permissions"
      description="Admin has full access permanently. Create other roles, set their passwords, and choose what each can do."
    >
      <div className="rounded-[4px] border border-gold/25 bg-gold/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-cream">Admin</p>
            <p className="text-xs text-cream/50">
              Permanent role — all permissions. Password only.
            </p>
          </div>
          <span className="rounded-[3px] border border-gold/40 px-2 py-0.5 text-[0.65rem] uppercase tracking-[0.14em] text-gold">
            All access
          </span>
        </div>
        <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
          <PasswordField
            id="admin-password"
            label="Admin password"
            autoComplete="new-password"
            value={adminPassword}
            onChange={(e) => {
              setAdminPasswordDraft(e.target.value)
              clearFeedback()
            }}
          />
          <Button type="button" onClick={saveAdminPassword}>
            Save password
          </Button>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        {otherRoles.map((role) => (
          <div
            key={role.id}
            className="rounded-[4px] border border-cream/10 bg-dark/30 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-cream">{role.name}</p>
                <p className="mt-1 text-xs text-cream/45">
                  {role.permissions.length
                    ? role.permissions
                        .map((p) => PERMISSION_LABELS[p])
                        .join(' · ')
                    : 'No permissions'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => startEdit(role)}
                >
                  Edit
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => onDelete(role)}
                >
                  Delete
                </Button>
              </div>
            </div>
            {editingId === role.id && draft ? (
              <RoleEditor
                draft={draft}
                onChange={setDraft}
                onSave={saveEdit}
                onCancel={() => {
                  setEditingId(null)
                  setDraft(null)
                }}
                saveLabel="Save role"
              />
            ) : null}
          </div>
        ))}
      </div>

      {adding ? (
        <RoleEditor
          draft={newDraft}
          onChange={setNewDraft}
          onSave={saveNew}
          onCancel={() => {
            setAdding(false)
            setNewDraft(emptyDraft())
          }}
          saveLabel="Create role"
        />
      ) : (
        <Button
          type="button"
          variant="secondary"
          className="mt-4"
          onClick={() => {
            clearFeedback()
            setEditingId(null)
            setDraft(null)
            setAdding(true)
            setNewDraft(emptyDraft())
          }}
        >
          Add role
        </Button>
      )}

      {message ? (
        <p className="mt-3 text-sm text-emerald-400">{message}</p>
      ) : null}
      {error ? (
        <p className="mt-3 text-sm text-red-400" role="alert">
          {error}
        </p>
      ) : null}
    </Card>
  )
}
