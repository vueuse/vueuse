import { describe, expect, it } from 'vitest'
import { useWebLock } from './index'

// The behavior with a real LockManager is covered in index.browser.test.ts
describe('useWebLock', () => {
  it('should not be supported without the Web Locks API', async () => {
    const { isSupported, hasLock, request } = useWebLock('lock', { navigator: {} as Navigator })
    expect(isSupported.value).toBe(false)
    expect(hasLock.value).toBe(false)
    await expect(request(() => true)).rejects.toThrow('Web Locks API is not supported')
  })

  it('should be supported when navigator.locks exists', () => {
    const { isSupported } = useWebLock('lock', { navigator: { locks: {} } as Navigator })
    expect(isSupported.value).toBe(true)
  })
})
