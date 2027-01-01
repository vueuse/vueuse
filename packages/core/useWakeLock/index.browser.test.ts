import type { UseWakeLockReturn, WakeLockSentinel } from '@vueuse/core'
import { flushPromises, mount } from '@vue/test-utils'
import { useWakeLock } from '@vueuse/core'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'

class MockWakeLockSentinel extends EventTarget implements WakeLockSentinel {
  type = 'screen' as const
  released = false
  release = vi.fn(async () => {
    this.released = true
  })
}

function createMockNavigator() {
  const sentinel = new MockWakeLockSentinel()
  const nativeRequest = vi.fn(async (): Promise<WakeLockSentinel> => sentinel)
  const mockNavigator = {
    wakeLock: {
      request: nativeRequest,
    },
  } as unknown as Navigator
  return { mockNavigator, sentinel, nativeRequest }
}

describe('useWakeLock Browser', () => {
  it('should automatically release wake lock when component unmounts', async () => {
    const { mockNavigator } = createMockNavigator()

    const TestComponent = defineComponent({
      setup() {
        const wakeLock = useWakeLock({ navigator: mockNavigator })
        wakeLock.request('screen')
        return { wakeLock }
      },
      template: '<div>Test</div>',
    })

    const wrapper = mount(TestComponent)
    await flushPromises()

    const { wakeLock } = wrapper.vm

    expect(wakeLock.sentinel.value).toBeDefined()

    wrapper.unmount()

    expect(wakeLock.sentinel.value).toBeNull()
  })

  it('should handle wake lock lifecycle correctly', async () => {
    const { mockNavigator } = createMockNavigator()

    const { request, release, sentinel } = useWakeLock({ navigator: mockNavigator })
    expect(sentinel.value).toBe(null)

    await request('screen')

    expect(sentinel.value).toBeDefined()
    expect(sentinel.value!.released).toBeFalsy()

    await release()

    expect(sentinel.value).toBeNull()
  })

  it.each(['request', 'forceRequest'] as const)('releases a late %s result after explicit release', async (method) => {
    const { mockNavigator, sentinel, nativeRequest } = createMockNavigator()
    const pending = Promise.withResolvers<WakeLockSentinel>()
    nativeRequest.mockReturnValueOnce(pending.promise)
    const wakeLock = useWakeLock({ navigator: mockNavigator })
    const acquisition = wakeLock[method]('screen')

    try {
      await flushPromises()
      expect(nativeRequest).toHaveBeenCalledExactlyOnceWith('screen')
      await wakeLock.release()
      pending.resolve(sentinel)
      await acquisition

      expect(sentinel.release).toHaveBeenCalledOnce()
      expect(sentinel.released).toBe(true)
      expect(wakeLock.sentinel.value).toBeNull()
      expect(wakeLock.isActive.value).toBe(false)
    }
    finally {
      pending.resolve(sentinel)
      await acquisition
      await wakeLock.release()
      await sentinel.release()
    }
  })

  it('releases an acquisition that settles after component unmount', async () => {
    const { mockNavigator, sentinel, nativeRequest } = createMockNavigator()
    const pending = Promise.withResolvers<WakeLockSentinel>()
    nativeRequest.mockReturnValueOnce(pending.promise)
    let wakeLock!: UseWakeLockReturn
    let acquisition!: Promise<void>
    const wrapper = mount(defineComponent({
      setup() {
        wakeLock = useWakeLock({ navigator: mockNavigator })
        acquisition = wakeLock.request('screen')
        return () => null
      },
    }))

    try {
      await flushPromises()
      expect(nativeRequest).toHaveBeenCalledOnce()
      wrapper.unmount()
      pending.resolve(sentinel)
      await acquisition

      expect(sentinel.release).toHaveBeenCalledOnce()
      expect(sentinel.released).toBe(true)
      expect(wakeLock.sentinel.value).toBeNull()
      expect(wakeLock.isActive.value).toBe(false)
    }
    finally {
      wrapper.unmount()
      pending.resolve(sentinel)
      await acquisition
      await wakeLock.release()
      await sentinel.release()
    }
  })

  it.each(['release', 'unmount'] as const)('does not acquire after %s while releasing the previous lock', async (cleanup) => {
    const { mockNavigator, sentinel, nativeRequest } = createMockNavigator()
    const releasing = Promise.withResolvers<void>()
    let wakeLock!: UseWakeLockReturn
    const wrapper = mount(defineComponent({
      setup() {
        wakeLock = useWakeLock({ navigator: mockNavigator })
        return () => null
      },
    }))
    let acquisition: Promise<void> | undefined

    try {
      await wakeLock.request('screen')
      sentinel.release.mockImplementationOnce(async () => {
        await releasing.promise
        sentinel.released = true
      })
      acquisition = wakeLock.forceRequest('screen')
      await flushPromises()
      expect(sentinel.release).toHaveBeenCalledOnce()

      if (cleanup === 'unmount')
        wrapper.unmount()
      else
        await wakeLock.release()

      releasing.resolve()
      await acquisition

      expect(nativeRequest).toHaveBeenCalledOnce()
      expect(sentinel.released).toBe(true)
      expect(wakeLock.sentinel.value).toBeNull()
    }
    finally {
      releasing.resolve()
      await acquisition
      wrapper.unmount()
      await wakeLock.release()
    }
  })

  it.each(['older', 'newer'] as const)('keeps only the latest overlapping request when %s settles first', async (first) => {
    const { mockNavigator, sentinel: olderSentinel, nativeRequest } = createMockNavigator()
    const newerSentinel = new MockWakeLockSentinel()
    const older = Promise.withResolvers<WakeLockSentinel>()
    const newer = Promise.withResolvers<WakeLockSentinel>()
    nativeRequest.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise)
    const wakeLock = useWakeLock({ navigator: mockNavigator })
    const olderAcquisition = wakeLock.request('screen')
    let newerAcquisition: Promise<void> | undefined

    try {
      await flushPromises()
      expect(nativeRequest).toHaveBeenCalledOnce()
      newerAcquisition = wakeLock.request('screen')
      await flushPromises()
      expect(nativeRequest).toHaveBeenCalledTimes(2)
      if (first === 'older') {
        older.resolve(olderSentinel)
        await olderAcquisition
        expect(olderSentinel.release).toHaveBeenCalledOnce()
        expect(wakeLock.sentinel.value).toBeNull()
        newer.resolve(newerSentinel)
        await newerAcquisition
      }
      else {
        newer.resolve(newerSentinel)
        await newerAcquisition
        expect(wakeLock.sentinel.value).toBe(newerSentinel)
        older.resolve(olderSentinel)
        await olderAcquisition
      }

      expect(olderSentinel.release).toHaveBeenCalledOnce()
      expect(olderSentinel.released).toBe(true)
      expect(wakeLock.sentinel.value).toBe(newerSentinel)
      expect(newerSentinel.release).not.toHaveBeenCalled()
      await wakeLock.release()
      expect(newerSentinel.release).toHaveBeenCalledOnce()
    }
    finally {
      older.resolve(olderSentinel)
      newer.resolve(newerSentinel)
      await Promise.all([olderAcquisition, newerAcquisition])
      await wakeLock.release()
      await olderSentinel.release()
      await newerSentinel.release()
    }
  })

  it('allows a new request after release without reviving the cancelled acquisition', async () => {
    const { mockNavigator, sentinel: olderSentinel, nativeRequest } = createMockNavigator()
    const newerSentinel = new MockWakeLockSentinel()
    const pending = Promise.withResolvers<WakeLockSentinel>()
    nativeRequest.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(newerSentinel)
    const wakeLock = useWakeLock({ navigator: mockNavigator })
    const acquisition = wakeLock.request('screen')

    try {
      await flushPromises()
      await wakeLock.release()
      await wakeLock.request('screen')
      expect(wakeLock.sentinel.value).toBe(newerSentinel)
      pending.resolve(olderSentinel)
      await acquisition

      expect(olderSentinel.release).toHaveBeenCalledOnce()
      expect(wakeLock.sentinel.value).toBe(newerSentinel)
      expect(wakeLock.isActive.value).toBe(true)
      expect(newerSentinel.release).not.toHaveBeenCalled()
    }
    finally {
      pending.resolve(olderSentinel)
      await acquisition
      await wakeLock.release()
      await olderSentinel.release()
      await newerSentinel.release()
    }
  })

  it('does not clear a new lock when releasing a cancelled result finishes', async () => {
    const { mockNavigator, sentinel: olderSentinel, nativeRequest } = createMockNavigator()
    const newerSentinel = new MockWakeLockSentinel()
    const pending = Promise.withResolvers<WakeLockSentinel>()
    const releasing = Promise.withResolvers<void>()
    olderSentinel.release.mockImplementationOnce(async () => {
      await releasing.promise
      olderSentinel.released = true
    })
    nativeRequest.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(newerSentinel)
    const wakeLock = useWakeLock({ navigator: mockNavigator })
    const acquisition = wakeLock.forceRequest('screen')

    try {
      await flushPromises()
      await wakeLock.release()
      pending.resolve(olderSentinel)
      await flushPromises()
      expect(olderSentinel.release).toHaveBeenCalledOnce()
      await wakeLock.request('screen')
      releasing.resolve()
      await acquisition

      expect(olderSentinel.released).toBe(true)
      expect(wakeLock.sentinel.value).toBe(newerSentinel)
      expect(newerSentinel.release).not.toHaveBeenCalled()
    }
    finally {
      pending.resolve(olderSentinel)
      releasing.resolve()
      await acquisition
      await wakeLock.release()
      await olderSentinel.release()
      await newerSentinel.release()
    }
  })

  it('releases an acquired lock only once across repeated release calls', async () => {
    const { mockNavigator, sentinel } = createMockNavigator()
    const wakeLock = useWakeLock({ navigator: mockNavigator })
    try {
      await wakeLock.request('screen')
      await Promise.all([wakeLock.release(), wakeLock.release()])
      expect(sentinel.release).toHaveBeenCalledOnce()
      expect(wakeLock.sentinel.value).toBeNull()
    }
    finally {
      await wakeLock.release()
    }
  })

  it.each(['request', 'forceRequest'] as const)('propagates native %s rejection', async (method) => {
    const { mockNavigator, nativeRequest } = createMockNavigator()
    const error = new Error('Wake lock denied')
    nativeRequest.mockRejectedValueOnce(error)
    const wakeLock = useWakeLock({ navigator: mockNavigator })
    try {
      await expect(wakeLock[method]('screen')).rejects.toBe(error)
      expect(wakeLock.sentinel.value).toBeNull()
    }
    finally {
      await wakeLock.release()
    }
  })

  it('propagates errors when releasing a late acquisition', async () => {
    const { mockNavigator, sentinel, nativeRequest } = createMockNavigator()
    const pending = Promise.withResolvers<WakeLockSentinel>()
    const error = new Error('Release failed')
    nativeRequest.mockReturnValueOnce(pending.promise)
    sentinel.release.mockRejectedValueOnce(error)
    const wakeLock = useWakeLock({ navigator: mockNavigator })
    const acquisition = wakeLock.request('screen')
    const outcome = acquisition.catch(reason => reason)

    try {
      await flushPromises()
      await wakeLock.release()
      pending.resolve(sentinel)
      expect(await outcome).toBe(error)
      expect(sentinel.release).toHaveBeenCalledOnce()
      expect(wakeLock.sentinel.value).toBeNull()
    }
    finally {
      pending.resolve(sentinel)
      await outcome
      await Promise.allSettled([sentinel.release(), wakeLock.release()])
    }
  })

  it.each(['release', 'unmount'] as const)('retries a rejected previous release on %s', async (cleanup) => {
    const { mockNavigator, sentinel, nativeRequest } = createMockNavigator()
    const error = new Error('Previous release failed')
    let wakeLock!: UseWakeLockReturn
    const wrapper = mount(defineComponent({
      setup() {
        wakeLock = useWakeLock({ navigator: mockNavigator })
        return () => null
      },
    }))

    try {
      await wakeLock.request('screen')
      sentinel.release.mockRejectedValueOnce(error)
      await expect(wakeLock.forceRequest('screen')).rejects.toBe(error)
      expect(sentinel.released).toBe(false)
      expect(nativeRequest).toHaveBeenCalledOnce()

      if (cleanup === 'unmount') {
        wrapper.unmount()
        await flushPromises()
      }
      else {
        await wakeLock.release()
      }

      expect(sentinel.released).toBe(true)
      expect(sentinel.release).toHaveBeenCalledTimes(2)
      expect(wakeLock.sentinel.value).toBeNull()
      expect(nativeRequest).toHaveBeenCalledOnce()
    }
    finally {
      wrapper.unmount()
      await wakeLock.release()
      await sentinel.release()
    }
  })

  it('propagates public release errors and retries once across concurrent cleanup calls', async () => {
    const { mockNavigator, sentinel, nativeRequest } = createMockNavigator()
    const error = new Error('Public release failed')
    const wakeLock = useWakeLock({ navigator: mockNavigator })

    try {
      await wakeLock.request('screen')
      sentinel.release.mockRejectedValueOnce(error)
      await expect(wakeLock.release()).rejects.toBe(error)
      expect(sentinel.released).toBe(false)
      expect(sentinel.release).toHaveBeenCalledOnce()

      await Promise.all([wakeLock.release(), wakeLock.release()])
      expect(sentinel.released).toBe(true)
      expect(sentinel.release).toHaveBeenCalledTimes(2)
      expect(wakeLock.sentinel.value).toBeNull()
      expect(nativeRequest).toHaveBeenCalledOnce()
    }
    finally {
      await wakeLock.release()
      await sentinel.release()
    }
  })

  it('retains multiple failed old releases without disturbing a newer lock', async () => {
    const { mockNavigator, sentinel: first, nativeRequest } = createMockNavigator()
    const second = new MockWakeLockSentinel()
    const current = new MockWakeLockSentinel()
    const releases = [Promise.withResolvers<void>(), Promise.withResolvers<void>()]
    const errors = [new Error('First release failed'), new Error('Second release failed')]
    const wakeLock = useWakeLock({ navigator: mockNavigator })
    nativeRequest.mockResolvedValueOnce(first).mockResolvedValueOnce(second).mockResolvedValueOnce(current)
    first.release.mockReturnValueOnce(releases[0].promise)
    second.release.mockReturnValueOnce(releases[1].promise)
    const outcomes: Promise<unknown>[] = []

    try {
      await wakeLock.request('screen')
      await flushPromises()
      outcomes.push(wakeLock.forceRequest('screen').catch(error => error))
      await flushPromises()
      await wakeLock.request('screen')
      await flushPromises()
      outcomes.push(wakeLock.forceRequest('screen').catch(error => error))
      await flushPromises()
      await wakeLock.request('screen')
      await flushPromises()

      releases.forEach((gate, i) => gate.reject(errors[i]))
      expect(await Promise.all(outcomes)).toEqual(errors)
      first.dispatchEvent(new Event('release'))
      second.dispatchEvent(new Event('release'))
      await flushPromises()

      expect(wakeLock.sentinel.value).toBe(current)
      expect(wakeLock.isActive.value).toBe(true)
      expect(current.release).not.toHaveBeenCalled()
      expect(first.release).toHaveBeenCalledOnce()
      expect(second.release).toHaveBeenCalledOnce()
      expect(nativeRequest).toHaveBeenCalledTimes(3)

      await wakeLock.release()
      expect(first.released).toBe(true)
      expect(second.released).toBe(true)
      expect(first.release).toHaveBeenCalledTimes(2)
      expect(second.release).toHaveBeenCalledTimes(2)
      expect(current.release).toHaveBeenCalledOnce()
      expect(wakeLock.sentinel.value).toBeNull()
    }
    finally {
      releases.forEach(gate => gate.resolve())
      await Promise.all(outcomes)
      await wakeLock.release()
      await Promise.all([first.release(), second.release(), current.release()])
    }
  })

  it('retains a rejected late cleanup alongside a newer active lock', async () => {
    const { mockNavigator, sentinel: old, nativeRequest } = createMockNavigator()
    const current = new MockWakeLockSentinel()
    const pending = Promise.withResolvers<WakeLockSentinel>()
    const error = new Error('Late cleanup failed')
    const wakeLock = useWakeLock({ navigator: mockNavigator })
    nativeRequest.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(current)
    old.release.mockRejectedValueOnce(error)
    const acquisition = wakeLock.request('screen')
    const outcome = acquisition.catch(reason => reason)

    try {
      await flushPromises()
      await wakeLock.release()
      await wakeLock.request('screen')
      pending.resolve(old)
      expect(await outcome).toBe(error)
      expect(wakeLock.sentinel.value).toBe(current)
      expect(current.release).not.toHaveBeenCalled()
      expect(old.released).toBe(false)
      expect(old.release).toHaveBeenCalledOnce()
      expect(nativeRequest).toHaveBeenCalledTimes(2)

      await wakeLock.release()
      expect(old.released).toBe(true)
      expect(old.release).toHaveBeenCalledTimes(2)
      expect(current.release).toHaveBeenCalledOnce()
      expect(wakeLock.sentinel.value).toBeNull()
    }
    finally {
      pending.resolve(old)
      await outcome
      await wakeLock.release()
      await Promise.all([old.release(), current.release()])
    }
  })
})
