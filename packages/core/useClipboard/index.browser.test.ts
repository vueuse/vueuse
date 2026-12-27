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
    })

    it('should provide the fallback text when a modal dialog blocks textarea focus', async () => {
      const dialog = document.createElement('dialog')
      document.body.appendChild(dialog)
      const createCopyEvent = () => new ClipboardEvent('copy', {
        bubbles: true,
        cancelable: true,
        clipboardData: new DataTransfer(),
      })
      const event = createCopyEvent()
      const command = vi.spyOn(document, 'execCommand').mockImplementation(() => !dialog.dispatchEvent(event))

      try {
        dialog.showModal()
        const { copy } = useClipboard({ legacy: true, navigator: {} as Navigator })
        await copy('inside dialog')
        expect(event.clipboardData?.getData('text/plain')).toBe('inside dialog')

        const nextCopy = createCopyEvent()
        dialog.dispatchEvent(nextCopy)
        expect(nextCopy.defaultPrevented).toBe(false)
      }
      finally {
        command.mockRestore()
        dialog.close()
        dialog.remove()
      }
    })

    it.todo('should read from legacy clipboard')
  })

  describe('with permissions', () => {
    // todo: mock navigator permissions
    it.todo('should write to clipboard')

    it.todo('should read from clipboard')

    it.todo('should fall back to legacy clipboard if write fails')

    it.todo('should fall back to legacy clipboard if read fails')
  })
})
