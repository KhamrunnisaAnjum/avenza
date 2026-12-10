import React, { Component, lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Moon, Sun } from 'lucide-react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  fetchCurrentUser,
  fetchSimulationState,
  getStoredToken,
  registerUnauthorizedHandler,
  setStoredToken,
} from './api/client'
import { Layout } from './components/Layout'
import { LoadingState } from './components/StatusBadge'
import { LandingPage } from './pages/LandingPage'

const AdminUsersPage = lazy(() => import('./pages/AdminUsersPage').then((module) => ({ default: module.AdminUsersPage })))
const AuthPage = lazy(() => import('./pages/AuthPage').then((module) => ({ default: module.AuthPage })))
const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
const ExpiryPage = lazy(() => import('./pages/ExpiryPage').then((module) => ({ default: module.ExpiryPage })))
const FacilitiesPage = lazy(() => import('./pages/FacilitiesPage').then((module) => ({ default: module.FacilitiesPage })))
const InventoryPage = lazy(() => import('./pages/InventoryPage').then((module) => ({ default: module.InventoryPage })))
const ProcurementPage = lazy(() => import('./pages/ProcurementPage').then((module) => ({ default: module.ProcurementPage })))
const RedistributionPage = lazy(() => import('./pages/RedistributionPage').then((module) => ({ default: module.RedistributionPage })))
const SimulatorPage = lazy(() => import('./pages/SimulatorPage').then((module) => ({ default: module.SimulatorPage })))
const StockoutPage = lazy(() => import('./pages/StockoutPage').then((module) => ({ default: module.StockoutPage })))
const SuppliersPage = lazy(() => import('./pages/SuppliersPage').then((module) => ({ default: module.SuppliersPage })))

class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, message: '' }
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected render error' }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
          <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center">
            <h2 className="text-sm font-semibold text-slate-900">
              Something went wrong rendering this view
            </h2>
            <p className="mt-1 text-xs text-slate-500">{this.state.message}</p>
            <button
              onClick={() => {
                this.setState({ hasError: false, message: '' })
                window.location.href = '/'
              }}
              className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              Return to home
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

function AppShell() {
  const navigate = useNavigate()
  const location = useLocation()
  const [user, setUser] = useState(null)
  const [authChecking, setAuthChecking] = useState(true)
  const [refreshTrigger, setRefreshTrigger] = useState(0)
  const [simulationActive, setSimulationActive] = useState(false)
  const [activeScenario, setActiveScenario] = useState(null)

  const handleLogout = useCallback(() => {
    setStoredToken(null)
    setUser(null)
    setSimulationActive(false)
    setActiveScenario(null)
    navigate('/', { replace: true })
  }, [navigate])

  useEffect(() => {
    registerUnauthorizedHandler(handleLogout)
  }, [handleLogout])

  useEffect(() => {
    const token = getStoredToken()
    if (!token) {
      setAuthChecking(false)
      return
    }
    fetchCurrentUser()
      .then((u) => setUser(u))
      .catch(() => setStoredToken(null))
      .finally(() => setAuthChecking(false))
  }, [])

  const updateSimulationBanner = useCallback((sim) => {
    setSimulationActive(Boolean(sim.simulation_active))
    setActiveScenario(sim.scenario || null)
  }, [])

  useEffect(() => {
    if (!user) return
    let current = true
    fetchSimulationState()
      .then((sim) => {
        if (current) updateSimulationBanner(sim)
      })
      .catch(() => { /* Keep the last known state during transient errors. */ })
    return () => { current = false }
  }, [user, refreshTrigger, updateSimulationBanner])

  const handleGlobalRefresh = useCallback(() => {
    setRefreshTrigger((prev) => prev + 1)
  }, [])

  const handleAuthenticated = useCallback(
    (authenticatedUser) => {
      setUser(authenticatedUser)
      navigate('/dashboard', { replace: true })
    },
    [navigate]
  )

  if (authChecking) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6">
        <div className="w-64">
          <LoadingState message="Verifying AVENZA session..." />
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <Suspense fallback={<LoadingState message="Loading sign in..." />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route
            path="/login"
            element={<AuthPage onAuthenticated={handleAuthenticated} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    )
  }

  // The landing page stays at "/" even for signed-in users; the app lives under /dashboard.
  if (location.pathname === '/') {
    return <LandingPage user={user} />
  }

  if (location.pathname === '/login') {
    return <Navigate to="/dashboard" replace />
  }

  return (
    <Layout
      user={user}
      onLogout={handleLogout}
      simulationActive={simulationActive}
      activeScenario={activeScenario}
      onGlobalRefresh={handleGlobalRefresh}
    >
      <Suspense fallback={<LoadingState message="Loading workspace..." />}>
        <Routes>
          <Route
            path="/dashboard"
            element={<DashboardPage user={user} refreshTrigger={refreshTrigger} />}
          />
          <Route
            path="/facilities"
            element={
              <FacilitiesPage
                user={user}
                refreshTrigger={refreshTrigger}
                onGlobalRefresh={handleGlobalRefresh}
              />
            }
          />
          <Route
            path="/inventory"
            element={<InventoryPage user={user} refreshTrigger={refreshTrigger} />}
          />
          <Route
            path="/stockouts"
            element={<StockoutPage refreshTrigger={refreshTrigger} />}
          />
          <Route
            path="/expiry"
            element={<ExpiryPage refreshTrigger={refreshTrigger} />}
          />
          <Route
            path="/redistribution"
            element={
              <RedistributionPage user={user} refreshTrigger={refreshTrigger} />
            }
          />
          <Route
            path="/procurement"
            element={
              <ProcurementPage user={user} refreshTrigger={refreshTrigger} />
            }
          />
          <Route
            path="/simulator"
            element={
              user.role === 'Network Administrator' ? (
                <SimulatorPage refreshTrigger={refreshTrigger} onSimulationChange={updateSimulationBanner} />
              ) : <Navigate to="/dashboard" replace />
            }
          />
          {(user.role === 'Network Administrator' ||
            user.role === 'Procurement Officer') && (
            <Route
              path="/suppliers"
              element={
                <SuppliersPage
                  refreshTrigger={refreshTrigger}
                  onGlobalRefresh={handleGlobalRefresh}
                />
              }
            />
          )}
          {user.role === 'Network Administrator' && (
            <Route path="/users" element={<AdminUsersPage />} />
          )}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  )
}

export default function App() {
  const [theme, setTheme] = useState(() => {
    const savedTheme = window.localStorage.getItem('avenza-theme')
    if (savedTheme === 'light' || savedTheme === 'dark') return savedTheme
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  })
  const isDark = theme === 'dark'

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  function toggleTheme() {
    const nextTheme = isDark ? 'light' : 'dark'
    window.localStorage.setItem('avenza-theme', nextTheme)
    setTheme(nextTheme)
  }

  return (
    <ErrorBoundary>
      <button type="button" className="theme-toggle" onClick={toggleTheme}>
        {isDark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
        {isDark ? 'Light mode' : 'Dark mode'}
      </button>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ErrorBoundary>
  )
}
