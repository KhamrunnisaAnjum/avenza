import React, { Component, useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import {
  fetchCurrentUser,
  fetchSimulationStatus,
  getStoredToken,
  registerUnauthorizedHandler,
  setStoredToken,
} from './api/client'
import { Layout } from './components/Layout'
import { LoadingState } from './components/StatusBadge'
import { AdminUsersPage } from './pages/AdminUsersPage'
import { AuthPage } from './pages/AuthPage'
import { DashboardPage } from './pages/DashboardPage'
import { ExpiryPage } from './pages/ExpiryPage'
import { FacilitiesPage } from './pages/FacilitiesPage'
import { InventoryPage } from './pages/InventoryPage'
import { LandingPage } from './pages/LandingPage'
import { ProcurementPage } from './pages/ProcurementPage'
import { RedistributionPage } from './pages/RedistributionPage'
import { SimulatorPage } from './pages/SimulatorPage'
import { StockoutPage } from './pages/StockoutPage'
import { SuppliersPage } from './pages/SuppliersPage'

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

  const syncSimulationBanner = useCallback(async () => {
    if (!user) return
    try {
      const sim = await fetchSimulationStatus()
      setSimulationActive(Boolean(sim.simulation_active))
      setActiveScenario(sim.scenario || null)
    } catch {
      // Ignore transient status sync error
    }
  }, [user])

  useEffect(() => {
    syncSimulationBanner()
  }, [refreshTrigger, syncSimulationBanner])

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
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/login"
          element={<AuthPage onAuthenticated={handleAuthenticated} />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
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
          element={<InventoryPage user={user} refreshTrigger={refreshTrigger} onGlobalRefresh={handleGlobalRefresh} />}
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
            <RedistributionPage
              user={user}
              refreshTrigger={refreshTrigger}
              onGlobalRefresh={handleGlobalRefresh}
            />
          }
        />
        <Route
          path="/procurement"
          element={
            <ProcurementPage
              user={user}
              refreshTrigger={refreshTrigger}
              onGlobalRefresh={handleGlobalRefresh}
            />
          }
        />
        <Route
          path="/simulator"
          element={
            <SimulatorPage
              refreshTrigger={refreshTrigger}
              onGlobalRefresh={handleGlobalRefresh}
            />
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
    </Layout>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </ErrorBoundary>
  )
}
