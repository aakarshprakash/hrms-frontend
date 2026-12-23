import { useEffect, useRef, useState } from 'react'

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'

/**
 * Dialog focus handling: moves focus into the returned ref's element on open
 * (unless a child already took it via autoFocus), keeps Tab inside it, and
 * gives focus back to whatever had it before when the dialog closes.
 */
export function useFocusTrap(active = true) {
  const ref = useRef(null)
  // Read during the first render, before a child's autoFocus can move focus.
  const [opener] = useState(() => (typeof document === 'undefined' ? null : document.activeElement))

  useEffect(() => {
    const node = ref.current
    if (!active || !node) return undefined
    const back = node.contains(document.activeElement) ? opener : document.activeElement
    if (!node.contains(document.activeElement)) node.focus()

    const items = () => [...node.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length > 0)
    const onKey = (e) => {
      if (e.key !== 'Tab') return
      const inside = node.contains(document.activeElement)
      // Focus in a portal (e.g. an open SearchSelect list) handles its own Tab.
      if (!inside && document.activeElement !== document.body) return
      const els = items()
      if (els.length === 0) { e.preventDefault(); return }
      const first = els[0]
      const last = els[els.length - 1]
      if (e.shiftKey && (!inside || document.activeElement === first || document.activeElement === node)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (!inside || document.activeElement === last)) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (back?.isConnected) back.focus()
    }
  }, [active, opener])

  return ref
}
