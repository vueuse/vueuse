import type { IpcRenderer } from 'electron'
import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { useIpcRenderer } from './index'

describe('useIpcRenderer', () => {
  it('should forward events and arguments to a listener registered with addListener', () => {
    const renderer = new EventEmitter() as IpcRenderer
    const { addListener } = useIpcRenderer(renderer)
    const listener = vi.fn()
    const event = { sender: renderer }

    expect(addListener('message', listener)).toBe(renderer)
    renderer.emit('message', event, 'hello', 1)
    renderer.emit('message', event, 'world', 2)

    expect(listener).toHaveBeenNthCalledWith(1, event, 'hello', 1)
    expect(listener).toHaveBeenNthCalledWith(2, event, 'world', 2)
  })

  it('should remove only the specified listener from the given channel with off', () => {
    const renderer = new EventEmitter() as IpcRenderer
    const { off } = useIpcRenderer(renderer)
    const listener = vi.fn()
    const otherListener = vi.fn()
    renderer.on('message', listener)
    renderer.on('message', otherListener)
    renderer.on('other', listener)

    expect(off('message', listener)).toBe(renderer)
    renderer.emit('message')
    expect(listener).not.toHaveBeenCalled()
    expect(otherListener).toHaveBeenCalledOnce()

    renderer.emit('other')
    expect(listener).toHaveBeenCalledOnce()
  })
})
