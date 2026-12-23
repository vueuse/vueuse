import { useClipboard, usePermission } from '@vueuse/core'
import { describe, expect, it, vi } from 'vitest'

describe('useClipboard', () => {
  it('should be be supported', () => {
    const { isSupported } = useClipboard()
    expect(isSupported.value).toBe(true)
  })

  describe('without permissions', () => {
    it('should write to legacy clipboard', async () => {
      const writePermission = usePermission('clipboard-write')
      expect(writePermission.value).toBe(undefined) // currently no permissions testing legacy fallback
      const { text, copy, copied } = useClipboard()
      expect(text.value).toBe('')
      expect(copied.value).toBe(false)
      await copy('hello')
      expect(text.value).toBe('hello')
      expect(copied.value).toBe(true)
    })

    it('should copy text from async function', async () => {
      const { text, copy, copied, copyPending } = useClipboard()
      expect(text.value).toBe('')
      expect(copied.value).toBe(false)

      const promise = copy(async () => 'async text')
      expect(copyPending.value).toBe(true)

      await promise

      expect(text.value).toBe('async text')
      expect(copied.value).toBe(true)
      expect(copyPending.value).toBe(false)
    })

    it('should reset copyPending when async source rejects', async () => {
      const { copy, copied, copyPending } = useClipboard()
      expect(copyPending.value).toBe(false)

      const promise = copy(async () => {
        throw new Error('failed to generate share link')
      })
      expect(copyPending.value).toBe(true)

      await expect(promise).rejects.toThrow('failed to generate share link')
      expect(copyPending.value).toBe(false)
      expect(copied.value).toBe(false)
    })

    it('should keep copyPending true while a newer overlapping async copy is still pending', async () => {
      let resolveFirst!: (val: string) => void
      let resolveSecond!: (val: string) => void
      const { copy, text, copyPending } = useClipboard()

      const first = copy(() => new Promise<string>((r) => {
        resolveFirst = r
      }))
      const second = copy(() => new Promise<string>((r) => {
        resolveSecond = r
      }))
      expect(copyPending.value).toBe(true)

      resolveFirst('stale')
      await first
      expect(copyPending.value).toBe(true)

      resolveSecond('fresh')
      await second
      expect(copyPending.value).toBe(false)
      expect(text.value).toBe('fresh')
    })

    it('should not mark copied when legacy async source resolves to nullish', async () => {
      const { copy, text, copied, copyPending } = useClipboard()
      const execCommandSpy = vi.spyOn(document, 'execCommand')
      try {
        await copy(async () => undefined)
        expect(execCommandSpy).not.toHaveBeenCalled()
        expect(text.value).toBe('')
        expect(copied.value).toBe(false)
        expect(copyPending.value).toBe(false)

        await copy(async () => null as unknown as string)
        expect(execCommandSpy).not.toHaveBeenCalled()
        expect(text.value).toBe('')
        expect(copied.value).toBe(false)
        expect(copyPending.value).toBe(false)
      }
      finally {
        execCommandSpy.mockRestore()
      }
    })

    it.todo('should read from legacy clipboard')
  })

  describe('with permissions', () => {
    it('should skip legacy fallback when a superseded clipboard.write rejects', async () => {
      let rejectFirst!: (reason?: unknown) => void
      const write = vi.fn<Clipboard['write']>()
        .mockImplementationOnce(() => new Promise<void>((_, reject) => {
          rejectFirst = reject
        }))
        .mockResolvedValueOnce()

      const customNavigator = {
        clipboard: {
          write,
          readText: vi.fn(),
        },
      } as unknown as Navigator

      const writePermission = usePermission('clipboard-write')
      const { copy, text, copied, copyPending } = useClipboard({ navigator: customNavigator })
      await vi.waitFor(() => {
        expect(writePermission.value).toBeDefined()
      })
      await Promise.resolve()

      const execCommandSpy = vi.spyOn(document, 'execCommand')
      try {
        const first = copy('stale')
        const second = copy('fresh')
        await second

        expect(write).toHaveBeenCalledTimes(2)
        expect(text.value).toBe('fresh')
        expect(copied.value).toBe(true)
        expect(copyPending.value).toBe(false)

        rejectFirst(new Error('clipboard write failed'))
        await first

        expect(text.value).toBe('fresh')
        expect(execCommandSpy).not.toHaveBeenCalled()
      }
      finally {
        execCommandSpy.mockRestore()
      }
    })

    it('should not re-invoke a superseded async source when clipboard.write rejects', async () => {
      let rejectFirst!: (reason?: unknown) => void
      const write = vi.fn<Clipboard['write']>()
        .mockImplementationOnce(() => new Promise<void>((_, reject) => {
          rejectFirst = reject
        }))
        .mockResolvedValueOnce()

      const customNavigator = {
        clipboard: {
          write,
          readText: vi.fn(),
        },
      } as unknown as Navigator

      const writePermission = usePermission('clipboard-write')
      const { copy, text, copyPending } = useClipboard({ navigator: customNavigator })
      await vi.waitFor(() => {
        expect(writePermission.value).toBeDefined()
      })
      await Promise.resolve()

      const staleSource = vi.fn(async () => 'stale')
      const first = copy(staleSource)
      const second = copy('fresh')
      await second

      expect(write).toHaveBeenCalledTimes(2)
      expect(staleSource).toHaveBeenCalledTimes(1)
      expect(text.value).toBe('fresh')

      rejectFirst(new Error('clipboard write failed'))
      await first

      expect(staleSource).toHaveBeenCalledTimes(1)
      expect(text.value).toBe('fresh')
      expect(copyPending.value).toBe(false)
    })

    it('should not overwrite text when a superseded async source resolves late', async () => {
      let resolveFirst!: (val: string) => void
      const write = vi.fn<Clipboard['write']>(async (items) => {
        await items[0].getType('text/plain')
      })

      const customNavigator = {
        clipboard: {
          write,
          readText: vi.fn(),
        },
      } as unknown as Navigator

      const writePermission = usePermission('clipboard-write')
      const { copy, text, copyPending } = useClipboard({ navigator: customNavigator })
      await vi.waitFor(() => {
        expect(writePermission.value).toBeDefined()
      })
      await Promise.resolve()

      const first = copy(() => new Promise<string>((r) => {
        resolveFirst = r
      }))
      const second = copy('fresh')
      await second
      expect(write).toHaveBeenCalledTimes(2)
      expect(text.value).toBe('fresh')

      resolveFirst('stale')
      await first
      expect(text.value).toBe('fresh')
      expect(copyPending.value).toBe(false)
    })

    // todo: mock navigator permissions
    it.todo('should write to clipboard')

    it.todo('should read from clipboard')

    it.todo('should fall back to legacy clipboard if write fails')

    it.todo('should fall back to legacy clipboard if read fails')
  })
})
