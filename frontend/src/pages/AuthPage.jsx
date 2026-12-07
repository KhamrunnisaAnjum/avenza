import React, { useState } from 'react'
import { Eye, EyeOff, Lock, Mail } from 'lucide-react'
import { loginUser, setStoredToken } from '../api/client'
import { AvenzaLogo } from '../components/AvenzaLogo'

const DEMO_ACCOUNTS = [
  {
    id: 'coordinator',
    short: 'Coordinator',
    label: 'Hospital Inventory Coordinator',
    email: 'coordinator@avenza.health',
    password: 'AvenzaCoord2026!',
  },
  {
    id: 'admin',
    short: 'Administrator',
    label: 'Network Administrator',
    email: 'admin@avenza.health',
    password: 'AvenzaAdmin2026!',
  },
  {
    id: 'procurement',
    short: 'Procurement',
    label: 'Procurement Officer',
    email: 'procurement@avenza.health',
    password: 'AvenzaProc2026!',
  },
]

export function AuthPage({ onAuthenticated }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [demoId, setDemoId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  const handleSelectDemo = (account) => {
    setDemoId(account.id)
    setEmail(account.email)
    setPassword(account.password)
    setError(null)
  }

  const handleSignIn = async (e) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Please enter both email address and password.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await loginUser({ email: email.trim(), password })
      setStoredToken(res.access_token)
      onAuthenticated(res.user)
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          err.message ||
          'Authentication failed. Please check your credentials.'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-7 flex justify-center">
          <AvenzaLogo />
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-7">
          <div className="mb-5 flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-[11px] font-medium">
            {DEMO_ACCOUNTS.map((account) => {
              const isActive = demoId === account.id
              return (
                <button
                  key={account.id}
                  type="button"
                  title={account.label}
                  aria-pressed={isActive}
                  onClick={() => handleSelectDemo(account)}
                  className={`flex-1 rounded-md py-1.5 transition-colors ${
                    isActive
                      ? 'bg-white font-semibold text-teal-800 shadow-sm'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {account.short}
                </button>
              )
            })}
          </div>

          <div className="mb-6">
            <h1 className="text-base font-semibold text-slate-900">Sign in</h1>
            <p className="mt-1 text-xs text-slate-500">
              Access the AVENZA healthcare supply network.
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSignIn} className="space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    setDemoId(null)
                  }}
                  placeholder="you@hospital.health"
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1 block text-xs font-medium text-slate-700"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setDemoId(null)
                  }}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-9 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-teal-700 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-50"
            >
              {busy ? 'Signing in...' : 'Sign in'}
            </button>
          </form>
        </div>

        <p className="mt-5 text-center text-[11px] text-slate-400">
          AVENZA · Simulated Healthcare Supply Network
        </p>
      </div>
    </div>
  )
}
