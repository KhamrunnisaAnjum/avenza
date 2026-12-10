import React, { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  Building2,
  Clock,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  RotateCcw,
  ShoppingCart,
  Truck,
  Users,
  X,
} from 'lucide-react'
import { AvenzaLogo } from './AvenzaLogo'
import { ThemeControl } from './ThemeControl'
import { resetDemoDataset, resetSimulation } from '../api/client'

const ADMIN_NAV = [
  { to: '/dashboard', label: 'Network Overview', icon: LayoutDashboard },
  { to: '/facilities', label: 'Facilities Management', icon: Building2 },
  { to: '/users', label: 'Users & Access', icon: Users },
  { to: '/inventory', label: 'Network Inventory', icon: Boxes },
  { to: '/stockouts', label: 'Stockout Intelligence', icon: Activity },
  { to: '/expiry', label: 'Expiry Intelligence', icon: Clock },
  { to: '/redistribution', label: 'Redistribution Center', icon: ArrowLeftRight },
  { to: '/procurement', label: 'Procurement Overview', icon: ShoppingCart },
  { to: '/suppliers', label: 'Suppliers', icon: Truck },
  { to: '/simulator', label: 'Crisis Simulator', icon: FlaskConical },
]

const COORDINATOR_NAV = [
  { to: '/dashboard', label: 'My Hospital Overview', icon: LayoutDashboard },
  { to: '/inventory', label: 'My Inventory & Batches', icon: Boxes },
  { to: '/expiry', label: 'Batch & Expiry Risk', icon: Clock },
  { to: '/stockouts', label: 'Stockout Alerts', icon: Activity },
  { to: '/redistribution', label: 'Transfer Requests', icon: ArrowLeftRight },
  { to: '/facilities', label: 'My Hospital Profile', icon: Building2 },
]

const PROCUREMENT_NAV = [
  { to: '/dashboard', label: 'Procurement Overview', icon: LayoutDashboard },
  { to: '/procurement', label: 'Orders & Recommendations', icon: ShoppingCart },
  { to: '/suppliers', label: 'Suppliers & Lead Times', icon: Truck },
  { to: '/stockouts', label: 'Medicine Requirements', icon: Activity },
]

const ANALYST_NAV = [
  { to: '/dashboard', label: 'Network Overview', icon: LayoutDashboard },
  { to: '/facilities', label: 'Facilities', icon: Building2 },
  { to: '/inventory', label: 'Inventory', icon: Boxes },
  { to: '/stockouts', label: 'Stockout Intelligence', icon: Activity },
  { to: '/expiry', label: 'Expiry Intelligence', icon: Clock },
]

export function Layout({
  children,
  user,
  onLogout,
  simulationActive,
  activeScenario,
  onGlobalRefresh,
}) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [busyReset, setBusyReset] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const location = useLocation()

  const isAdmin = user?.role === 'Network Administrator'
  const isCoordinator = user?.role === 'Hospital Inventory Coordinator'
  const isProcurement = user?.role === 'Procurement Officer'

  const navItems = isAdmin
    ? ADMIN_NAV
    : isCoordinator
    ? COORDINATOR_NAV
    : isProcurement
    ? PROCUREMENT_NAV
    : ANALYST_NAV

  const currentNav = navItems.find((item) => item.to === location.pathname)
  const pageTitle = currentNav?.label || navItems[0].label

  const handleResetSimulation = async () => {
    setBusyReset(true)
    try {
      await resetSimulation()
      setFeedback('Simulation reset — baseline calculations restored.')
      onGlobalRefresh?.()
    } catch (err) {
      setFeedback(err?.response?.data?.detail || 'Failed to reset simulation.')
    } finally {
      setBusyReset(false)
      setTimeout(() => setFeedback(null), 3500)
    }
  }

  const handleResetDemo = async () => {
    setBusyReset(true)
    try {
      await resetDemoDataset()
      setFeedback('Simulated dataset restored to initial baseline.')
      onGlobalRefresh?.()
    } catch (err) {
      setFeedback(err?.response?.data?.detail || 'Failed to restore dataset.')
    } finally {
      setBusyReset(false)
      setTimeout(() => setFeedback(null), 3500)
    }
  }

  const SidebarContent = () => (
    <div className="flex h-full flex-col border-r border-slate-200/80 bg-white">
      <div className="px-5 py-5">
        <AvenzaLogo />
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/dashboard'}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                isActive
                  ? 'bg-teal-50/90 text-teal-800 font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-slate-200/80 p-3 space-y-2">
        {user && (
          <div className="rounded-lg bg-slate-50 px-3 py-2">
            <p className="truncate text-xs font-semibold text-slate-900">
              {user.full_name}
            </p>
            <p className="truncate text-[11px] text-slate-500">{user.role}</p>
            {isCoordinator && (
              <p className="truncate text-[10px] font-medium text-teal-700 mt-0.5">
                {user.facility_name}
              </p>
            )}
          </div>
        )}
        <div className="flex items-center gap-1.5">
          {isAdmin && (
            <button
              onClick={handleResetDemo}
              disabled={busyReset}
              title="Restore initial simulated dataset"
              className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Data
            </button>
          )}
          <button
            onClick={onLogout}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-600 hover:bg-slate-50 hover:text-rose-700"
            title="Sign out"
          >
            <LogOut className="h-3 w-3" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[#F8FAFC]">
      <aside className="hidden w-60 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative z-10 w-60">
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded-md p-1 text-slate-400 hover:text-slate-700"
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarContent />
          </div>
        </div>
      )}

      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileOpen(true)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-4 w-4" />
              </button>
              <h1 className="truncate text-base font-semibold text-slate-900">
                {pageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <span className="hidden sm:inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                {user?.role}
              </span>
              <span className="hidden md:inline-block text-[11px] text-slate-400">
                Simulated Data
              </span>
              <ThemeControl />
              {isAdmin && simulationActive && (
                <button
                  onClick={handleResetSimulation}
                  disabled={busyReset}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-700"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset Simulation
                </button>
              )}
            </div>
          </div>

          {simulationActive && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200 bg-amber-50/70 px-4 py-2 text-xs text-amber-900 sm:px-6 lg:px-8">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                <span>
                  Simulated scenario active (
                  {activeScenario?.scenario_type?.replace('_', ' ')}) — baseline
                  inventory unchanged.
                </span>
              </div>
              {isAdmin && (
                <button
                  onClick={handleResetSimulation}
                  disabled={busyReset}
                  className="font-medium underline"
                >
                  Restore Baseline
                </button>
              )}
            </div>
          )}

          {feedback && (
            <div role="status" className="border-t border-slate-200 bg-slate-50 px-4 py-1.5 text-xs text-slate-700 sm:px-6 lg:px-8">
              {feedback}
            </div>
          )}
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1320px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  )
}
