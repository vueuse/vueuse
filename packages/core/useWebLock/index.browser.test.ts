import type { UseWebLockReturn } from '@vueuse/core'
import type { EffectScope, MaybeRefOrGetter } from 'vue'
import { useWebLock } from '@vueuse/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { effectScope, shallowRef, watch } from 'vue'

let id = 0
const scopes: EffectScope[] = []

function uniqueName() {
  return `vitest-web-lock-${id++}`
}

function setup(name: MaybeRefOrGetter<string>): UseWebLockReturn & { scope: EffectScope } {
  const scope = effectScope()
  scopes.push(scope)
  return { ...scope.run(() => useWebLock(name))!, scope }
}

function deferred<T = void>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((_resolve, _reject) => {
    resolve = _resolve
    reject = _reject
  })
  return { promise, resolve, reject }
}

async function pendingCount(name: string) {
  const { pending } = await navigator.locks.query()
  return pending!.filter(lock => lock.name === name).length
}

/** Whether the browser itself considers the lock to be free */
function isFree(name: string) {
  return navigator.locks.request(name, { ifAvailable: true }, lock => !!lock)
}

describe('useWebLock', () => {
  afterEach(() => {
    scopes.splice(0).forEach(scope => scope.stop())
  })

  it('should be supported', () => {
    expect(setup(uniqueName()).isSupported.value).toBe(true)
  })

  it('should resolve with the result of the callback', async () => {
    const { request } = setup(uniqueName())
    await expect(request(() => 1)).resolves.toEqual({ result: 1, unlockReason: 'success' })
    await expect(request({}, async () => 2)).resolves.toEqual({ result: 2, unlockReason: 'success' })
  })

  it('should update hasLock reactively', async () => {
    const { request, hasLock } = setup(uniqueName())
    const changes: boolean[] = []
    const stop = watch(hasLock, value => changes.push(value), { flush: 'sync' })
    await request(() => expect(hasLock.value).toBe(true))
    expect(changes).toEqual([true, false])
    stop()
  })

  it('should keep hasLock until all shared locks are released', async () => {
    const { request, hasLock } = setup(uniqueName())
    const first = deferred()
    const second = deferred()
    const request1 = request({ mode: 'shared' }, () => first.promise)
    const request2 = request({ mode: 'shared' }, () => second.promise)
    await vi.waitFor(() => expect(hasLock.value).toBe(true))
    first.resolve()
    await request1
    expect(hasLock.value).toBe(true)
    second.resolve()
    await request2
    expect(hasLock.value).toBe(false)
  })

  it('should queue exclusive requests', async () => {
    const name = uniqueName()
    const events: string[] = []
    const callback = async () => {
      events.push('start')
      await Promise.resolve()
      events.push('end')
    }
    await Promise.all([setup(name).request(callback), setup(name).request(callback)])
    expect(events).toEqual(['start', 'end', 'start', 'end'])
  })

  it('should use the current value of a reactive name', async () => {
    const [name1, name2] = [uniqueName(), uniqueName()]
    const name = shallowRef(name1)
    const { request } = setup(name)
    name.value = name2
    await request(async () => {
      expect(await isFree(name1)).toBe(true)
      expect(await isFree(name2)).toBe(false)
    })
  })

  it('should keep a held lock when the name changes', async () => {
    const [name1, name2] = [uniqueName(), uniqueName()]
    const name = shallowRef(name1)
    const { request, hasLock } = setup(name)
    await request(async () => {
      name.value = name2
      expect(hasLock.value).toBe(true)
      expect(await isFree(name1)).toBe(false)
      expect(await isFree(name2)).toBe(true)
    })
    expect(hasLock.value).toBe(false)
  })

  it.each([
    ['synchronous', () => { throw new Error('failed') }],
    ['asynchronous', async () => { throw new Error('failed') }],
  ])('should reject and release the lock on %s callback errors', async (_, callback) => {
    const name = uniqueName()
    const { request, hasLock } = setup(name)
    await expect(request(callback)).rejects.toThrow('failed')
    expect(hasLock.value).toBe(false)
    expect(await isFree(name)).toBe(true)
  })

  it('should reject invalid requests', async () => {
    const { request } = setup(uniqueName())
    await expect(request({}, undefined as any)).rejects.toThrow('callback not provided')
    await expect(request({ steal: true, signal: new AbortController().signal }, () => {})).rejects.toThrow('signal cannot be used')
    await expect(setup('-invalid').request(() => {})).rejects.toMatchObject({ name: 'NotSupportedError' })
  })

  it('should handle ifAvailable', async () => {
    const name = uniqueName()
    const { request } = setup(name)
    const callback = vi.fn(() => true)
    await request(async () => {
      await expect(setup(name).request({ ifAvailable: true }, callback))
        .resolves
        .toEqual({ result: undefined, unlockReason: 'not-available' })
    })
    expect(callback).not.toHaveBeenCalled()
    await expect(request({ ifAvailable: true }, callback)).resolves.toEqual({ result: true, unlockReason: 'success' })
  })

  it('should handle a stolen lock', async () => {
    const name = uniqueName()
    const victim = setup(name)
    const gate = deferred<string>()
    let signal: AbortSignal | undefined
    const stolen = victim.request((_signal) => {
      signal = _signal
      return gate.promise
    })
    await vi.waitFor(() => expect(victim.hasLock.value).toBe(true))
    await expect(setup(name).request({ steal: true }, () => 'mine')).resolves.toEqual({ result: 'mine', unlockReason: 'success' })
    gate.resolve('lost')
    await expect(stolen).resolves.toEqual({ result: undefined, unlockReason: 'stolen' })
    expect(victim.hasLock.value).toBe(false)
    expect(signal!.aborted).toBe(true)
    await victim.request(() => expect(victim.hasLock.value).toBe(true))
    expect(victim.hasLock.value).toBe(false)
  })

  describe('signal', () => {
    it('should abort a waiting request', async () => {
      const name = uniqueName()
      const callback = vi.fn()
      const controller = new AbortController()
      await setup(name).request(async () => {
        const waiting = setup(name).request({ signal: controller.signal }, callback)
        controller.abort('too slow')
        await expect(waiting).rejects.toBe('too slow')
      })
      expect(callback).not.toHaveBeenCalled()
    })

    it('should reject when already aborted', async () => {
      const callback = vi.fn()
      await expect(setup(uniqueName()).request({ signal: AbortSignal.abort('nope') }, callback)).rejects.toBe('nope')
      expect(callback).not.toHaveBeenCalled()
    })

    it('should not affect an acquired lock', async () => {
      const controller = new AbortController()
      const { unlockReason } = await setup(uniqueName()).request({ signal: controller.signal }, (signal) => {
        controller.abort()
        expect(signal.aborted).toBe(false)
      })
      expect(unlockReason).toBe('success')
    })
  })

  describe('scope dispose', () => {
    it('should release a held lock immediately with releaseOnDispose', async () => {
      const name = uniqueName()
      const { request, hasLock, scope } = setup(name)
      let signal: AbortSignal | undefined
      const held = request({ releaseOnDispose: true }, (_signal) => {
        signal = _signal
        return new Promise(() => {})
      })
      await vi.waitFor(() => expect(hasLock.value).toBe(true))
      scope.stop()
      expect(signal!.aborted).toBe(true)
      expect(hasLock.value).toBe(false)
      await expect(held).resolves.toEqual({ result: undefined, unlockReason: 'scope-disposed' })
      expect(await isFree(name)).toBe(true)
    })

    it.each([false, true])('should cancel a waiting request (releaseOnDispose: %s)', async (releaseOnDispose) => {
      const name = uniqueName()
      const callback = vi.fn()
      await setup(name).request(async () => {
        const { request, scope } = setup(name)
        const waiting = request({ releaseOnDispose }, callback)
        await vi.waitFor(async () => expect(await pendingCount(name)).toBe(1))
        scope.stop()
        await expect(waiting).resolves.toEqual({ result: undefined, unlockReason: 'scope-disposed' })
        expect(await pendingCount(name)).toBe(0)
      })
      expect(callback).not.toHaveBeenCalled()
    })

    it.each(['ifAvailable', 'steal'])('should cancel a pending %s request', async (option) => {
      const { request, scope } = setup(uniqueName())
      const callback = vi.fn()
      const pending = request({ [option]: true }, callback)
      scope.stop()
      await expect(pending).resolves.toEqual({ result: undefined, unlockReason: 'scope-disposed' })
      expect(callback).not.toHaveBeenCalled()
    })

    it('should abort the callback signal but hold the lock until the callback is done', async () => {
      const name = uniqueName()
      const { request, hasLock, scope } = setup(name)
      const gate = deferred<string>()
      let signal: AbortSignal | undefined
      const held = request((_signal) => {
        signal = _signal
        return gate.promise
      })
      await vi.waitFor(() => expect(hasLock.value).toBe(true))
      scope.stop()
      expect(signal!.aborted).toBe(true)
      expect(hasLock.value).toBe(true)
      expect(await isFree(name)).toBe(false)
      gate.resolve('done')
      await expect(held).resolves.toEqual({ result: 'done', unlockReason: 'success' })
      expect(hasLock.value).toBe(false)
      expect(await isFree(name)).toBe(true)
    })

    it('should resolve when the callback stops with the signal reason', async () => {
      const name = uniqueName()
      const { request, hasLock, scope } = setup(name)
      const held = request(signal => new Promise((_, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason))
      }))
      await vi.waitFor(() => expect(hasLock.value).toBe(true))
      scope.stop()
      await expect(held).resolves.toEqual({ result: undefined, unlockReason: 'scope-disposed' })
      expect(await isFree(name)).toBe(true)
    })

    it('should still reject with other callback errors', async () => {
      const { request, hasLock, scope } = setup(uniqueName())
      const gate = deferred()
      const held = request(() => gate.promise)
      await vi.waitFor(() => expect(hasLock.value).toBe(true))
      scope.stop()
      gate.reject(new Error('failed'))
      await expect(held).rejects.toThrow('failed')
    })

    it('should report a lock stolen after dispose', async () => {
      const name = uniqueName()
      const { request, hasLock, scope } = setup(name)
      const held = request(() => new Promise(() => {}))
      await vi.waitFor(() => expect(hasLock.value).toBe(true))
      scope.stop()
      await setup(name).request({ steal: true }, () => {})
      await expect(held).resolves.toEqual({ result: undefined, unlockReason: 'stolen' })
      expect(hasLock.value).toBe(false)
    })

    it('should reject new requests', async () => {
      const { request, scope } = setup(uniqueName())
      scope.stop()
      await expect(request(() => {})).rejects.toThrow('scope was already disposed')
    })
  })
})
