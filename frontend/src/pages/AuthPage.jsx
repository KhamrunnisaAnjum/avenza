import React, { useEffect, useState } from 'react'
import { CheckCircle2, Eye, EyeOff, Lock, Mail, User as UserIcon } from 'lucide-react'
import {
  fetchRegistrationFacilities,
  loginUser,
  registerUser,
  setStoredToken,
} from '../api/client'
import { AvenzaLogo } from '../components/AvenzaLogo'

const DEMO_ACCOUNTS = [
  {
    id: 'admin',
    role: 'Network Administrator',
    email: 'admin@avenza.health',
    description: 'Full network, transfers and user control.',
    demoPass: 'AvenzaAdmin2026!',
  },
  {
    id: 'coordinator',
    role: 'Hospital Inventory Coordinator',
    email: 'coordinator@avenza.health',
    description: 'Hospital inventory and transfer management.',
    demoPass: 'AvenzaCoord2026!',
  },
  {
    id: 'procurement',
    role: 'Procurement Officer',
    email: 'procurement@avenza.health',
    description: 'Supplier management and purchase orders.',
    demoPass: 'AvenzaProc2026!',
  },
]

export function AuthPage({ onAuthenticated }) {
  const [mode, setMode] = useState('login')
  const [selectedDemoId, setSelectedDemoId] = useState(null)

  // Sign In fields (empty by default)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)

  // Create Account fields
  const [fullName, setFullName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPassword, setRegPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showRegPassword, setShowRegPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [regRole, setRegRole] = useState('Hospital Inventory Coordinator')
  const [facilities, setFacilities] = useState([])
  const [regFacilityId, setRegFacilityId] = useState('')
  const [regOrgName, setRegOrgName] = useState('')

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    fetchRegistrationFacilities()
      .then((res) => {
        const list = res.facilities || []
        setFacilities(list)
        if (list.length > 0) {
          setRegFacilityId(String(list[0].id))
        }
      })
      .catch(() => {
        setFacilities([])
      })
  }, [])

  const handleSelectDemoCard = (acc) => {
    setMode('login')
    setSelectedDemoId(acc.id)
    setEmail(acc.email)
    setPassword(acc.demoPass)
    setError(null)
    setNotice(null)
  }

  const validateRegistration = () => {
    if (fullName.trim().length < 2) {
      return 'Full name must be at least 2 characters.'
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(regEmail.trim())) {
      return 'Please enter a valid email address.'
    }
    if (regPassword.length < 8 || !/[A-Za-z]/.test(regPassword) || !/\d/.test(regPassword)) {
      return 'Password must be at least 8 characters and include a letter and a number.'
    }
    if (regPassword !== confirmPassword) {
      return 'Password and confirm password do not match.'
    }
    if (regRole === 'Hospital Inventory Coordinator' && !regFacilityId) {
      return 'Please select a hospital for Hospital Inventory Coordinator registration.'
    }
    if (regRole === 'Procurement Officer' && !regOrgName.trim()) {
      return 'Please enter an organization or network assignment.'
    }
    return null
  }

  const handleSignIn = async (e) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Please enter both email address and password.')
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await loginUser({ email, password })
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

  const handleRegister = async (e) => {
    e.preventDefault()
    const validationErr = validateRegistration()
    if (validationErr) {
      setError(validationErr)
      return
    }
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const res = await registerUser({
        full_name: fullName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        confirm_password: confirmPassword,
        role: regRole,
        facility_id:
          regRole === 'Hospital Inventory Coordinator' ? Number(regFacilityId) : null,
        facility_name:
          regRole === 'Procurement Officer' ? regOrgName.trim() : '',
      })
      setNotice(
        res.message ||
          'Registration submitted. Your account is awaiting Network Administrator approval.'
      )
      setFullName('')
      setRegEmail('')
      setRegPassword('')
      setConfirmPassword('')
      setRegOrgName('')
      setMode('login')
      setSelectedDemoId(null)
    } catch (err) {
      setError(
        err?.response?.data?.detail ||
          err.message ||
          'Registration failed. Please review your details.'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F8FAFC] px-4 py-10">
      <div className="mx-auto w-full max-w-[460px]">
        <div className="mb-7 flex justify-center">
          <AvenzaLogo />
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-7">
          {/* Tabs */}
          <div className="mb-6 flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError(null)
              }}
              className={`flex-1 rounded-md py-1.5 transition-colors ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError(null)
                setNotice(null)
              }}
              className={`flex-1 rounded-md py-1.5 transition-colors ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Create Account
            </button>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          {notice && (
            <div className="mb-4 flex items-start gap-2 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2.5 text-xs text-teal-900">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
              <span>{notice}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      setSelectedDemoId(null)
                    }}
                    placeholder="Enter your email address"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type={showLoginPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      setSelectedDemoId(null)
                    }}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-9 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPassword(!showLoginPassword)}
                    className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                    aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                  >
                    {showLoginPassword ? (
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
                className="w-full rounded-lg bg-teal-700 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 transition-colors"
              >
                {busy ? 'Signing In...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. Elena Rostova"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="name@hospital.health"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showRegPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="8+ chars, letter & number"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 pr-8 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPassword(!showRegPassword)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                      aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                    >
                      {showRegPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 pr-8 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                      aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="h-3.5 w-3.5" />
                      ) : (
                        <Eye className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Account Role
                </label>
                <select
                  value={regRole}
                  onChange={(e) => setRegRole(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                >
                  <option value="Hospital Inventory Coordinator">
                    Hospital Inventory Coordinator
                  </option>
                  <option value="Procurement Officer">Procurement Officer</option>
                </select>
              </div>

              {regRole === 'Hospital Inventory Coordinator' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Assigned Hospital
                  </label>
                  <select
                    required
                    value={regFacilityId}
                    onChange={(e) => setRegFacilityId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  >
                    <option value="">Select a hospital...</option>
                    {facilities.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.location})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Organization / Network Assignment
                  </label>
                  <input
                    type="text"
                    required
                    value={regOrgName}
                    onChange={(e) => setRegOrgName(e.target.value)}
                    placeholder="e.g. Regional Procurement Office"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-teal-600 focus:outline-none"
                  />
                </div>
              )}

              <p className="rounded-lg border border-slate-200/80 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                New registrations are created in <strong>Pending Approval</strong> status and
                require Network Administrator approval before sign-in.
              </p>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-lg bg-teal-700 py-2.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 transition-colors"
              >
                {busy ? 'Submitting Request...' : 'Submit Registration'}
              </button>
            </form>
          )}

          {/* Clickable Demo Account Cards */}
          <div className="mt-6 border-t border-slate-100 pt-4">
            <p className="text-[11px] font-medium text-slate-500 mb-2.5">
              Demonstration Accounts (select a card to populate Sign In)
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => {
                const isSelected = selectedDemoId === acc.id && mode === 'login'
                return (
                  <button
                    key={acc.id}
                    type="button"
                    onClick={() => handleSelectDemoCard(acc)}
                    className={`w-full rounded-lg border px-3.5 py-2.5 text-left transition-all ${
                      isSelected
                        ? 'border-teal-600 bg-teal-50/60 ring-1 ring-teal-600'
                        : 'border-slate-200/90 bg-slate-50/50 hover:border-teal-300 hover:bg-teal-50/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">
                        {acc.role}
                      </span>
                      <span className="text-[11px] font-medium text-teal-700">
                        {acc.email}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      {acc.description}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <p className="mt-5 text-center text-[11px] text-slate-400">
          AVENZA · Simulated Healthcare Supply Network
        </p>
      </div>
    </div>
  )
}
