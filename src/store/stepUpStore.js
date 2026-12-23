import { create } from 'zustand'

/**
 * Step-up re-auth prompt. The API client calls requestStepUp() when an action
 * answers 403 STEP_UP_REQUIRED; <StepUpModal/> shows the prompt and settles the
 * promise. Concurrent requests share one prompt.
 */
export const useStepUpStore = create(() => ({ pending: null }))

let current = null

export function requestStepUp() {
  if (current) return current.promise
  let resolve, reject
  const promise = new Promise((res, rej) => { resolve = res; reject = rej })
  current = { promise, resolve, reject }
  useStepUpStore.setState({ pending: current })
  return promise
}

function settle(ok) {
  if (!current) return
  const { resolve, reject } = current
  current = null
  useStepUpStore.setState({ pending: null })
  if (ok) resolve()
  else reject(new Error('Step-up cancelled'))
}

export const confirmStepUp = () => settle(true)
export const cancelStepUp = () => settle(false)
