import {
  LayoutDashboard, Users, Clock, CalendarDays, IndianRupee, Award, Building, Building2, ShieldCheck,
  Globe2, Inbox, Layers, Wallet, CalendarClock, Megaphone, Settings2, BarChart3, LayoutGrid, Landmark,
  LayoutTemplate, Network, Briefcase, MapPin, Crosshair, Tablet, Fingerprint, GitBranch, KeyRound, History,
  BellRing, Mail, LifeBuoy, Sparkles, CreditCard, PhoneIncoming,
} from 'lucide-react'

/*
 * The app's navigation: sidebar sections and the pages the command palette
 * can jump to. Driven by permissions (what the user may do) and plan
 * features (what the organisation has bought) -- the same rules the API
 * enforces. `perms` lists alternatives (any one grants access).
 *
 * A module outside the plan is hidden, except from people who manage the
 * subscription: they see it with a lock, and opening it shows what upgrading
 * adds (RequireFeature). An `optIn` module is never shown locked: the
 * organisation switches it on in Settings > Organisation profile.
 */
export const SECTIONS = [
  {
    label: null,
    items: [
      { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
      { to: '/dashboard/owner', icon: Layers, label: 'Owner Dashboard', perms: ['dashboard.owner'] },
      { to: '/approvals', icon: Inbox, label: 'Approvals', perms: ['leaves.approve', 'exits.approve'], badge: 'approvals' },
      { to: '/announcements', icon: Megaphone, label: 'Announcements' },
      { to: '/enquiries', icon: PhoneIncoming, label: 'Enquiries', feature: 'enquiries', optIn: true },
      { to: '/helpdesk', icon: LifeBuoy, label: 'Helpdesk', exact: false, feature: 'helpdesk' },
      { to: '/insights', icon: Sparkles, label: 'AI Insights', perms: ['insights.view'], feature: 'insights' },
    ],
  },
  {
    label: 'People',
    items: [
      { to: '/employees', icon: Users, label: 'Employees' },
      {
        label: 'Analytics', icon: BarChart3, group: true, prefix: ['/analytics'],
        children: [
          { to: '/analytics/attendance', label: 'Attendance Analysis', perms: ['attendance.view', 'attendance.manage', 'reports.view'] },
          { to: '/analytics/employees', label: 'Employee Analysis', perms: ['employees.view', 'reports.view'] },
        ],
      },
    ],
  },
  {
    label: 'Time',
    items: [
      {
        label: 'Attendance', icon: Clock, group: true, prefix: ['/attendance', '/overtime'],
        children: [
          { to: '/attendance', label: 'My Attendance' },
          { to: '/attendance/manage', label: 'Team Attendance', perms: ['attendance.view', 'attendance.manage'] },
          { to: '/attendance/reports', label: 'Reports', perms: ['attendance.view'] },
          { to: '/attendance/coverage', label: 'Team Coverage', perms: ['attendance.view', 'attendance.manage'] },
          { to: '/attendance/regularizations', label: 'Punch Correction' },
          { to: '/overtime', label: 'Overtime' },
          { to: '/attendance/exceptions', label: 'Exceptions', perms: ['attendance.view'] },
          { to: '/attendance/punches', label: 'Punch Log', perms: ['attendance.view', 'attendance.manage'] },
        ],
      },
      {
        label: 'Leave', icon: CalendarDays, group: true, prefix: ['/leaves'],
        children: [
          { to: '/leaves', label: 'My Leave' },
          { to: '/leaves/balances', label: 'Leave Balances', perms: ['leaves.view', 'leaves.approve', 'leaves.manage'] },
        ],
      },
      {
        label: 'Shifts & Holidays', icon: CalendarClock, group: true, prefix: ['/shifts'],
        children: [
          { to: '/shifts/roster', label: 'Shift Roster', perms: ['attendance.view', 'shifts.manage'], feature: 'shifts' },
          { to: '/shifts/swaps', label: 'Shift Swaps', feature: 'shift_swaps' },
          { to: '/shifts/holidays', label: 'Holidays' },
        ],
      },
    ],
  },
  {
    label: 'Pay',
    items: [
      {
        label: 'Payroll', icon: IndianRupee, group: true, prefix: ['/payroll'], perms: ['payroll.view', 'payroll.manage'], feature: 'payroll',
        children: [
          { to: '/payroll', label: 'Overview' },
          { to: '/payroll/runs', label: 'Payroll Runs' },
          { to: '/payroll/salaries', label: 'Staff Salaries', perms: ['payroll.manage'] },
          { to: '/payroll/groups', label: 'Payroll Groups', perms: ['payroll.manage'] },
          { to: '/payroll/payslips', label: 'Payslips' },
          { to: '/payroll/incentives', label: 'Incentives', perms: ['payroll.manage'] },
          { to: '/payroll/loans', label: 'Loans & Advances' },
          { to: '/payroll/bonus-arrears', label: 'Bonus & Arrears', perms: ['payroll.manage'] },
          { to: '/payroll/tax-declarations', label: 'Tax Declarations', perms: ['payroll.manage'], feature: 'tax_declarations' },
          { to: '/payroll/tax-declaration', label: 'My Tax Declaration', feature: 'tax_declarations' },
          { to: '/payroll/compliance', label: 'Compliance', perms: ['payroll.view', 'payroll.manage', 'reports.view'], feature: 'statutory' },
        ],
      },
      {
        label: 'My Pay', icon: Wallet, group: true, prefix: ['/payroll/payslips', '/payroll/loans', '/payroll/tax-declaration'], notPerms: ['payroll.view', 'payroll.manage'], feature: 'payroll',
        children: [
          { to: '/payroll/payslips', label: 'My Payslips' },
          { to: '/payroll/tax-declaration', label: 'Tax Declaration', feature: 'tax_declarations' },
          { to: '/payroll/loans', label: 'Salary Advance & Loans' },
        ],
      },
      { to: '/certificates', icon: Award, label: 'Letters & Certificates', feature: 'certificates' },
    ],
  },
]

/*
 * Settings: every configuration page, shown in the settings area's own menu
 * (SettingsLayout) instead of the main sidebar. The sidebar has one Settings
 * link that opens the first page here the user may reach.
 */
export const SETTINGS_NAV = [
  {
    label: 'General',
    items: [
      { to: '/settings', label: 'Overview', icon: LayoutGrid, perms: ['settings.manage'] },
      { to: '/settings/organisation', label: 'Organisation profile', icon: Landmark, perms: ['settings.manage'] },
      { to: '/settings/quick-setup', label: 'Industry templates', icon: LayoutTemplate, perms: ['settings.manage'] },
    ],
  },
  {
    label: 'Organisation',
    items: [
      { to: '/settings/branches', label: 'Branches', icon: Building2, perms: ['settings.manage'] },
      { to: '/settings/businesses', label: 'Businesses', icon: Building, perms: ['settings.manage'], feature: 'multi_branch' },
      { to: '/departments', label: 'Departments', icon: Network, perms: ['departments.manage'] },
      { to: '/designations', label: 'Designations', icon: Briefcase, perms: ['departments.manage'] },
      { to: '/work-locations', label: 'Work locations', icon: MapPin, perms: ['departments.manage'] },
    ],
  },
  {
    label: 'Time & attendance',
    items: [
      { to: '/settings/shifts', label: 'Shifts', icon: Clock, perms: ['shifts.manage'] },
      { to: '/settings/geofence', label: 'Geo-fencing', icon: Crosshair, perms: ['settings.manage'], feature: 'geofence' },
      { to: '/settings/punch-devices', label: 'Shop punch devices', icon: Tablet, perms: ['settings.manage', 'attendance.manage'] },
      { to: '/settings/biometric', label: 'Biometric devices', icon: Fingerprint, perms: ['settings.manage'], feature: 'biometric' },
    ],
  },
  {
    label: 'Leave & pay',
    items: [
      { to: '/leaves/settings', label: 'Leave policies', icon: CalendarDays, perms: ['leaves.manage'] },
      { to: '/settings/approvals', label: 'Approval hierarchy', icon: GitBranch, perms: ['settings.manage', 'leaves.manage'] },
      { to: '/payroll/settings', label: 'Pay settings', icon: Wallet, perms: ['payroll.manage'], feature: 'payroll' },
    ],
  },
  {
    label: 'Access & security',
    items: [
      { to: '/settings/users', label: 'Users & access', icon: ShieldCheck, perms: ['users.manage'] },
      { to: '/settings/roles', label: 'Roles & permissions', icon: KeyRound, perms: ['roles.manage'] },
      { to: '/settings/audit', label: 'Audit trail', icon: History, perms: ['audit.view'], feature: 'audit_log' },
    ],
  },
  {
    label: 'Communication',
    items: [
      { to: '/settings/notifications', label: 'Notifications', icon: BellRing, perms: ['notifications.manage'] },
      { to: '/settings/mail', label: 'Mail server', icon: Mail, perms: ['notifications.manage'] },
    ],
  },
  {
    label: 'Subscription',
    items: [
      { to: '/settings/billing', label: 'Plan & billing', icon: CreditCard, perms: ['billing.manage'] },
    ],
  },
]

const SETTINGS_PATHS = SETTINGS_NAV.flatMap((s) => s.items.map((i) => i.to))

/** Whether this path is one of the settings pages (so the sidebar marks Settings, not the module). */
export const isSettingsPath = (pathname) => SETTINGS_PATHS.includes(pathname)

/** The settings pages this user can open, grouped, empty groups dropped. */
export function settingsNavFor(ctx) {
  return SETTINGS_NAV
    .map((s) => ({ ...s, items: s.items.filter((i) => isAllowed(i, ctx)) }))
    .filter((s) => s.items.length > 0)
}

export const PLATFORM_SECTION = {
  label: 'Platform',
  items: [
    { to: '/platform', icon: Globe2, label: 'Organisations', exact: true },
    { to: '/platform/billing', icon: Wallet, label: 'Billing & Revenue' },
    { to: '/platform/plans', icon: Layers, label: 'Plans' },
    { to: '/platform/settings', icon: Settings2, label: 'Platform Settings' },
  ],
}

/**
 * Whether a nav item is available to this user and organisation. With
 * `showLocked`, an item outside the plan still counts (see isLocked).
 */
export function isAllowed(item, { can, hasFeature, showLocked = false }) {
  if (item.feature && !hasFeature(item.feature) && (!showLocked || item.optIn)) return false
  if (item.notPerms && can(...item.notPerms)) return false   // e.g. "My Payslips" only for non-payroll users
  if (item.perms && !can(...item.perms)) return false
  return true
}

/** In the menu but outside the plan: drawn with a lock, opens the upgrade prompt. */
export const isLocked = (item, { hasFeature }) => Boolean(item.feature && !hasFeature(item.feature))

/** Every page the user can open, flattened -- for search. */
export function reachablePages(sections, ctx) {
  const pages = []
  for (const section of sections) {
    for (const item of section.items) {
      if (!isAllowed(item, ctx)) continue
      if (item.group) {
        for (const child of item.children) {
          if (isAllowed(child, ctx)) pages.push({ to: child.to, label: child.label, group: item.label, icon: item.icon })
        }
      } else {
        pages.push({ to: item.to, label: item.label, group: section.label ?? 'General', icon: item.icon })
      }
    }
  }
  return pages.filter((p, i) => pages.findIndex((q) => q.to === p.to && q.label === p.label) === i)
}
