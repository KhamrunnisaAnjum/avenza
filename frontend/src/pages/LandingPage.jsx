import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock,
  FlaskConical,
  Menu,
  PackageSearch,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  X,
} from 'lucide-react'
import { LoginCollage } from './LoginCollage'
import { ThemeControl } from '../components/ThemeControl'

const NAV_LINKS = [
  { href: '#about', label: 'About' },
  { href: '#platform', label: 'Platform' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#roles', label: 'Demo roles' },
]

const STATS = [
  { value: '3', label: 'connected facilities' },
  { value: '3', label: 'suppliers' },
  { value: '7', label: 'medicines tracked' },
  { value: '30', label: 'days of consumption history' },
]

const CAPABILITIES = [
  {
    icon: Activity,
    title: 'Stockout intelligence',
    body: 'Weighted demand forecasting and day-by-day depletion show exactly when a shelf runs dry — days before it happens.',
    tags: ['WMA demand', 'Holdout MAE'],
  },
  {
    icon: Clock,
    title: 'Expiry intelligence',
    body: 'First-expired-first-out allocation separates confirmed wastage from recoverable units nearing expiry.',
    tags: ['FEFO', 'Batch level'],
  },
  {
    icon: ArrowLeftRight,
    title: 'Redistribution engine',
    body: 'Ranks feasible donor-to-receiver transfers and blocks any move that breaks safety stock, shelf life or arrival timing.',
    tags: ['7 constraints', '1-click approve'],
  },
  {
    icon: ShoppingCart,
    title: 'Procurement planning',
    body: 'Reorder points subtract incoming purchase orders, approved transfers and feasible peer stock before you buy.',
    tags: ['Net requirements'],
  },
  {
    icon: FlaskConical,
    title: 'Crisis simulator',
    body: 'Stress-test demand surges, supplier delays and facility disruptions in an isolated state — then reset cleanly.',
    tags: ['What-if', 'Reset'],
  },
  {
    icon: ShieldCheck,
    title: 'Role-based workspaces',
    body: 'Coordinators, administrators and procurement officers each get a scoped view of the same live network.',
    tags: ['Scoped access'],
  },
]

const STEPS = [
  {
    title: 'Detect',
    body: 'Score every facility–medicine pair for stockout and expiry risk on a rolling forecast.',
  },
  {
    title: 'Explain',
    body: 'Open any alert to see the demand forecast, backtest error and exact calculation basis.',
  },
  {
    title: 'Recommend',
    body: 'Constraint-verified transfers and net procurement appear as ranked, approvable actions.',
  },
  {
    title: 'Verify',
    body: 'Simulate a crisis before acting, then watch impact recalculate after each decision.',
  },
]

const ABOUT_POINTS = [
  'Demand forecasts with an honest 7-day holdout backtest',
  'FEFO allocation that separates confirmed from potential waste',
  'Seven safety constraints enforced before any stock moves',
  'Procurement net of incoming orders and approved peer transfers',
]

const ROLES = [
  {
    id: 'coordinator',
    name: 'Hospital Inventory Coordinator',
    short: 'Coordinator',
    icon: ClipboardList,
    blurb:
      'Protect your shelves with batch-level inventory, expiry risk, stockout alerts and transfer requests scoped to your hospital.',
    tags: ['My inventory', 'Expiry risk', 'Transfer requests'],
  },
  {
    id: 'admin',
    name: 'Network Administrator',
    short: 'Administrator',
    icon: ShieldCheck,
    blurb:
      'Run the whole network: facilities, users, inventory, redistribution approvals and crisis simulation across every site.',
    tags: ['Network overview', 'Facilities & users', 'Simulator'],
  },
  {
    id: 'procurement',
    name: 'Procurement Officer',
    short: 'Procurement',
    icon: ShoppingCart,
    blurb:
      'Order with confidence using net reorder recommendations, supplier lead times, reliability scores and purchase orders.',
    tags: ['Net reorder points', 'Suppliers', 'Purchase orders'],
  },
]

const SNAPSHOT_ROWS = [
  {
    name: 'St. Jude Metro General',
    detail: 'Critical · Epinephrine',
    chip: '2 days',
    dot: 'bg-rose-500',
    chipClass: 'bg-rose-50 text-rose-600 ring-rose-100',
  },
  {
    name: 'Mercy Regional Medical',
    detail: 'Near-expiry batch · Epinephrine',
    chip: '190 ampoules',
    dot: 'bg-amber-500',
    chipClass: 'bg-amber-50 text-amber-700 ring-amber-100',
  },
  {
    name: 'Valley Community Clinic',
    detail: 'Critical · Insulin Glargine',
    chip: '44 pens',
    dot: 'bg-teal-500',
    chipClass: 'bg-teal-50 text-teal-700 ring-teal-100',
  },
]

function BrandIcon({ className = 'h-4.5 w-4.5 text-[#7FD8CB]' }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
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
      <circle cx="16" cy="6" r="2" fill="currentColor" />
      <circle cx="25" cy="16" r="2" fill="currentColor" />
      <circle cx="16" cy="26" r="2" fill="currentColor" />
      <circle cx="7" cy="16" r="2" fill="currentColor" />
      <circle cx="16" cy="16" r="2.2" fill="#FFFFFF" />
    </svg>
  )
}

function Kicker({ children, dark = false }) {
  return (
    <p
      className={`text-[11px] font-semibold uppercase tracking-[0.22em] ${
        dark ? 'text-[#7FD8CB]' : 'text-[#2A9D8F]'
      }`}
    >
      {children}
    </p>
  )
}

function NetworkSnapshot() {
  return (
    <div className="relative rounded-3xl border border-[#E7DDCB] bg-white p-5 shadow-[0_30px_60px_-35px_rgba(30,80,75,0.45)] sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[13px] font-semibold text-[#0B2B2B]">Network snapshot</p>
          <p className="mt-0.5 text-[10.5px] text-[#78908C]">Seeded scenarios across three facilities</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EAF7F4] px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-wider text-[#16786F]">
          Demo
        </span>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl bg-[#F3FAF8]">
        <svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice" className="h-[150px] w-full" aria-hidden="true">
          <defs>
            <pattern id="snapshot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M20 0H0V20" fill="none" stroke="#DCEFEA" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="320" height="150" fill="url(#snapshot-grid)" />

          <path d="M160 75L62 38" stroke="#F2B7AE" strokeWidth="1.6" strokeDasharray="4 5" />
          <path d="M160 75L262 42" stroke="#EBC98C" strokeWidth="1.6" strokeDasharray="4 5" />
          <path d="M160 75L246 120" stroke="#9FD4CC" strokeWidth="1.6" strokeDasharray="4 5" />

          <circle cx="160" cy="75" r="18" fill="#2A9D8F" opacity="0.12" />
          <circle cx="160" cy="75" r="11" fill="#2A9D8F" />
          <circle cx="160" cy="75" r="4" fill="#FFFFFF" />

          <circle cx="62" cy="38" r="9" fill="#FDEBE8" />
          <circle cx="62" cy="38" r="5" fill="#E76F51" />
          <circle cx="262" cy="42" r="9" fill="#FCF2DF" />
          <circle cx="262" cy="42" r="5" fill="#D9A441" />
          <circle cx="246" cy="120" r="9" fill="#E4F5F1" />
          <circle cx="246" cy="120" r="5" fill="#2A9D8F" />
        </svg>
      </div>

      <ul className="mt-3 space-y-1.5">
        {SNAPSHOT_ROWS.map((row) => (
          <li
            key={row.name}
            className="flex items-center gap-2.5 rounded-xl px-1.5 py-2 transition-colors hover:bg-[#F7FBFA]"
          >
            <span className={`h-2 w-2 shrink-0 rounded-full ${row.dot}`} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[11.5px] font-semibold text-[#173B38]">
                {row.name}
              </span>
              <span className="block text-[10px] text-[#829A96]">{row.detail}</span>
            </span>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-semibold ring-1 ${row.chipClass}`}
            >
              {row.chip}
            </span>
          </li>
        ))}
      </ul>

      <p className="mt-3 border-t border-[#EDE5D6] pt-3 text-[10px] text-[#829A96]">
        Risk recalculates on every transfer approval and simulation reset.
      </p>
    </div>
  )
}

export function LandingPage({ user }) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="public-landing min-h-screen bg-[#FBF8F2] text-[#0B2B2B]">
      {/* Navigation */}
      <header className="sticky top-0 z-50 border-b border-[#E9DFCD]/80 bg-[#FBF8F2]/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5" aria-label="AVENZA home">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#0B2B2B]">
              <BrandIcon className="h-4.5 w-4.5 text-[#7FD8CB]" />
            </span>
            <span className="leading-none">
              <span className="block text-[13px] font-bold tracking-[0.22em] text-[#0B2B2B]">
                AVENZA
              </span>
              <span className="mt-1 hidden text-[9.5px] font-medium tracking-wide text-[#829A96] sm:block">
                Smarter supply. Healthier futures.
              </span>
            </span>
          </a>

          <nav className="ml-6 hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className="rounded-full px-3.5 py-2 text-[12px] font-medium text-[#4B6663] transition-colors hover:bg-[#EFEADF] hover:text-[#0B2B2B]"
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeControl />
            <Link
              to={user ? '/dashboard' : '/login'}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-[#2A9D8F] px-2.5 py-2 text-[12px] font-semibold text-white shadow-[0_10px_24px_-14px_rgba(20,120,115,0.9)] transition-colors hover:bg-[#228A7E] sm:px-4"
            >
              {user ? 'Dashboard' : 'Sign in'}
              <ArrowRight className="hidden h-3.5 w-3.5 sm:block" />
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="grid h-9 w-9 place-items-center rounded-xl border border-[#E4D9C6] text-[#4B6663] transition-colors hover:bg-[#F2ECDF] md:hidden"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="border-t border-[#E9DFCD] bg-[#FBF8F2] px-5 py-3 md:hidden">
            <nav className="flex flex-col" aria-label="Mobile">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg px-3 py-2.5 text-[13px] font-medium text-[#4B6663] transition-colors hover:bg-[#F0EADD] hover:text-[#0B2B2B]"
                >
                  {link.label}
                </a>
              ))}
            </nav>
          </div>
        )}
      </header>

      {/* Hero */}
      <section
        id="top"
        className="relative overflow-hidden"
        style={{
          background:
            'radial-gradient(900px 480px at 12% 8%, rgba(255,255,255,0.75) 0%, rgba(255,255,255,0) 60%), linear-gradient(155deg, #EDF9F6 0%, #CDEAE7 46%, #A9D7D3 100%)',
        }}
      >
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/40 blur-3xl" />
        <div className="pointer-events-none absolute -left-28 bottom-0 h-72 w-72 rounded-full bg-[#8CC9C3]/35 blur-3xl" />

        <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-5 pb-14 pt-12 sm:px-6 md:grid-cols-[1.04fr_0.96fr] md:gap-10 lg:gap-14 lg:pb-20 lg:pt-20">
          <div>
            <span className="landing-eyebrow inline-flex items-center gap-2 rounded-full border border-white/70 bg-white/60 px-3 py-1.5 text-[10.5px] font-semibold text-[#16786F] shadow-sm backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" />
              Explainable healthcare supply-chain intelligence
            </span>

            <h1 className="mt-6 text-[40px] font-bold leading-[1.04] tracking-[-0.03em] text-[#0B2B2B] sm:text-[44px] lg:text-[58px]">
              Smarter supply.
              <br />
              <span className="text-[#16786F]">Healthier futures.</span>
            </h1>

            <p className="mt-5 max-w-xl text-[14.5px] leading-relaxed text-[#40605D] sm:text-[15.5px]">
              AVENZA predicts medicine stockouts, rescues expiring batches and coordinates
              inter-facility transfers — so the right medicine reaches the right patient, on time.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to={user ? '/dashboard' : '/login'}
                className="inline-flex items-center gap-2 rounded-full bg-[#2A9D8F] px-5 py-3 text-[13px] font-semibold text-white shadow-[0_18px_36px_-18px_rgba(20,120,115,0.95)] transition-colors hover:bg-[#228A7E]"
              >
                {user ? 'Open your dashboard' : 'Explore the live demo'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#platform"
                className="inline-flex items-center gap-2 rounded-full border border-[#0B2B2B]/15 bg-white/70 px-5 py-3 text-[13px] font-semibold text-[#173B38] backdrop-blur transition-colors hover:bg-white"
              >
                See the platform
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>

            <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10.5px] font-medium text-[#4E6B68]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#2A9D8F]" /> Simulated dataset
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#2A9D8F]" /> Three demo roles
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#2A9D8F]" /> No setup required
              </span>
            </p>
          </div>

          {/* Hero visual */}
          <div className="landing-illustration relative mx-auto w-full max-w-[460px]">
            <div className="relative rounded-[30px] border border-white/60 bg-[#D9BC93] p-2 shadow-[0_40px_80px_-38px_rgba(20,70,65,0.65)]">
              <div className="h-[420px] overflow-hidden rounded-[24px] sm:h-[480px]">
                <LoginCollage />
              </div>
            </div>

            <div className="absolute -left-3 top-8 hidden w-[170px] rounded-2xl border border-white/80 bg-white/95 p-3 shadow-[0_18px_40px_-20px_rgba(20,70,65,0.5)] backdrop-blur sm:block">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-rose-50 text-rose-500">
                  <Activity className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-[#829A96]">
                    Stockout risk
                  </p>
                  <p className="text-[11px] font-semibold text-[#173B38]">Epinephrine · 2 days</p>
                </div>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#F3E7E4]">
                <div className="h-full w-[22%] rounded-full bg-[#E76F51]" />
              </div>
            </div>

            <div className="absolute -right-2 bottom-6 w-[182px] rounded-2xl border border-white/80 bg-white/95 p-3 shadow-[0_18px_40px_-20px_rgba(20,70,65,0.5)] backdrop-blur sm:-right-4">
              <div className="flex items-center gap-2">
                <span className="grid h-7 w-7 place-items-center rounded-lg bg-[#E7F4F1] text-[#16786F]">
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                </span>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wider text-[#829A96]">
                    Example transfer
                  </p>
                  <p className="text-[11px] font-semibold text-[#173B38]">Epinephrine</p>
                </div>
              </div>
              <p className="mt-2 text-[9.5px] leading-relaxed text-[#829A96]">
                Mercy Regional → St. Jude Metro
              </p>
            </div>
          </div>
          <aside className="landing-example" aria-label="Epinephrine demo scenario">
            <p className="landing-example-label">Demo scenario</p>
            <h2>Epinephrine shortage</h2>
            <dl>
              <div>
                <dt>St. Jude Metro General</dt>
                <dd>2 days to stockout</dd>
              </div>
              <div>
                <dt>Mercy Regional Medical</dt>
                <dd>190 ampoules in a near-expiry batch</dd>
              </div>
            </dl>
            <p className="landing-example-route">
              <ArrowLeftRight aria-hidden="true" />
              Example transfer from Mercy to St. Jude
            </p>
          </aside>
        </div>

        {/* Stats strip */}
        <div className="relative mx-auto w-full max-w-6xl px-5 pb-12 sm:px-6">
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-white/70 bg-white/45 backdrop-blur md:grid-cols-4">
            {STATS.map((stat) => (
              <div key={stat.label} className="bg-white/65 px-5 py-4">
                <dt className="order-2 mt-1 text-[10.5px] font-medium uppercase tracking-[0.12em] text-[#5D7B77]">
                  {stat.label}
                </dt>
                <dd className="text-[22px] font-bold tracking-tight text-[#0B2B2B]">
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* About */}
      <section id="about" className="scroll-mt-24 bg-[#FBF8F2] py-20 sm:py-24">
        <div className="mx-auto grid w-full max-w-6xl gap-12 px-5 sm:px-6 lg:grid-cols-[1.02fr_0.98fr] lg:items-center lg:gap-16">
          <div>
            <Kicker>About AVENZA</Kicker>
            <h2 className="mt-3 max-w-xl text-[30px] font-bold leading-[1.12] tracking-[-0.02em] text-[#0B2B2B] sm:text-[38px]">
              Too much stock on one shelf. Too little on the next.
            </h2>
            <div className="mt-5 space-y-4 text-[13.5px] leading-relaxed text-[#4E6B68] sm:text-[14px]">
              <p>
                Hospitals routinely run out of critical medicines while neighbouring facilities
                hold excess batches that expire unused. Transfers happen over phone calls,
                procurement is planned in spreadsheets, and nobody can see the whole network.
              </p>
              <p>
                AVENZA is an explainable supply-chain intelligence layer that connects facilities,
                inventory, expiry, redistribution and procurement into one decision loop — with
                every recommendation traceable back to its inputs.
              </p>
            </div>

            <ul className="mt-7 grid gap-2.5 sm:grid-cols-2">
              {ABOUT_POINTS.map((point) => (
                <li key={point} className="flex items-start gap-2.5">
                  <span className="mt-0.5 grid h-4.5 w-4.5 shrink-0 place-items-center rounded-full bg-[#E4F5F1]">
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#2A9D8F]" />
                  </span>
                  <span className="text-[12.5px] leading-snug text-[#40605D]">{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="relative mx-auto w-full max-w-[540px] lg:max-w-none">
            <div className="pointer-events-none absolute -left-4 -top-4 h-24 w-24 rounded-full bg-[#C6E7E4]/70 blur-2xl" />
            <NetworkSnapshot />
          </div>
        </div>
      </section>

      {/* Platform */}
      <section
        id="platform"
        className="scroll-mt-24 border-y border-[#DCEFEA] py-20 sm:py-24"
        style={{
          background:
            'linear-gradient(180deg, #F1FAF8 0%, #E8F6F3 55%, #F5FBF9 100%)',
        }}
      >
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-6">
          <div className="max-w-2xl">
            <Kicker>The platform</Kicker>
            <h2 className="mt-3 text-[30px] font-bold leading-[1.12] tracking-[-0.02em] text-[#0B2B2B] sm:text-[38px]">
              Five decisions, one intelligence layer.
            </h2>
            <p className="mt-4 text-[13.5px] leading-relaxed text-[#4E6B68] sm:text-[14px]">
              Every module reads and writes the same live state, so an approved transfer instantly
              changes stockout risk, expiry exposure and the next procurement plan.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CAPABILITIES.map((capability) => {
              const Icon = capability.icon
              return (
                <article
                  key={capability.title}
                  className="group rounded-2xl border border-[#DCEFEA] bg-white p-5 shadow-[0_20px_45px_-35px_rgba(20,80,75,0.5)] transition-all hover:-translate-y-0.5 hover:border-[#BCE0DA] hover:shadow-[0_26px_50px_-30px_rgba(20,80,75,0.45)]"
                >
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#E7F4F1] text-[#16786F] transition-colors group-hover:bg-[#D8EEE9]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-[14.5px] font-semibold text-[#0B2B2B]">
                    {capability.title}
                  </h3>
                  <p className="mt-1.5 text-[12px] leading-relaxed text-[#5A7774]">
                    {capability.body}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {capability.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[#F2FAF8] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#5D8A84]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="scroll-mt-24 bg-white py-20 sm:py-24">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-6">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div className="max-w-xl">
              <Kicker>How it works</Kicker>
              <h2 className="mt-3 text-[30px] font-bold leading-[1.12] tracking-[-0.02em] text-[#0B2B2B] sm:text-[38px]">
                From signal to signed-off action.
              </h2>
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-[#5A7774]">
              The same four steps run for every facility, medicine and batch in the network.
            </p>
          </div>

          <ol className="relative mt-11 grid gap-8 md:grid-cols-4 md:gap-6">
            <div className="pointer-events-none absolute left-0 right-0 top-6 hidden border-t border-dashed border-[#CFE4DF] md:block" />
            {STEPS.map((step, index) => (
              <li key={step.title} className="relative">
                <span className="relative z-10 grid h-12 w-12 place-items-center rounded-2xl border border-[#D8ECE7] bg-white text-[15px] font-bold text-[#16786F] shadow-[0_12px_24px_-18px_rgba(20,80,75,0.7)]">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <h3 className="mt-4 text-[15px] font-semibold text-[#0B2B2B]">{step.title}</h3>
                <p className="mt-1.5 max-w-[240px] text-[12px] leading-relaxed text-[#5A7774]">
                  {step.body}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Roles */}
      <section id="roles" className="scroll-mt-24 bg-[#FBF8F2] py-20 sm:py-24">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-6">
          <div className="max-w-2xl">
            <Kicker>Demo roles</Kicker>
            <h2 className="mt-3 text-[30px] font-bold leading-[1.12] tracking-[-0.02em] text-[#0B2B2B] sm:text-[38px]">
              Built for every side of the network.
            </h2>
            <p className="mt-4 text-[13.5px] leading-relaxed text-[#4E6B68] sm:text-[14px]">
              Pick a role on the sign-in page and the demo credentials fill themselves in. Every
              account sees the same seeded network from its own perspective.
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {ROLES.map((role) => {
              const Icon = role.icon
              return (
                <article
                  key={role.id}
                  className="flex flex-col rounded-2xl border border-[#E7DDCB] bg-white p-5 shadow-[0_24px_50px_-40px_rgba(30,80,75,0.55)]"
                >
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#F4EFE3] text-[#8A6A3B]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="mt-4 text-[14.5px] font-semibold text-[#0B2B2B]">
                    {role.name}
                  </h3>
                  <p className="mt-1.5 flex-1 text-[12px] leading-relaxed text-[#5A7774]">
                    {role.blurb}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {role.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-[#F7F3E9] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em] text-[#8A7550]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                  <Link
                    to={user ? '/dashboard' : `/login?demo=${role.id}`}
                    className="mt-5 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#16786F] transition-colors hover:text-[#0B5B54]"
                  >
                    {user ? 'Open dashboard' : `Sign in as ${role.short}`}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-[#FBF8F2] pb-20 sm:pb-24">
        <div className="mx-auto w-full max-w-6xl px-5 sm:px-6">
          <div
            className="landing-callout relative overflow-hidden rounded-[28px] px-7 py-12 sm:px-12 sm:py-14"
            style={{
              background:
                'radial-gradient(600px 300px at 85% 15%, rgba(127,216,203,0.22) 0%, rgba(127,216,203,0) 65%), linear-gradient(135deg, #0B2F2C 0%, #114A44 55%, #176C61 100%)',
            }}
          >
            <div className="pointer-events-none absolute -left-16 -bottom-20 h-64 w-64 rounded-full border border-white/10" />
            <div className="pointer-events-none absolute right-10 top-8 h-24 w-24 rounded-full bg-[#7FD8CB]/10 blur-xl" />

            <div className="relative grid items-center gap-8 md:grid-cols-[1fr_auto]">
              <div>
                <Kicker dark>Try the full network</Kicker>
                <h2 className="mt-3 max-w-xl text-[27px] font-bold leading-[1.14] tracking-[-0.02em] text-white sm:text-[34px]">
                  Walk the full demo in under five minutes.
                </h2>
                <p className="mt-3 max-w-lg text-[13px] leading-relaxed text-[#BFE0DA]">
                  Three seeded roles, one connected network, and a simulator to stress it. No
                  configuration, no real patient data.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 md:justify-end">
                <Link
                  to={user ? '/dashboard' : '/login'}
                  className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-[13px] font-semibold text-[#0B3B36] shadow-[0_18px_36px_-18px_rgba(0,0,0,0.6)] transition-colors hover:bg-[#EAF7F4]"
                >
                  {user ? 'Open the dashboard' : 'Open the demo'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#about"
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 px-5 py-3 text-[13px] font-semibold text-white transition-colors hover:bg-white/10"
                >
                  Read the overview
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-white/5 bg-[#082A28] text-[#CFE3DF]">
        <div className="mx-auto w-full max-w-6xl px-5 py-12 sm:px-6">
          <div className="grid gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-white/10">
                  <BrandIcon />
                </span>
                <div className="leading-none">
                  <p className="text-[13px] font-bold tracking-[0.22em] text-white">AVENZA</p>
                  <p className="mt-1 text-[9.5px] text-white/50">
                    Smarter supply. Healthier futures.
                  </p>
                </div>
              </div>
              <p className="mt-4 max-w-xs text-[11.5px] leading-relaxed text-[#9DBDB7]">
                Explainable healthcare supply-chain intelligence: stockouts, expiry, redistribution
                and procurement in one decision loop.
              </p>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/50">
                Platform
              </p>
              <ul className="mt-3 space-y-2 text-[11.5px]">
                <li><a className="transition-colors hover:text-white" href="#platform">Stockout intelligence</a></li>
                <li><a className="transition-colors hover:text-white" href="#platform">Expiry intelligence</a></li>
                <li><a className="transition-colors hover:text-white" href="#platform">Redistribution</a></li>
                <li><a className="transition-colors hover:text-white" href="#platform">Procurement</a></li>
                <li><a className="transition-colors hover:text-white" href="#platform">Crisis simulator</a></li>
              </ul>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/50">
                Demo
              </p>
              <ul className="mt-3 space-y-2 text-[11.5px]">
                <li><Link className="transition-colors hover:text-white" to="/login?demo=coordinator">Coordinator</Link></li>
                <li><Link className="transition-colors hover:text-white" to="/login?demo=admin">Administrator</Link></li>
                <li><Link className="transition-colors hover:text-white" to="/login?demo=procurement">Procurement</Link></li>
                <li><Link className="transition-colors hover:text-white" to="/login">Sign in</Link></li>
              </ul>
            </div>

            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/50">
                Project
              </p>
              <ul className="mt-3 space-y-2 text-[11.5px]">
                <li><a className="transition-colors hover:text-white" href="#about">About</a></li>
                <li><a className="transition-colors hover:text-white" href="#how-it-works">How it works</a></li>
                <li><a className="transition-colors hover:text-white" href="#roles">Roles</a></li>
              </ul>
              <div className="mt-4 flex items-center gap-1.5 text-[10px] text-[#8FB0AA]">
                <Boxes className="h-3.5 w-3.5" />
                React · FastAPI · SQLAlchemy
              </div>
            </div>
          </div>

          <div className="mt-10 flex flex-col gap-2 border-t border-white/10 pt-5 text-[10px] text-[#8FB0AA] sm:flex-row sm:items-center sm:justify-between">
            <p>© 2026 AVENZA · Simulated demonstration environment.</p>
            <p className="inline-flex items-center gap-1.5">
              <PackageSearch className="h-3.5 w-3.5" />
              All facilities, stock and outcomes are synthetic — not for clinical use.
            </p>
          </div>
        </div>
      </footer>
    </div>
  )
}
