import { useEffect, useRef, useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ChevronsLeft, ChevronsRight, ChevronDown, LifeBuoy, Settings, Lock, ArrowLeft, CircleHelp } from 'lucide-react'
import { approvalApi } from '@/lib/api/leaves'
import { cn } from '@/lib/utils'
import { useRole } from '@/hooks/useRole'
import { useAuthStore } from '@/store/authStore'
import { SECTIONS, PLATFORM_SECTION, isAllowed, isLocked, isSettingsPath, settingsNavFor } from '@/lib/navigation'
import { Avatar } from '@/components/ui/kit'
import icon from '@/assets/brand/icon.png'
import { TrialCard } from './TrialCountdown'

function matchesPrefix(pathname, prefix) {
  return (Array.isArray(prefix) ? prefix : [prefix]).some((p) => pathname === p || pathname.startsWith(p + '/'))
}

/** Live count next to a nav item (approvals waiting for me). */
function NavBadge({ kind, compact }) {
  const { data } = useQuery({
    queryKey: ['approvals-count'],
    queryFn: () => approvalApi.count().then((r) => r.data.data),
    enabled: kind === 'approvals',
    refetchInterval: 60_000,
    staleTime: 30_000,
  })
  const count = data?.total ?? 0
  if (!count) return null
  return compact
    ? <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-blue-400 ring-2 ring-[#0A2463]" />
    : <span className="num ml-auto min-w-6 rounded-full bg-blue-500 px-2 py-px text-center text-xs font-semibold text-white">{count > 99 ? '99+' : count}</span>
}

// Royal-blue panel; the current page is the one bright primary-blue pill in it.
const itemBase = 'group relative flex h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors'
const itemIdle = 'text-blue-50/90 hover:bg-white/[0.07] hover:text-white'
const itemActive = 'bg-primary text-white shadow-lg shadow-blue-950/40'
const iconIdle = 'text-blue-100/80 group-hover:text-white'

/** Outside the plan: a small lock after the label (the page itself explains the upgrade). */
function LockMark({ className }) {
  return <Lock size={12} aria-label="Not in your plan" className={cn('ml-auto shrink-0 opacity-70', className)} />
}

/** Collapsed sidebar: a group's pages open in a panel beside the icon. */
function Flyout({ anchor, item, children, onNavigate, onEnter, onLeave, locked }) {
  if (!anchor) return null
  const top = Math.min(anchor.top, window.innerHeight - 48 - children.length * 34)
  return (
    <div onMouseEnter={onEnter} onMouseLeave={onLeave} style={{ top, left: anchor.right + 6 }}
      className="fixed z-50 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl shadow-slate-900/10">
      <p className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-fg-subtle">{item.label}</p>
      {children.map((child) => (
        <NavLink key={child.to + child.label} to={child.to} end onClick={onNavigate}
          className={({ isActive }) => cn('flex h-8 items-center rounded-md px-2.5 text-sm transition-colors',
            isActive ? 'bg-primary-soft font-medium text-primary-hover' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900')}>
          {child.label}
          {locked(child) && <LockMark className="text-slate-400" />}
        </NavLink>
      ))}
    </div>
  )
}

function NavGroup({ item, open, expanded, onToggle, allowed, locked, onNavigate }) {
  const location = useLocation()
  const isActive = matchesPrefix(location.pathname, item.prefix) && !isSettingsPath(location.pathname)
  const [anchor, setAnchor] = useState(null)
  const hideTimer = useRef(null)
  const groupRef = useRef(null)
  // On short screens, bring a just-opened group into view once it has unfolded (200ms).
  useEffect(() => {
    if (!open || !expanded) return
    const timer = setTimeout(() => groupRef.current?.scrollIntoView({ block: 'nearest' }), 210)
    return () => clearTimeout(timer)
  }, [open, expanded])
  const Icon = item.icon
  const children = item.children.filter(allowed)
  if (children.length === 0) return null

  const show = (e) => { clearTimeout(hideTimer.current); if (!open) setAnchor(e.currentTarget.getBoundingClientRect()) }
  const keep = () => clearTimeout(hideTimer.current)
  const hide = () => { hideTimer.current = setTimeout(() => setAnchor(null), 120) }

  return (
    <div ref={groupRef}>
      <button
        onClick={(e) => (open ? onToggle() : show(e))}
        onMouseEnter={show} onMouseLeave={hide}
        aria-expanded={open ? expanded : !!anchor}
        className={cn(itemBase, 'w-full', isActive ? 'font-semibold text-white hover:bg-white/[0.07]' : itemIdle, !open && 'justify-center px-0', !open && isActive && itemActive)}>
        <Icon size={18} className={cn('shrink-0', isActive ? (open ? 'text-blue-400' : 'text-white') : iconIdle)} />
        {open && (
          <>
            <span className="flex-1 truncate text-left">{item.label}</span>
            <ChevronDown size={15} className={cn('shrink-0 text-blue-200/60 transition-transform duration-200 group-hover:text-white motion-reduce:transition-none', !expanded && '-rotate-90')} />
          </>
        )}
      </button>
      {open && (
        // inert: a closed group's links can't be reached with the Tab key.
        <div inert={!expanded} className={cn('grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none',
          expanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
          <div className="overflow-hidden">
            {/* Pages hang off a thin line under the group's icon; the current one lights up its part of the line. */}
            <div className="ml-5 space-y-0.5 border-l border-white/15 py-1 pl-3">
              {children.map((child) => (
                <NavLink key={child.to + child.label} to={child.to} end onClick={onNavigate}
                  className={({ isActive: a }) => cn(
                    'relative flex h-9 items-center rounded-lg px-3 text-sm transition-colors',
                    a ? 'bg-white/[0.12] font-semibold text-white before:absolute before:inset-y-1.5 before:-left-[14px] before:w-[3px] before:rounded-full before:bg-blue-400'
                      : 'text-blue-100/80 hover:bg-white/[0.07] hover:text-white'
                  )}>
                  <span className="truncate">{child.label}</span>
                  {locked(child) && <LockMark />}
                </NavLink>
              ))}
            </div>
          </div>
        </div>
      )}
      {!open && <Flyout anchor={anchor} item={item} children={children} locked={locked} onNavigate={() => setAnchor(null)} onEnter={keep} onLeave={hide} />}
    </div>
  )
}

/** Collapsed sidebar: a single page's name in a tooltip beside the icon. */
function Tip({ label, show }) {
  if (!show) return null
  return (
    <span className="pointer-events-none absolute left-full top-1/2 z-50 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
      {label}
    </span>
  )
}

export default function Sidebar({ open, onToggle }) {
  const { can, hasFeature, isPlatformAdmin, inSupportMode } = useRole()
  const company = useAuthStore((s) => s.company)
  const user = useAuthStore((s) => s.user)
  const subscription = useAuthStore((s) => s.subscription)
  // People who manage the subscription see what an upgrade adds; everyone else sees only what's on.
  // Founding customers (legacy plan) keep the menu they had, with no upsell marks.
  const showLocked = can('billing.manage') && subscription?.plan !== 'legacy' && !(isPlatformAdmin && !inSupportMode)
  const allowed = (item) => isAllowed(item, { can, hasFeature, showLocked })
  const locked = (item) => showLocked && isLocked(item, { hasFeature })

  const closeOnMobile = () => { if (window.innerWidth < 1024 && open) onToggle() }
  const { pathname } = useLocation()
  // One Settings entry, pinned at the bottom: opens the first settings page this user may reach.
  const settingsGroups = settingsNavFor({ can, hasFeature, showLocked })
  const firstSetting = settingsGroups[0]?.items[0]
  const inSettings = isSettingsPath(pathname)

  // The platform operator outside support mode only has the platform console. In the
  // settings area the panel becomes the settings menu, so settings pages get the full width.
  const sections = inSettings && settingsGroups.length
    ? settingsGroups
    : isPlatformAdmin && !inSupportMode ? [PLATFORM_SECTION] : [...(isPlatformAdmin ? [PLATFORM_SECTION] : []), ...SECTIONS]

  // One group open at a time keeps the menu short; moving to a page opens its group.
  const currentGroup = sections.flatMap((s) => s.items)
    .find((i) => i.group && allowed(i) && matchesPrefix(pathname, i.prefix) && !isSettingsPath(pathname))?.label ?? null
  const [openGroup, setOpenGroup] = useState(currentGroup)
  const [lastGroup, setLastGroup] = useState(currentGroup)
  if (currentGroup !== lastGroup) {
    setLastGroup(currentGroup)
    if (currentGroup) setOpenGroup(currentGroup)
  }

  const roleLabel = user?.is_platform_admin ? 'Platform admin' : user?.is_tenant_admin ? 'Company Owner' : (user?.role_label ?? user?.roles?.[0]?.replace(/_/g, ' '))

  return (
    <>
      {open && <div className="fixed inset-0 z-20 bg-slate-900/40 lg:hidden" onClick={onToggle} />}

      <aside className={cn(
        'fixed inset-y-0 left-0 z-30 flex flex-col bg-gradient-to-b from-[#0B2E78] via-[#0A2463] to-[#07194A] transition-[width] duration-200 ease-out',
        open ? 'w-[256px]' : 'w-0 overflow-hidden lg:w-[72px] lg:overflow-visible',
        'lg:relative lg:flex'
      )}>
        <div className={cn('flex h-16 shrink-0 items-center border-b border-white/10', open ? 'justify-between pl-4 pr-3' : 'justify-center')}>
          {open
            ? (
              // Brand mark + wordmark in type, so it reads on the blue panel (the white PNG has a light frame).
              <div className="flex items-center gap-2.5">
                <img src={icon} alt="" className="h-9 w-9 object-contain" />
                <div className="leading-none">
                  <p className="text-xl font-bold tracking-tight text-white">People<span className="text-blue-400">Nex</span></p>
                  <p className="mt-1 whitespace-nowrap text-2xs text-blue-100/70">Workforce Management</p>
                </div>
              </div>
            )
            : <button onClick={onToggle} aria-label="Expand sidebar"><img src={icon} alt="PeopleNex" className="h-9 w-9 object-contain" /></button>}
          {open && (
            <button onClick={onToggle} aria-label="Collapse sidebar"
              className="hidden rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:flex">
              <ChevronsLeft size={16} />
            </button>
          )}
        </div>

        {open && company && (
          <div className="mx-3 mt-3 flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.07] px-2.5 py-2">
            {company.logo_url
              ? <img src={company.logo_url} alt="" className="h-9 w-9 rounded-lg object-cover" />
              : <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-on-primary">{company.name.slice(0, 2).toUpperCase()}</div>}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{company.name}</p>
              <p className="truncate text-xs capitalize text-slate-400">
                {company.industry?.replace(/_/g, ' ')}{subscription?.plan_name ? ` · ${subscription.plan_name}` : ''}
              </p>
            </div>
          </div>
        )}

        {open && !inSettings && <TrialCard />}

        <nav aria-label={inSettings ? 'Settings' : 'Main'} className={cn('sidebar-scroll flex-1 overflow-y-auto py-3', open ? 'px-3' : 'px-2.5 lg:overflow-visible')}>
          {inSettings && (
            <div className="mb-4">
              <NavLink to="/dashboard" onClick={closeOnMobile} aria-label={!open ? 'Back to the app' : undefined}
                className={cn(itemBase, itemIdle, !open && 'justify-center px-0')}>
                <ArrowLeft size={18} className={cn('shrink-0', iconIdle)} />
                {open && <span className="truncate">Back to the app</span>}
                <Tip label="Back to the app" show={!open} />
              </NavLink>
              {open && <p className="mt-3 px-3 text-lg font-semibold tracking-tight text-white">Settings</p>}
            </div>
          )}
          {sections.map((section, i) => {
            const items = section.items.filter(allowed)
            if (items.length === 0) return null
            return (
              <div key={section.label ?? i} className={cn(i > 0 && 'mt-5')}>
                {section.label && open && (
                  <p className="mb-1.5 flex items-center gap-3 px-3 text-xs font-semibold text-blue-300 after:h-px after:flex-1 after:bg-blue-300/20">{section.label}</p>
                )}
                {section.label && !open && i > 0 && <div className="mx-auto mb-3 h-px w-7 bg-white/10" />}
                <div className="space-y-0.5">
                  {items.map((item) => {
                    if (item.group) return <NavGroup key={item.label} item={item} open={open} allowed={allowed} locked={locked} onNavigate={closeOnMobile}
                      expanded={openGroup === item.label} onToggle={() => setOpenGroup((g) => (g === item.label ? null : item.label))} />
                    const Icon = item.icon
                    return (
                      <NavLink key={item.to + item.label} to={item.to} end={item.exact !== false} onClick={closeOnMobile}
                        aria-label={!open ? item.label : undefined}
                        className={({ isActive }) => cn(itemBase, isActive ? itemActive : itemIdle, !open && 'justify-center px-0')}>
                        {({ isActive }) => (
                          <>
                            <Icon size={18} className={cn('shrink-0', isActive ? 'text-white' : iconIdle)} />
                            {open && <span className="truncate">{item.label}</span>}
                            {open && locked(item) && <LockMark />}
                            {item.badge && <NavBadge kind={item.badge} compact={!open} />}
                            <Tip label={item.label} show={!open} />
                          </>
                        )}
                      </NavLink>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>

        {!inSettings && !(isPlatformAdmin && !inSupportMode) && (
          <div className={cn('shrink-0 border-t border-white/10 py-2', open ? 'flex gap-1 px-3 *:flex-1' : 'space-y-0.5 px-2.5')}>
            <NavLink to="/help" onClick={closeOnMobile} aria-label={!open ? 'Help' : undefined}
              className={({ isActive }) => cn(itemBase, isActive ? itemActive : itemIdle, !open && 'justify-center px-0')}>
              {({ isActive }) => (
                <>
                  <CircleHelp size={18} className={cn('shrink-0', isActive ? 'text-white' : iconIdle)} />
                  {open && <span className="truncate">Help</span>}
                  <Tip label="Help" show={!open} />
                </>
              )}
            </NavLink>
            {firstSetting && <NavLink to={firstSetting.to} onClick={closeOnMobile} aria-label={!open ? 'Settings' : undefined}
              className={cn(itemBase, inSettings ? itemActive : itemIdle, !open && 'justify-center px-0')}>
              <Settings size={18} className={cn('shrink-0', inSettings ? 'text-white' : iconIdle)} />
              {open && <span className="truncate">Settings</span>}
              <Tip label="Settings" show={!open} />
            </NavLink>}
          </div>
        )}

        <div className={cn('shrink-0 border-t border-white/10', open ? 'p-3' : 'flex flex-col items-center gap-2 py-3')}>
          {open ? (
            <>
              <div className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5">
                <Avatar name={user?.name} size="md" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
                  <p className="truncate text-xs capitalize text-slate-400">{roleLabel ?? user?.email}</p>
                </div>
                <a href="mailto:support@peoplenex.online" title="Help & support"
                  className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-white/10 hover:text-white">
                  <LifeBuoy size={17} />
                </a>
              </div>
              <p className="mt-1 px-1.5 text-2xs text-slate-400">PeopleNex HRMS · by Sysnac</p>
            </>
          ) : (
            <>
              <Avatar name={user?.name} size="sm" />
              <button onClick={onToggle} aria-label="Expand sidebar" className="hidden rounded-md p-1.5 text-slate-400 hover:bg-white/10 hover:text-white lg:flex">
                <ChevronsRight size={16} />
              </button>
            </>
          )}
        </div>
      </aside>
    </>
  )
}
