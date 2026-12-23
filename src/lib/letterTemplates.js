/*
 * Ready-made letters for the template builder. Picking one fills a new
 * template that the organisation then edits and saves as its own, so routine
 * HR letters never need us. Only tokens from config/certificate_tokens.php.
 */

const HEADER = '<p><strong>{{company_name}}</strong><br>{{branch_name}}, {{branch_address}}, {{branch_city}}</p>'
const FOOTER = '<p>Ref. no. {{certificate_number}}</p>'
const SIGN = '<p><br>For <strong>{{company_name}}</strong></p><p><br><br>Authorised signatory</p>'

export const LETTER_TEMPLATES = [
  {
    key: 'appointment',
    name: 'Appointment letter',
    type: 'joining',
    html_body: `<p>Date: {{issue_date}}</p>
<p>To<br><strong>{{employee_name}}</strong></p>
<p><strong>Subject: Letter of appointment</strong></p>
<p>Dear {{employee_name}},</p>
<p>We are pleased to appoint you as <strong>{{designation}}</strong> in the {{department}} department at our {{branch_name}} branch, with effect from <strong>{{date_of_joining}}</strong>. Your employment type is {{employment_type}} and your employee code is {{employee_code}}.</p>
<p>Your monthly gross salary will be as set out in your salary structure. Salary is paid by bank transfer after statutory deductions (PF, ESI and professional tax, as applicable).</p>
<p>You will follow the working hours, leave rules and code of conduct of the company as amended from time to time. Either side may end this employment by giving one month's notice or salary in lieu of notice.</p>
<p>Please sign and return a copy of this letter as your acceptance.</p>
${SIGN}
<p><br>I accept the above terms.<br><br>Signature: ____________________ &nbsp; Date: ____________</p>`,
  },
  {
    key: 'experience',
    name: 'Experience certificate',
    type: 'experience',
    html_body: `<p>Date: {{issue_date}}</p>
<p style="text-align: center;"><strong>TO WHOMSOEVER IT MAY CONCERN</strong></p>
<p>This is to certify that <strong>{{employee_name}}</strong> (employee code {{employee_code}}) worked with {{company_name}}, {{branch_name}}, as <strong>{{designation}}</strong> in the {{department}} department from <strong>{{date_of_joining}}</strong> to <strong>{{date_of_leaving}}</strong>.</p>
<p>During this period we found {{employee_name}} sincere, hardworking and well behaved. We wish them every success in the future.</p>
${SIGN}`,
  },
  {
    key: 'relieving',
    name: 'Relieving letter',
    type: 'relieving',
    html_body: `<p>Date: {{issue_date}}</p>
<p>To<br><strong>{{employee_name}}</strong><br>Employee code: {{employee_code}}</p>
<p><strong>Subject: Relieving letter</strong></p>
<p>Dear {{employee_name}},</p>
<p>With reference to your resignation, you are relieved from your duties as <strong>{{designation}}</strong> at our {{branch_name}} branch at the close of business on <strong>{{date_of_leaving}}</strong>.</p>
<p>Your full and final settlement has been completed and you have handed over all company property in your charge. We thank you for your service since {{date_of_joining}} and wish you the very best.</p>
${SIGN}`,
  },
  {
    key: 'salary',
    name: 'Salary certificate',
    type: 'custom',
    html_body: `<p>Date: {{issue_date}}</p>
<p style="text-align: center;"><strong>SALARY CERTIFICATE</strong></p>
<p>This is to certify that <strong>{{employee_name}}</strong> (employee code {{employee_code}}) has been working with {{company_name}}, {{branch_name}}, as <strong>{{designation}}</strong> since <strong>{{date_of_joining}}</strong>.</p>
<p>As per the latest payslip, the monthly gross salary is <strong>{{gross_salary}}</strong> and the net take-home salary is <strong>{{net_salary}}</strong>.</p>
<p>This certificate is issued at the employee's request for submission to banks or other authorities, and is valid until {{valid_until}}.</p>
${SIGN}`,
  },
  {
    key: 'salary_revision',
    name: 'Salary revision letter',
    type: 'salary_hike',
    html_body: `<p>Date: {{issue_date}}</p>
<p>To<br><strong>{{employee_name}}</strong><br>{{designation}}, {{department}}</p>
<p><strong>Subject: Revision of salary</strong></p>
<p>Dear {{employee_name}},</p>
<p>In recognition of your contribution, we are pleased to revise your salary. Your revised monthly gross salary is <strong>{{gross_salary}}</strong>, an annual cost to company of <strong>{{ctc}}</strong>.</p>
<p>All other terms of your employment remain unchanged. We look forward to your continued good work.</p>
${SIGN}`,
  },
  {
    key: 'noc',
    name: 'No objection certificate',
    type: 'noc',
    html_body: `<p>Date: {{issue_date}}</p>
<p style="text-align: center;"><strong>NO OBJECTION CERTIFICATE</strong></p>
<p>This is to certify that <strong>{{employee_name}}</strong> (employee code {{employee_code}}) is working with {{company_name}}, {{branch_name}}, as <strong>{{designation}}</strong> since {{date_of_joining}}.</p>
<p>The company has no objection to {{employee_name}} applying for ____________________. This certificate does not change the terms of their employment.</p>
${SIGN}`,
  },
].map((t) => ({ ...t, header_html: HEADER, footer_html: FOOTER }))
