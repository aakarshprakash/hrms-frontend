/*
 * Help text for each page, keyed by its path in navigation.js. The Help page
 * lists only the pages this user can open, so add an entry here when a page
 * is added to the menu (a page without one still shows, with no guide).
 */
export const PAGE_GUIDES = {
  '/dashboard': { summary: 'Your day at a glance: today’s attendance, pending requests and quick actions.' },
  '/dashboard/owner': {
    summary: 'Every branch side by side: headcount, who is in today, pending requests and payroll cost.',
    steps: ['Branches are grouped by business when you have set businesses up.', 'Click a figure to open the list behind it.'],
  },
  '/approvals': {
    summary: 'Leave, punch corrections, overtime and exit settlements waiting for your decision.',
    steps: ['Open a request to see its details.', 'Approve, or send it back with a comment so the employee knows why.'],
  },
  '/announcements': { summary: 'Post notices to all staff or to one branch. Employees see them on the web and in the mobile app.' },
  '/enquiries': {
    summary: 'Customer enquiries, who is handling each one, and when to follow up next.',
    steps: ['Add an enquiry with the customer’s phone number and what they want.', 'Open it to change the status, set the next follow-up or add a note.', 'When someone is away, use “Transfer all” to pass their open enquiries to a colleague who is in, and “Give back” when they return.', 'Board and Deals show the same work in columns: drag a card to move it on.', 'Performance shows results per person: managers see their people, staff see their own.', 'Managers can import and export Excel files and see conversion under Report.'],
  },
  '/helpdesk': { summary: 'Employees raise questions or issues as tickets; HR replies and closes them here.' },
  '/insights': { summary: 'Automatic alerts on attendance, leave and payroll trends that need attention.' },

  '/employees': {
    summary: 'Your staff directory. Add people, update their details, salary and documents, and handle exits.',
    steps: [
      'Click “Add employee”, fill in personal and job details, then save.',
      'Open an employee to edit their salary structure, documents or login.',
      'To let someone go, open them and choose “Initiate exit”; the final settlement is worked out for you.',
    ],
  },
  '/analytics/attendance': { summary: 'Attendance trends: late arrivals, absences and hours worked by branch and department.' },
  '/analytics/employees': { summary: 'Headcount, joiners, leavers and staff mix by branch, department and designation.' },

  '/attendance': {
    summary: 'Your own punches and attendance for the month.',
    steps: ['Punch in and out here or in the mobile app.', 'If a punch is missing or wrong, ask for a punch correction.'],
  },
  '/attendance/manage': {
    summary: 'Who is present, late, absent or on leave today, for the people you manage.',
    steps: ['Pick a date to see that day.', 'Mark attendance for someone who could not punch.'],
  },
  '/attendance/reports': {
    summary: 'Daily, monthly and late-coming reports, ready to download as Excel.',
    steps: ['Choose a report and date range.', 'Download it; the daily report puts each day on its own sheet.'],
  },
  '/attendance/coverage': { summary: 'How many people are working in each team on each day, so leave doesn’t leave a team short.' },
  '/attendance/regularizations': {
    summary: 'Ask for a missed or wrong punch to be corrected, and track the request.',
    steps: ['Pick the day, enter the right times and give a reason.', 'Your approver accepts or rejects it in Approvals.'],
  },
  '/overtime': { summary: 'Overtime worked beyond the shift, ready for approval and payment through payroll.' },
  '/attendance/exceptions': { summary: 'Days that need a look: missing punches, very short days and punches outside the allowed area.' },
  '/attendance/punches': { summary: 'Every raw punch with time, device and location, for checking disputes.' },

  '/leaves': {
    summary: 'Your leave balance, and the leave you have applied for.',
    steps: ['Click “Apply leave”, choose the type and dates, and add a reason.', 'You are notified when it is approved or rejected.'],
  },
  '/leaves/balances': { summary: 'Leave balances for everyone you manage, with adjustments when needed.' },

  '/shifts/roster': { summary: 'Plan who works which shift on which day.' },
  '/shifts/swaps': { summary: 'Ask a colleague to swap a shift; the swap goes for approval.' },
  '/shifts/holidays': { summary: 'The holiday calendar for your branch.' },

  '/payroll': { summary: 'This month’s payroll status and cost at a glance.' },
  '/payroll/runs': {
    summary: 'Run the monthly payroll from attendance, leave, loans and incentives.',
    steps: [
      'Start a run for the month; salaries are calculated from attendance.',
      'Check the figures and make any adjustments.',
      'Finalise the run to publish payslips and download the bank sheet.',
    ],
  },
  '/payroll/salaries': {
    summary: 'Set or revise the monthly salary of many people on one page.',
    steps: [
      'Choose the date the salaries start from.',
      'Type each person’s new monthly salary, or download the Excel template, fill it in and upload it. It is split into Basic, HRA, conveyance and special allowance for you.',
      'Save. Anyone you leave blank keeps their current salary.',
    ],
  },
  '/payroll/groups': { summary: 'Group employees who are paid on the same cycle or rules.' },
  '/payroll/payslips': { summary: 'Payslips for each month, to view or download as PDF.' },
  '/payroll/incentives': { summary: 'Add sales incentives and other one-off earnings to the next payroll.' },
  '/payroll/loans': {
    summary: 'Salary advances and loans, recovered automatically from salary.',
    steps: ['Request or record an advance with the amount and number of instalments.', 'Each instalment is deducted in payroll until it is repaid.'],
  },
  '/payroll/bonus-arrears': { summary: 'Pay bonuses and back-dated salary arrears through payroll.' },
  '/payroll/tax-declarations': { summary: 'Review the income-tax declarations employees have submitted.' },
  '/payroll/tax-declaration': { summary: 'Declare your tax-saving investments so less tax is deducted each month.' },
  '/payroll/compliance': { summary: 'PF, ESI and professional tax figures and returns for each month.' },
  '/certificates': {
    summary: 'Make offer, experience, relieving and salary letters from templates.',
    steps: ['Choose a template and an employee.', 'Check the letter, then download or send it.'],
  },

  '/settings': { summary: 'All settings in one place.' },
  '/settings/organisation': { summary: 'Company name, logo, address and statutory numbers that appear on payslips and letters.' },
  '/settings/quick-setup': { summary: 'Start from a ready-made setup for your industry: shifts, leave types and salary parts.' },
  '/settings/branches': {
    summary: 'Add branches, each with its own address, shifts and payroll rules.',
    steps: ['Click “Add branch” and fill in its details.', 'Give someone the branch admin role in Users & access to run it.'],
  },
  '/settings/businesses': { summary: 'Group branches under separate businesses when you run more than one company.' },
  '/departments': { summary: 'The departments people belong to.' },
  '/designations': { summary: 'Job titles used across employees and letters.' },
  '/work-locations': { summary: 'Offices, sites and client locations where staff work.' },
  '/settings/shifts': { summary: 'Shift timings, grace time for late marking, and half-day rules.' },
  '/settings/geofence': { summary: 'The area around each branch where staff may punch from their phone.' },
  '/settings/punch-devices': { summary: 'Set up a shared tablet in the shop as a punch kiosk.' },
  '/settings/biometric': { summary: 'Connect fingerprint or face punch machines.' },
  '/leaves/settings': { summary: 'Leave types, yearly quotas, carry-forward and encashment rules.' },
  '/settings/approvals': { summary: 'Who approves leave, corrections and exits, and in what order.' },
  '/payroll/settings': { summary: 'Salary parts, PF, ESI, professional tax and payslip settings.' },
  '/settings/users': {
    summary: 'Give people a login and a role, and choose which branches they can manage.',
    steps: ['Invite a user or give an employee a login.', 'Pick a role; for a branch admin, add any extra branches they look after.'],
  },
  '/settings/roles': { summary: 'What each role is allowed to see and do.' },
  '/settings/audit': { summary: 'A record of who changed what, and when.' },
  '/settings/notifications': { summary: 'Which emails and app notifications are sent, and to whom.' },
  '/settings/mail': { summary: 'Send emails from your own mail server.' },
  '/settings/billing': { summary: 'Your plan, users included, invoices and upgrades.' },
}

/** Multi-step jobs, shown when the user can open every page they need. */
export const COMMON_TASKS = [
  { title: 'Add a new employee', to: '/employees/new', needs: ['/employees'], text: 'Employees → Add employee. Add their salary, then give them a login in Users & access.' },
  { title: 'Run this month’s payroll', to: '/payroll/runs', needs: ['/payroll/runs'], text: 'Check attendance and approvals first, then start the run, review it and finalise.' },
  { title: 'Approve leave and corrections', to: '/approvals', needs: ['/approvals'], text: 'Everything waiting for you is in Approvals, with a count in the menu.' },
  { title: 'Download the attendance sheet', to: '/attendance/reports', needs: ['/attendance/reports'], text: 'Attendance → Reports. Pick the daily report and the dates, then download as Excel.' },
  { title: 'Add a branch and its admin', to: '/settings/branches', needs: ['/settings/branches', '/settings/users'], text: 'Add the branch, then make someone its branch admin in Users & access.' },
  { title: 'Apply for leave', to: '/leaves/apply', needs: ['/leaves'], text: 'Leave → Apply leave. Choose the type and dates; you’ll be notified of the decision.' },
]
