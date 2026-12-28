/** Amber marker for a day with only an in-punch: paid as present, out-time still to be added. */
export default function SinglePunchBadge({ record }) {
  if (record?.anomaly !== 'missing_out_punch') return null
  return (
    <span title="Single punch – out time missing. Counted as present; add the out-time by punch correction."
      className="rounded-full bg-amber-50 px-2 py-0.5 text-2xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200">
      Single punch
    </span>
  )
}
