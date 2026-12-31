/** Enquiry display helpers: [tone, label]. */

export const ENQUIRY_STATUS = { new: ['blue', 'New'], follow_up: ['amber', 'Following up'], won: ['green', 'Won'], lost: ['slate', 'Lost'] }

export const SOURCES = { walk_in: 'Walk-in', telecall: 'Phone call', digital: 'Online', referral: 'Referral', other: 'Other' }

/** Where a colleague is today, from attendance and leave. */
export const STAFF_STATUS = {
  in: ['green', 'In'], not_in: ['amber', 'Not in yet'], on_leave: ['red', 'On leave'], off: ['slate', 'Day off'],
  inactive: ['red', 'No longer active'], away: ['slate', 'Not in'],
}

/** The deals pipeline, in order: [tone, label]. */
export const DEAL_STAGES = {
  new: ['blue', 'New'], demo: ['indigo', 'Demo / test drive'], quotation: ['purple', 'Quotation'], finance: ['amber', 'Finance'],
  booking: ['teal', 'Booking'], won: ['green', 'Won'], lost: ['slate', 'Lost'],
}

/** Opens a WhatsApp chat with the customer (numbers are stored as +countrycode…). */
export const whatsAppLink = (phone) => `https://wa.me/${phone.replace(/\D/g, '')}`
