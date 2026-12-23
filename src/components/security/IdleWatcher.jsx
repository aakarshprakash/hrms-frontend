import { useIdleLogout } from '@/hooks/useIdleLogout'
import { Modal, Button } from '@/components/ui/kit'

/** Mounted once at the app root: the inactivity warning for signed-in web users. */
export default function IdleWatcher() {
  const { secondsLeft, stay, signOut } = useIdleLogout()
  if (secondsLeft === null) return null

  const clock = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`
  return (
    <Modal size="sm" title="Are you still there?" onClose={stay}
      footer={(
        <>
          <Button variant="secondary" onClick={signOut}>Sign out</Button>
          <Button autoFocus onClick={stay}>Stay signed in</Button>
        </>
      )}>
      <p className="text-sm text-slate-700" role="timer" aria-live="polite">
        You’ll be signed out in <span className="font-semibold tabular-nums">{clock}</span> for inactivity.
      </p>
    </Modal>
  )
}
