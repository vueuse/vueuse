import type { ComputedRef, MaybeRefOrGetter } from 'vue'
import type { ConfigurableNavigator } from '../_configurable'
import type { Supportable } from '../types'
import { tryOnScopeDispose } from '@vueuse/shared'
import { computed, shallowRef, toValue } from 'vue'
import { defaultNavigator } from '../_configurable'
import { useSupported } from '../useSupported'

export interface UseWebLockOptions extends ConfigurableNavigator {}

export interface UseWebLockRequestOptions {
  /**
   * Use `shared` to allow multiple holders at once, e.g. for a one-writer-multiple-readers pattern.
   *
   * @default 'exclusive'
   */
  mode?: 'shared' | 'exclusive'
  /**
   * Only acquire the lock when it is available right now. Otherwise the callback
   * is not called and the request resolves with the unlock reason `not-available`.
   *
   * @default false
   */
  ifAvailable?: boolean
  /**
   * Take the lock away from its current holders and skip the queue.
   * This is an escape hatch for deadlocks.
   *
   * @default false
   */
  steal?: boolean
  /**
   * Aborts the request while it is waiting for the lock. The request then rejects
   * with the abort reason. Has no effect once the lock is acquired.
   *
   * Cannot be combined with `ifAvailable` or `steal`.
   */
  signal?: AbortSignal
  /**
   * Release an acquired lock immediately when the scope gets disposed, even though the
   * callback may still be running. Others can then acquire the lock at the same time, so only
   * use this when the callback does nothing that needs the lock after its signal aborted.
   *
   * By default, the lock is held until the callback is done.
   *
   * @default false
   */
  releaseOnDispose?: boolean
}

export type UseWebLockUnlockReason = 'success' | 'not-available' | 'stolen' | 'scope-disposed'

export type UseWebLockResult<T>
  = | { result: T, unlockReason: 'success' }
    | { result: undefined, unlockReason: Exclude<UseWebLockUnlockReason, 'success'> }

/**
 * Called while the lock is held. The signal aborts when the scope gets disposed or the lock is stolen
 * before the callback is done.
 *
 * Unlike with the native Web Locks API, the callback is not called when `ifAvailable` is set and the lock is not available.
 */
export type UseWebLockCallback<T> = (signal: AbortSignal) => T

export interface UseWebLockReturn extends Supportable {
  /**
   * Whether this instance currently holds a lock it requested.
   *
   * Changing a reactive lock name does not release a held lock, so this stays `true`
   * until the callback that acquired the lock under the previous name is done.
   */
  hasLock: ComputedRef<boolean>
  /**
   * Request the lock and hold it until the callback is done.
   *
   * Rejects when the callback throws, the request `signal` aborts or the request is invalid.
   */
  request: {
    <T>(callback: UseWebLockCallback<T>): Promise<UseWebLockResult<Awaited<T>>>
    <T>(options: UseWebLockRequestOptions, callback: UseWebLockCallback<T>): Promise<UseWebLockResult<Awaited<T>>>
  }
}

/**
 * Reactive Web Locks API. Cancels waiting requests and signals running callbacks when the scope gets disposed.
 *
 * @see https://vueuse.org/useWebLock
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
 * @param lockName name of the lock, shared by all tabs and workers of the origin. Read on each request.
 * @param options
 *
 * @__NO_SIDE_EFFECTS__
 */
export function useWebLock(lockName: MaybeRefOrGetter<string>, options: UseWebLockOptions = {}): UseWebLockReturn {
  const { navigator = defaultNavigator } = options
  const isSupported = useSupported(() => navigator?.locks && typeof AbortController === 'function')

  // a `shared` lock can be held multiple times by the same instance
  const heldLocks = shallowRef(0)
  const hasLock = computed(() => heldLocks.value > 0)

  const disposeHandlers = new Set<() => void>()
  let isDisposed = false

  tryOnScopeDispose(() => {
    isDisposed = true
    disposeHandlers.forEach(handler => handler())
    disposeHandlers.clear()
  })

  async function request<T>(
    optionsOrCallback: UseWebLockRequestOptions | UseWebLockCallback<T>,
    maybeCallback?: UseWebLockCallback<T>,
  ): Promise<UseWebLockResult<Awaited<T>>> {
    if (!isSupported.value)
      throw new Error('Web Locks API is not supported')
    if (isDisposed)
      throw new Error('called request after scope was already disposed')

    const requestOptions = typeof optionsOrCallback === 'function' ? {} : optionsOrCallback
    const callback = typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback
    if (typeof callback !== 'function')
      throw new TypeError('callback not provided')

    const { mode = 'exclusive', ifAvailable = false, steal = false, signal, releaseOnDispose = false } = requestOptions
    // We never pass the user's signal on, so the browser cannot detect this misconfiguration.
    // All other ones get thrown natively.
    if ((ifAvailable || steal) && signal)
      throw new DOMException('signal cannot be used with either ifAvailable or steal set to true', 'NotSupportedError')

    // Aborts the request while waiting, and tells the callback to stop afterwards
    const controller = new AbortController()
    const disposeReason = new Error('the scope was disposed')
    let rejectHeldLock: ((reason: unknown) => void) | undefined
    let isAvailable = true
    let isHeld = false

    function markReleased() {
      if (isHeld) {
        isHeld = false
        heldLocks.value--
      }
      disposeHandlers.delete(onDispose)
    }

    function onDispose() {
      if (releaseOnDispose) {
        markReleased()
        // reject first, so that the lock is released no matter how the callback reacts to the signal
        rejectHeldLock?.(disposeReason)
      }
      controller.abort(disposeReason)
    }

    function onSignalAbort() {
      controller.abort(signal!.reason)
    }

    disposeHandlers.add(onDispose)
    if (signal?.aborted)
      onSignalAbort()
    else
      signal?.addEventListener('abort', onSignalAbort, { once: true })

    try {
      const result = await navigator!.locks.request(toValue(lockName), {
        mode,
        ifAvailable,
        steal,
        // the browser does not allow a signal for these requests
        signal: ifAvailable || steal ? undefined : controller.signal,
      }, async (lock) => {
        signal?.removeEventListener('abort', onSignalAbort)
        // `ifAvailable` and `steal` requests can only be canceled here
        if (controller.signal.aborted)
          throw controller.signal.reason

        if (!lock) {
          isAvailable = false
          return
        }

        isHeld = true
        heldLocks.value++

        return new Promise<Awaited<T>>((resolve, reject) => {
          rejectHeldLock = reject
          // the async wrapper turns synchronous errors into rejections
          ;(async (): Promise<Awaited<T>> => await callback(controller.signal))()
            .finally(markReleased)
            .then(resolve, reject)
        })
      })

      return isAvailable
        ? { result: result as Awaited<T>, unlockReason: 'success' }
        : { result: undefined, unlockReason: 'not-available' }
    }
    catch (error) {
      // Also covers callbacks that stop with the reason of their signal, e.g. by passing it to `fetch`
      if (error === disposeReason)
        return { result: undefined, unlockReason: 'scope-disposed' }

      // The callback is still running, so the only possible reason is that the lock was stolen
      if (isHeld) {
        markReleased()
        controller.abort(new Error('the lock was stolen'))
        return { result: undefined, unlockReason: 'stolen' }
      }

      // The callback failed, the user aborted the request, or the request was invalid
      throw error
    }
    finally {
      disposeHandlers.delete(onDispose)
      signal?.removeEventListener('abort', onSignalAbort)
    }
  }

  return {
    isSupported,
    hasLock,
    request,
  }
}
