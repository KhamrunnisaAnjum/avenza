import React, { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ClipboardList,
  Eye,
  EyeOff,
  ShieldCheck,
  ShoppingCart,
} from 'lucide-react'
import { loginUser, setStoredToken } from '../api/client'
import { LoginCollage } from './LoginCollage'

const DEMO_ACCOUNTS = [
  {
    id: 'coordinator',
    short: 'Coordinator',
    label: 'Hospital Inventory Coordinator',
    email: 'coordinator@avenza.health',
    password: 'AvenzaCoord2026!',
    icon: ClipboardList,
  },
  {
    id: 'admin',
    short: 'Administrator',
    label: 'Network Administrator',
    email: 'admin@avenza.health',
    password: 'AvenzaAdmin2026!',
    icon: ShieldCheck,
  },
  {
    id: 'procurement',
    short: 'Procurement',
    label: 'Procurement Officer',
    email: 'procurement@avenza.health',
    password: 'AvenzaProc2026!',
    icon: ShoppingCart,
  },
]

function BrandMark() {
  return (
    <span className="grid h-10 w-10 place-items-center rounded-2xl bg-white/85 shadow-sm">
      <svg
        viewBox="0 0 32 32"
        className="h-5 w-5 text-teal-800"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M16 6L25 16L16 26L7 16L16 6Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="16" cy="6" r="2" fill="#2DD4BF" />
        <circle cx="25" cy="16" r="2" fill="#2DD4BF" />
        <circle cx="16" cy="26" r="2" fill="#2DD4BF" />
        <circle cx="7" cy="16" r="2" fill="#2DD4BF" />
        <circle cx="16" cy="16" r="2.2" fill="#0F766E" />
      </svg>
    </span>
  )
}

export function AuthPage({ onAuthenticated }) {
  const [searchParams] = useSearchParams()
  const demoParam = searchParams.get('demo')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [demoId, setDemoId] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!demoParam) return
    const account = DEMO_ACCOUNTS.find((item) => item.id === demoParam)
    if (account) {
      setDemoId(account.id)
      setEmail(account.email)
      setPassword(account.password)
    }
  }, [demoParam])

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
    <div
      className="auth-shell flex min-h-screen flex-col items-center justify-center p-3 sm:p-5"
      style={{
        background:
          'linear-gradient(135deg, #C6E7E4 0%, #B0DAD9 45%, #9ACFD1 100%)',
      }}
    >
      <div className="my-auto grid w-full max-w-[1000px] overflow-hidden rounded-[26px] bg-white shadow-[0_40px_90px_-40px_rgba(18,70,70,0.5)] md:min-h-[610px] md:grid-cols-[0.72fr_1.28fr]">
        {/* Left showcase panel */}
        <aside className="relative hidden flex-col overflow-hidden bg-[#D9BC93] md:flex">
          <div className="relative z-10 px-8 pt-8">
            <div className="flex items-center gap-2.5">
              <BrandMark />
              <div className="leading-none">
                <p className="text-[13px] font-bold tracking-[0.22em] text-[#3B2A18]">
                  AVENZA
                </p>
                <p className="mt-1 text-[10px] font-medium text-[#6B4F2E]/80">
                  Supply Network
                </p>
              </div>
            </div>

            <div className="mt-6 max-w-[275px]">
              <h2 className="text-[22px] font-semibold leading-[1.3] tracking-tight text-[#3B2A18]">
                Smarter supply.
                <br />
                Healthier futures.
              </h2>
              <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#6B4F2E]/90">
                Predict stockouts, rescue expiring stock and coordinate orders
                across the network.
              </p>
            </div>
          </div>

          <div className="relative mt-2 flex-1">
            <LoginCollage />
            <div className="absolute bottom-5 left-8 inline-flex items-center gap-2 rounded-full bg-[#FBF6EA]/85 px-2.5 py-1 text-[9.5px] font-semibold text-[#4A3620] shadow-sm backdrop-blur">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2A9D8F]" />
              Live network · 3 connected hospitals
            </div>
          </div>
        </aside>

        {/* Sign-in panel */}
        <main className="flex flex-col px-6 py-6 sm:px-8 sm:py-8 md:px-10 md:py-9">
          <div className="flex items-center justify-between gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 transition-colors hover:text-teal-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to home</span>
              <span className="sm:hidden">Back</span>
            </Link>
            <div className="flex items-center gap-2 md:hidden">
              <BrandMark />
              <p className="text-[12px] font-bold tracking-[0.2em] text-teal-950">
                AVENZA
              </p>
            </div>
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-teal-100 bg-teal-50/70 px-2.5 py-1 text-[10px] font-medium text-teal-700">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
              Demo environment
            </span>
          </div>

          <div className="mx-auto flex w-full max-w-[372px] flex-1 flex-col justify-center py-4 sm:py-5">
            <h1 className="text-[25px] font-bold tracking-tight text-slate-900">
              Sign in
            </h1>
            <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">
              Welcome back to the AVENZA healthcare supply network.
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2">
              {DEMO_ACCOUNTS.map((account) => {
                const isActive = demoId === account.id
                const Icon = account.icon
                return (
                  <button
                    key={account.id}
                    type="button"
                    title={account.label}
                    aria-pressed={isActive}
                    onClick={() => handleSelectDemo(account)}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-1.5 py-2 text-[10px] font-semibold transition-colors ${
                      isActive
                        ? 'border-teal-500 bg-teal-50/70 text-teal-800'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-teal-300 hover:text-teal-800'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isActive ? 'text-teal-600' : 'text-slate-400'
                      }`}
                    />
                    {account.short}
                  </button>
                )
              })}
            </div>

            <div className="mt-5 flex items-center gap-3 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-400">
              <span className="h-px flex-1 bg-slate-200" />
              Or
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11px] leading-relaxed text-rose-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSignIn} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="login-email"
                  className="mb-1 block text-[11px] font-medium text-slate-500"
                >
                  Email address
                </label>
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
                  className="w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[13.5px] text-slate-900 outline-none transition-colors placeholder:text-slate-300 focus:border-teal-600 focus:ring-0"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="mb-1 block text-[11px] font-medium text-slate-500"
                >
                  Password
                </label>
                <div className="relative">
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
                    className="w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 pr-8 text-[13.5px] text-slate-900 outline-none transition-colors placeholder:text-slate-300 focus:border-teal-600 focus:ring-0"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-0 top-1/2 -translate-y-1/2 text-slate-400 transition-colors hover:text-slate-600"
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
                className="w-full rounded-md bg-[#4AA9AF] py-3 text-[13px] font-semibold text-white shadow-[0_10px_24px_-12px_rgba(20,120,125,0.9)] transition-colors hover:bg-[#3E969C] disabled:opacity-60"
              >
                {busy ? 'Signing in...' : 'Sign in'}
              </button>
            </form>

            <p className="mt-5 text-center text-[10px] leading-relaxed text-slate-400">
              AVENZA · Simulated Healthcare Supply Network
            </p>
          </div>
        </main>
      </div>
    </div>
  )
}
