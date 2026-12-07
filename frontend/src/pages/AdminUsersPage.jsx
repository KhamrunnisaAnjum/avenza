import React, { useEffect, useState } from 'react'
import { Check, Plus, UserCheck, X } from 'lucide-react'
import {
  adminCreateUser,
  approveUserRegistration,
  fetchFacilities,
  fetchUsers,
  rejectUserRegistration,
  updateUserAccount,
} from '../api/client'
import { ErrorState, LoadingState, StatusBadge } from '../components/StatusBadge'

const ROLES = [
  'Network Administrator',
  'Hospital Inventory Coordinator',
  'Procurement Officer',
]

export function AdminUsersPage() {
  const [users, setUsers] = useState([])
  const [facilities, setFacilities] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [toast, setToast] = useState(null)

  const [showAdd, setShowAdd] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('Hospital Inventory Coordinator')
  const [facilityId, setFacilityId] = useState('')
  const [busy, setBusy] = useState(false)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [uRes, fRes] = await Promise.all([fetchUsers(), fetchFacilities()])
      setUsers(uRes.users || [])
      const facs = fRes.facilities || []
      setFacilities(facs)
      if (!facilityId && facs.length > 0) {
        setFacilityId(String(facs[0].id))
      }
    } catch (err) {
      setError(err?.response?.data?.detail || err.message || 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const handleCreateUser = async (e) => {
    e.preventDefault()
    setBusy(true)
    setToast(null)
    try {
      const created = await adminCreateUser({
        full_name: fullName,
        email,
        password,
        role,
        facility_id:
          role === 'Hospital Inventory Coordinator' && facilityId
            ? Number(facilityId)
            : null,
      })
      setToast({
        type: 'success',
        text: `Created active user '${created.email}' (${created.role}).`,
      })
      setFullName('')
      setEmail('')
      setPassword('')
      setShowAdd(false)
      await load()
    } catch (err) {
      setToast({
        type: 'error',
        text: err?.response?.data?.detail || 'Failed to create user.',
      })
    } finally {
      setBusy(false)
    }
  }

  const handleApprove = async (u) => {
    setBusy(true)
    setToast(null)
    try {
      const updated = await approveUserRegistration(u.id)
      setToast({
        type: 'success',
        text: `Approved ${updated.full_name} (${updated.email}) as ${updated.role}.`,
      })
      await load()
    } catch (err) {
      setToast({
        type: 'error',
        text: err?.response?.data?.detail || 'Approval failed.',
      })
    } finally {
      setBusy(false)
    }
  }

  const handleReject = async (u) => {
    if (!window.confirm(`Reject registration request from ${u.full_name} (${u.email})?`)) {
      return
    }
    setBusy(true)
    setToast(null)
    try {
      const updated = await rejectUserRegistration(u.id)
      setToast({
        type: 'success',
        text: `Rejected registration request for ${updated.email}.`,
      })
      await load()
    } catch (err) {
      setToast({
        type: 'error',
        text: err?.response?.data?.detail || 'Rejection failed.',
      })
    } finally {
      setBusy(false)
    }
  }

  const handleUpdate = async (userId, patch) => {
    setToast(null)
    try {
      await updateUserAccount(userId, patch)
      setToast({ type: 'success', text: 'User permissions updated.' })
      await load()
    } catch (err) {
      setToast({
        type: 'error',
        text: err?.response?.data?.detail || 'Failed to update user.',
      })
    }
  }

  if (loading) return <LoadingState message="Loading network users..." />
  if (error) return <ErrorState message={error} onRetry={load} />

  const pendingUsers = users.filter((u) => u.account_status === 'PENDING_APPROVAL')
  const directoryUsers = users.filter((u) => u.account_status !== 'PENDING_APPROVAL')

  return (
    <div className="space-y-6">
      {toast && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs font-medium ${
            toast.type === 'success'
              ? 'border-teal-200 bg-teal-50 text-teal-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Users &amp; Role-Based Access
          </h2>
          <p className="text-xs text-slate-500">
            Review pending registrations, create operational users, and assign hospital scopes
          </p>
        </div>
        <button
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
        >
          <Plus className="h-3.5 w-3.5" />
          {showAdd ? 'Cancel' : 'Add User'}
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleCreateUser}
          className="rounded-xl border border-slate-200/80 bg-white p-5 space-y-4"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Create New Operational User
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email Address"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Temporary Password (6+ chars)"
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            {role === 'Hospital Inventory Coordinator' ? (
              <select
                required
                value={facilityId}
                onChange={(e) => setFacilityId(e.target.value)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-xs bg-white"
              >
                {facilities.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex items-center text-xs text-slate-400 px-2">
                Network-wide access
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save User'}
            </button>
          </div>
        </form>
      )}

      {/* Pending User Registrations Section */}
      <section className="rounded-xl border border-amber-200/80 bg-white p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 text-amber-600" />
            <h3 className="text-sm font-semibold text-slate-900">
              Pending User Registrations ({pendingUsers.length})
            </h3>
          </div>
          <span className="text-[11px] text-slate-500">
            Approve or reject self-registered requests before login access is granted
          </span>
        </div>

        {pendingUsers.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            No pending registration requests right now.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Applicant</th>
                  <th className="py-2 pr-3 font-medium">Email</th>
                  <th className="py-2 pr-3 font-medium">Requested Role</th>
                  <th className="py-2 pr-3 font-medium">Hospital / Assignment</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 font-medium text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pendingUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      {u.full_name}
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{u.email}</td>
                    <td className="py-2.5 pr-3 text-slate-800">{u.role}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{u.facility_name}</td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge label="Warning" />
                    </td>
                    <td className="py-2.5 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={() => handleApprove(u)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                      >
                        <Check className="h-3 w-3" />
                        Approve
                      </button>
                      <button
                        onClick={() => handleReject(u)}
                        disabled={busy}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:text-rose-700 disabled:opacity-50"
                      >
                        <X className="h-3 w-3" />
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Active & Managed User Directory */}
      <section className="rounded-xl border border-slate-200/80 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          User Directory ({directoryUsers.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Name</th>
                <th className="py-2 pr-3 font-medium">Email</th>
                <th className="py-2 pr-3 font-medium">Role</th>
                <th className="py-2 pr-3 font-medium">Assigned Hospital</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {directoryUsers.map((u) => (
                <tr key={u.id}>
                  <td className="py-2.5 pr-3 font-medium text-slate-900">
                    {u.full_name}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">{u.email}</td>
                  <td className="py-2.5 pr-3">
                    <select
                      value={u.role}
                      onChange={(e) => handleUpdate(u.id, { role: e.target.value })}
                      className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 pr-3">
                    {u.role === 'Hospital Inventory Coordinator' ? (
                      <select
                        value={u.facility_id || ''}
                        onChange={(e) =>
                          handleUpdate(u.id, {
                            facility_id: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs"
                      >
                        <option value="">Select hospital...</option>
                        {facilities.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-slate-500">{u.facility_name}</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">
                    <StatusBadge
                      label={
                        u.account_status === 'REJECTED'
                          ? 'Infeasible'
                          : u.is_active
                          ? 'Healthy'
                          : 'Monitor'
                      }
                    />
                  </td>
                  <td className="py-2.5 text-right">
                    <button
                      onClick={() => handleUpdate(u.id, { is_active: !u.is_active })}
                      className="text-xs font-medium text-teal-700 hover:text-teal-800"
                    >
                      {u.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
