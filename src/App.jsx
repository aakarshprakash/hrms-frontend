import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazyPage } from '@/lib/lazyPage'
import AppShell from '@/components/layout/AppShell'
import SettingsLayout from '@/components/layout/SettingsLayout'
import ProtectedRoute from '@/routes/ProtectedRoute'
import RequireFeature from '@/routes/RequireFeature'
import RequirePermission from '@/routes/RequirePermission'
import RequirePlatformAdmin from '@/routes/RequirePlatformAdmin'
import ErrorBoundary from '@/components/ErrorBoundary'
import LoginPage from '@/pages/auth/LoginPage'
const ForgotPasswordPage = lazyPage(() => import('@/pages/auth/ForgotPasswordPage'))
const ResetPasswordPage = lazyPage(() => import('@/pages/auth/ResetPasswordPage'))
const DashboardPage = lazyPage(() => import('@/pages/DashboardPage'))
const EmployeeListPage = lazyPage(() => import('@/pages/employees/EmployeeListPage'))
const EmployeeDetailPage = lazyPage(() => import('@/pages/employees/EmployeeDetailPage'))
const EmployeeFormPage = lazyPage(() => import('@/pages/employees/EmployeeFormPage'))
const DepartmentsPage = lazyPage(() => import('@/pages/departments/DepartmentsPage'))
const DesignationsPage = lazyPage(() => import('@/pages/departments/DesignationsPage'))
const WorkLocationsPage = lazyPage(() => import('@/pages/departments/WorkLocationsPage'))
const AttendancePage = lazyPage(() => import('@/pages/attendance/AttendancePage'))
const RegularizationPage = lazyPage(() => import('@/pages/attendance/RegularizationPage'))
const AttendanceReportsHub = lazyPage(() => import('@/pages/attendance/AttendanceReportsHub'))
const CoveragePage = lazyPage(() => import('@/pages/attendance/CoveragePage'))
const GeofencePage = lazyPage(() => import('@/pages/settings/GeofencePage'))
const AttendanceExceptionsPage = lazyPage(() => import('@/pages/attendance/AttendanceExceptionsPage'))
const LeavePage = lazyPage(() => import('@/pages/leaves/LeavePage'))
const LeaveSettingsPage = lazyPage(() => import('@/pages/leaves/LeaveSettingsPage'))
const LeaveBalancesPage = lazyPage(() => import('@/pages/leaves/LeaveBalancesPage'))
const ApprovalsPage = lazyPage(() => import('@/pages/approvals/ApprovalsPage'))
const RosterPage = lazyPage(() => import('@/pages/shifts/RosterPage'))
const PunchLogPage = lazyPage(() => import('@/pages/attendance/PunchLogPage'))
const ShiftSwapPage = lazyPage(() => import('@/pages/shifts/ShiftSwapPage'))
const HolidayPage = lazyPage(() => import('@/pages/shifts/HolidayPage'))
const ShiftSettingsPage = lazyPage(() => import('@/pages/shifts/ShiftSettingsPage'))
const OvertimePage = lazyPage(() => import('@/pages/overtime/OvertimePage'))
const SalaryStructurePage = lazyPage(() => import('@/pages/payroll/SalaryStructurePage'))
const StaffSalariesPage = lazyPage(() => import('@/pages/payroll/StaffSalariesPage'))
const PayrollRunPage = lazyPage(() => import('@/pages/payroll/PayrollRunPage'))
const PayrollRunDetailPage = lazyPage(() => import('@/pages/payroll/PayrollRunDetailPage'))
const PayslipPage = lazyPage(() => import('@/pages/payroll/PayslipPage'))
const PayrollDashboardPage = lazyPage(() => import('@/pages/payroll/PayrollDashboardPage'))
const PayrollSettingsPage = lazyPage(() => import('@/pages/payroll/PayrollSettingsPage'))
const CompliancePage = lazyPage(() => import('@/pages/payroll/CompliancePage'))
const LoansPage = lazyPage(() => import('@/pages/payroll/LoansPage'))
const EnquiriesPage = lazyPage(() => import('@/pages/enquiries/EnquiriesPage'))
const HelpdeskPage = lazyPage(() => import('@/pages/care/HelpdeskPage'))
const TicketPage = lazyPage(() => import('@/pages/care/TicketPage'))
const AnnouncementsPage = lazyPage(() => import('@/pages/care/AnnouncementsPage'))
const BonusArrearsPage = lazyPage(() => import('@/pages/payroll/BonusArrearsPage'))
const TaxDeclarationPage = lazyPage(() => import('@/pages/payroll/TaxDeclarationPage'))
const TaxReviewPage = lazyPage(() => import('@/pages/payroll/TaxReviewPage'))
const SettingsPage = lazyPage(() => import('@/pages/settings/SettingsPage'))
const QuickSetupPage = lazyPage(() => import('@/pages/settings/QuickSetupPage'))
const BranchesPage = lazyPage(() => import('@/pages/settings/BranchesPage'))
const BusinessesPage = lazyPage(() => import('@/pages/settings/BusinessesPage'))
const OwnerDashboardPage = lazyPage(() => import('@/pages/dashboard/OwnerDashboardPage'))
const CertificatesPage = lazyPage(() => import('@/pages/certificates/CertificatesPage'))
const UsersPage = lazyPage(() => import('@/pages/settings/UsersPage'))
const RolesPage = lazyPage(() => import('@/pages/settings/RolesPage'))
const BiometricSettingsPage = lazyPage(() => import('@/pages/settings/BiometricSettingsPage'))
const TeamAttendancePage = lazyPage(() => import('@/pages/attendance/TeamAttendancePage'))
const AiInsightsPage = lazyPage(() => import('@/pages/AiInsightsPage'))
const HelpPage = lazyPage(() => import('@/pages/help/HelpPage'))
const AttendanceAnalysisPage = lazyPage(() => import('@/pages/analytics/AttendanceAnalysisPage'))
const EmployeeAnalysisPage = lazyPage(() => import('@/pages/analytics/EmployeeAnalysisPage'))
const TemplateBuilderPage = lazyPage(() => import('@/pages/certificates/TemplateBuilderPage'))
const VerifyPage = lazyPage(() => import('@/pages/certificates/VerifyPage'))
const ChangePasswordPage = lazyPage(() => import('@/pages/auth/ChangePasswordPage'))
const TwoFactorSetupPage = lazyPage(() => import('@/pages/auth/TwoFactorSetupPage'))
const PlatformDashboardPage = lazyPage(() => import('@/pages/platform/PlatformDashboardPage'))
const PlatformCompanyPage = lazyPage(() => import('@/pages/platform/PlatformCompanyPage'))
const OrganisationSettingsPage = lazyPage(() => import('@/pages/settings/OrganisationSettingsPage'))
const AuditLogPage = lazyPage(() => import('@/pages/settings/AuditLogPage'))
const BillingPage = lazyPage(() => import('@/pages/settings/BillingPage'))
const SignupPage = lazyPage(() => import('@/pages/auth/SignupPage'))
const SetupPage = lazyPage(() => import('@/pages/onboarding/SetupPage'))
const PlatformPlansPage = lazyPage(() => import('@/pages/platform/PlatformPlansPage'))
const PlatformSettingsPage = lazyPage(() => import('@/pages/platform/PlatformSettingsPage'))
const PlatformBillingPage = lazyPage(() => import('@/pages/platform/PlatformBillingPage'))
const NotificationSettingsPage = lazyPage(() => import('@/pages/settings/NotificationSettingsPage'))
const WorkspaceMailPage = lazyPage(() => import('@/pages/settings/WorkspaceMailPage'))
const AccountNotificationsPage = lazyPage(() => import('@/pages/auth/AccountNotificationsPage'))
const KioskPage = lazyPage(() => import('@/pages/kiosk/KioskPage'))
const KioskDevicesPage = lazyPage(() => import('@/pages/settings/KioskDevicesPage'))
const PayrollGroupsPage = lazyPage(() => import('@/pages/payroll/PayrollGroupsPage'))
const IncentivesPage = lazyPage(() => import('@/pages/payroll/IncentivesPage'))
const NotFoundPage = lazyPage(() => import('@/pages/NotFoundPage'))
const ApprovalHierarchyPage = lazyPage(() => import('@/pages/settings/ApprovalHierarchyPage'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 1000 * 60 * 5, retry: 1 },
  },
})

// Dropdown reference data rarely changes and every save invalidates it, so keep it for 30 minutes.
for (const key of ['branches', 'departments', 'designations', 'shifts', 'work-locations', 'role-options']) {
  queryClient.setQueryDefaults([key], { staleTime: 1000 * 60 * 30, gcTime: 1000 * 60 * 30 })
}

export default function App() {
  return (
    <ErrorBoundary>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/signup" element={<SignupPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Public certificate verification — no auth required */}
          <Route path="/verify" element={<VerifyPage />} />
          {/* The shop punch device: no sign-in, paired with a code. */}
          <Route path="/kiosk" element={<KioskPage />} />

          {/* Protected */}
          <Route element={<ProtectedRoute />}>
            {/* First sign-in with a temporary password: outside the app shell */}
            <Route path="/change-password" element={<ChangePasswordPage forced />} />
            <Route path="/security/two-factor" element={<TwoFactorSetupPage />} />
            {/* After sign-up: set up branches before entering the app. */}
            <Route path="/setup" element={<RequirePermission perms={['settings.manage']}><SetupPage /></RequirePermission>} />

            <Route element={<AppShell />}>
              {/* Platform console (super admin) */}
              <Route element={<RequirePlatformAdmin />}>
              <Route path="/platform" element={<PlatformDashboardPage />} />
              <Route path="/platform/companies/:id" element={<PlatformCompanyPage />} />
              <Route path="/platform/plans" element={<PlatformPlansPage />} />
              <Route path="/platform/settings" element={<PlatformSettingsPage />} />
              <Route path="/platform/mail" element={<Navigate to="/platform/settings?tab=mail" replace />} />
              <Route path="/platform/billing" element={<PlatformBillingPage />} />
              </Route>

              <Route path="/account/security" element={<ChangePasswordPage />} />
              <Route path="/account/notifications" element={<AccountNotificationsPage />} />

              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/dashboard/owner" element={<RequirePermission perms={['dashboard.owner']}><OwnerDashboardPage /></RequirePermission>} />

              <Route path="/employees" element={<EmployeeListPage />} />
              <Route path="/employees/new" element={<RequirePermission perms={['employees.manage']}><EmployeeFormPage /></RequirePermission>} />
              <Route path="/employees/:id" element={<EmployeeDetailPage />} />
              <Route path="/employees/:id/edit" element={<RequirePermission perms={['employees.manage']}><EmployeeFormPage /></RequirePermission>} />
              <Route path="/employees/:employeeId/salary" element={<SalaryStructurePage />} />


              {/* Phase 2: Attendance */}
              <Route path="/attendance" element={<AttendancePage />} />
              <Route path="/attendance/manage" element={<RequirePermission perms={['attendance.view', 'attendance.manage']}><TeamAttendancePage /></RequirePermission>} />
              <Route path="/attendance/regularizations" element={<RegularizationPage />} />
              <Route path="/attendance/reports" element={<RequirePermission perms={['attendance.view']}><AttendanceReportsHub /></RequirePermission>} />
              <Route path="/attendance/coverage" element={<RequirePermission perms={['attendance.view', 'attendance.manage']}><CoveragePage /></RequirePermission>} />
              {/* Old report URLs land on the matching report */}
              <Route path="/attendance/monthly-punches" element={<Navigate to="/attendance/reports?type=daily" replace />} />
              <Route path="/attendance/muster-roll" element={<Navigate to="/attendance/reports?type=muster" replace />} />
              <Route path="/attendance/exceptions" element={<RequirePermission perms={['attendance.view']}><AttendanceExceptionsPage /></RequirePermission>} />
              <Route path="/attendance/punches" element={<RequirePermission perms={['attendance.view', 'attendance.manage']}><PunchLogPage /></RequirePermission>} />
              <Route path="/analytics/attendance" element={<RequirePermission perms={['attendance.view', 'attendance.manage', 'reports.view']}><AttendanceAnalysisPage /></RequirePermission>} />
              <Route path="/analytics/employees" element={<RequirePermission perms={['employees.view', 'reports.view']}><EmployeeAnalysisPage /></RequirePermission>} />

              {/* Leave & approvals */}
              <Route path="/leaves" element={<LeavePage />} />
              <Route path="/leaves/apply" element={<LeavePage />} />
              <Route path="/leaves/balances" element={<RequirePermission perms={['leaves.view', 'leaves.approve', 'leaves.manage']}><LeaveBalancesPage /></RequirePermission>} />
              <Route path="/approvals" element={<RequirePermission perms={['leaves.approve', 'exits.approve']}><ApprovalsPage /></RequirePermission>} />

              <Route path="/enquiries" element={<RequireFeature feature="enquiries" optIn><EnquiriesPage /></RequireFeature>} />
              {/* Employee care */}
              <Route path="/helpdesk" element={<RequireFeature feature="helpdesk"><HelpdeskPage /></RequireFeature>} />
              <Route path="/helpdesk/:id" element={<RequireFeature feature="helpdesk"><TicketPage /></RequireFeature>} />
              <Route path="/announcements" element={<AnnouncementsPage />} />

              {/* Phase 2: Shifts */}
              <Route path="/shifts/roster" element={<RequirePermission perms={['attendance.view', 'shifts.manage']}><RequireFeature feature="shifts"><RosterPage /></RequireFeature></RequirePermission>} />
              <Route path="/shifts/swaps" element={<RequireFeature feature="shift_swaps"><ShiftSwapPage /></RequireFeature>} />
              <Route path="/shifts/holidays" element={<HolidayPage />} />

              {/* Phase 3: Overtime */}
              <Route path="/overtime" element={<OvertimePage />} />

              {/* Phase 3: Payroll */}
              <Route path="/payroll" element={<RequirePermission perms={['payroll.view', 'payroll.manage']}><RequireFeature feature="payroll"><PayrollDashboardPage /></RequireFeature></RequirePermission>} />
              <Route path="/payroll/runs" element={<RequirePermission perms={['payroll.view', 'payroll.manage']}><RequireFeature feature="payroll"><PayrollRunPage /></RequireFeature></RequirePermission>} />
              <Route path="/payroll/runs/:id" element={<RequirePermission perms={['payroll.view', 'payroll.manage']}><RequireFeature feature="payroll"><PayrollRunDetailPage /></RequireFeature></RequirePermission>} />
              <Route path="/payroll/salaries" element={<RequirePermission perms={['payroll.manage']}><RequireFeature feature="payroll"><StaffSalariesPage /></RequireFeature></RequirePermission>} />
              <Route path="/payroll/groups" element={<RequirePermission perms={['payroll.manage']}><RequireFeature feature="payroll"><PayrollGroupsPage /></RequireFeature></RequirePermission>} />
              <Route path="/payroll/incentives" element={<RequirePermission perms={['payroll.manage', 'leaves.approve']}><RequireFeature feature="payroll"><IncentivesPage /></RequireFeature></RequirePermission>} />
              <Route path="/payroll/payslips" element={<RequireFeature feature="payroll"><PayslipPage /></RequireFeature>} />
              <Route path="/payroll/compliance" element={<RequirePermission perms={['payroll.view', 'payroll.manage', 'reports.view']}><RequireFeature feature="statutory"><CompliancePage /></RequireFeature></RequirePermission>} />
              <Route path="/payroll/loans" element={<RequireFeature feature="payroll"><LoansPage /></RequireFeature>} />
              <Route path="/payroll/bonus-arrears" element={<RequirePermission perms={['payroll.manage']}><RequireFeature feature="payroll"><BonusArrearsPage /></RequireFeature></RequirePermission>} />
              <Route path="/payroll/tax-declaration" element={<RequireFeature feature="tax_declarations"><TaxDeclarationPage /></RequireFeature>} />
              <Route path="/payroll/tax-declarations" element={<RequirePermission perms={['payroll.manage']}><RequireFeature feature="tax_declarations"><TaxReviewPage /></RequireFeature></RequirePermission>} />

              {/* Phase 4: Certificates */}
              <Route path="/certificates" element={<RequireFeature feature="certificates"><CertificatesPage /></RequireFeature>} />
              <Route path="/certificates/templates/new" element={<RequireFeature feature="certificates"><TemplateBuilderPage /></RequireFeature>} />
              <Route path="/certificates/templates/:id/edit" element={<RequireFeature feature="certificates"><TemplateBuilderPage /></RequireFeature>} />

              {/* Phase 5+ stubs */}
              <Route path="/insights" element={<RequireFeature feature="insights"><AiInsightsPage /></RequireFeature>} />
              <Route path="/help" element={<HelpPage />} />
              {/* Settings: every configuration page, with the settings menu beside it. */}
              <Route element={<SettingsLayout />}>
                <Route path="/departments" element={<RequirePermission perms={['departments.manage']}><DepartmentsPage /></RequirePermission>} />
                <Route path="/designations" element={<RequirePermission perms={['departments.manage']}><DesignationsPage /></RequirePermission>} />
                <Route path="/work-locations" element={<RequirePermission perms={['departments.manage']}><WorkLocationsPage /></RequirePermission>} />
                <Route path="/settings/geofence" element={<RequirePermission perms={['settings.manage']}><RequireFeature feature="geofence"><GeofencePage /></RequireFeature></RequirePermission>} />
                <Route path="/leaves/settings" element={<RequirePermission perms={['leaves.manage']}><LeaveSettingsPage /></RequirePermission>} />
                <Route path="/payroll/settings" element={<RequirePermission perms={['payroll.manage']}><RequireFeature feature="payroll"><PayrollSettingsPage /></RequireFeature></RequirePermission>} />
                <Route path="/settings" element={<RequirePermission perms={['settings.manage']}><SettingsPage /></RequirePermission>} />
                <Route path="/settings/users" element={<RequirePermission perms={['users.manage']}><UsersPage /></RequirePermission>} />
                <Route path="/settings/roles" element={<RequirePermission perms={['roles.manage']}><RolesPage /></RequirePermission>} />
                <Route path="/settings/quick-setup" element={<RequirePermission perms={['settings.manage']}><QuickSetupPage /></RequirePermission>} />
                <Route path="/settings/shifts" element={<RequirePermission perms={['shifts.manage']}><ShiftSettingsPage /></RequirePermission>} />
                <Route path="/settings/branches" element={<RequirePermission perms={['settings.manage']}><BranchesPage /></RequirePermission>} />
                <Route path="/settings/businesses" element={<RequirePermission perms={['settings.manage']}><RequireFeature feature="multi_branch"><BusinessesPage /></RequireFeature></RequirePermission>} />
                <Route path="/settings/approvals" element={<RequirePermission perms={['settings.manage', 'leaves.manage']}><ApprovalHierarchyPage /></RequirePermission>} />
                <Route path="/settings/biometric" element={<RequirePermission perms={['settings.manage']}><RequireFeature feature="biometric"><BiometricSettingsPage /></RequireFeature></RequirePermission>} />
                <Route path="/settings/punch-devices" element={<RequirePermission perms={['settings.manage', 'attendance.manage']}><KioskDevicesPage /></RequirePermission>} />
                <Route path="/settings/organisation" element={<RequirePermission perms={['settings.manage']}><OrganisationSettingsPage /></RequirePermission>} />
                <Route path="/settings/audit" element={<RequirePermission perms={['audit.view']}><RequireFeature feature="audit_log"><AuditLogPage /></RequireFeature></RequirePermission>} />
                <Route path="/settings/notifications" element={<RequirePermission perms={['notifications.manage']}><NotificationSettingsPage /></RequirePermission>} />
                <Route path="/settings/mail" element={<RequirePermission perms={['notifications.manage']}><WorkspaceMailPage /></RequirePermission>} />
                <Route path="/settings/billing" element={<RequirePermission perms={['billing.manage']}><BillingPage /></RequirePermission>} />
              </Route>

              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              {/* Unknown URL for a signed-in user (signed-out users are sent to /login by ProtectedRoute) */}
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
    </ErrorBoundary>
  )
}
