import { beforeEach, describe, expect, it, vi } from 'vitest'
import { watch } from 'vue'
import { dispatchKeyboardEvent } from '../../.test'
import { useMagicKeys } from './index'

describe('useMagicKeys', () => {
  let target: HTMLInputElement

  beforeEach(() => {
    target = document.createElement('input')
  })

  it('single key', async () => {
    const { A } = useMagicKeys({ target })
    dispatchKeyboardEvent({ target, key: 'A' })
    expect(A.value).toBe(true)
  })

  it('multiple keys', async () => {
    const { Ctrl_Shift_Period } = useMagicKeys({ target })
    expect(Ctrl_Shift_Period.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'control', ctrlKey: true })
    expect(Ctrl_Shift_Period.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'shift', ctrlKey: true, shiftKey: true })
    expect(Ctrl_Shift_Period.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'Period', ctrlKey: true, shiftKey: true })
    expect(Ctrl_Shift_Period.value).toBe(true)
  })

  it('multiple keys(for MacOS meta won\'t trigger keyup)', async () => {
    const { command, a } = useMagicKeys({ target })
    expect(command.value).toBe(false)
    expect(a.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'a' })
    expect(a.value).toBe(true)

    dispatchKeyboardEvent({ target, key: 'Meta', metaKey: true })
    expect(command.value).toBe(true)

    dispatchKeyboardEvent({ target, eventType: 'keyup', key: 'Meta', metaKey: true })
    expect(command.value).toBe(false)
    expect(a.value).toBe(false)

    // #977
    // After solving the release Command, repeatedly pressing the Command will trigger repeatedly
    dispatchKeyboardEvent({ target, key: 'Meta', metaKey: true })
    expect(command.value).toBe(true)
    expect(a.value).toBe(false)
  })

  it('multiple keys(in a different order)', async () => {
    const { Ctrl_Shift_Period } = useMagicKeys({ target })
    expect(Ctrl_Shift_Period.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'shift', shiftKey: true })
    expect(Ctrl_Shift_Period.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'control', shiftKey: true, ctrlKey: true })
    expect(Ctrl_Shift_Period.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'Period', shiftKey: true, ctrlKey: true })
    expect(Ctrl_Shift_Period.value).toBe(true)
  })

  it('prevent incorrect clearing of other keys after releasing shift', async () => {
    const { v, u, e, shift } = useMagicKeys({ target })
    const allKeys = [v.value, u.value, e.value, shift.value]
    expect(allKeys.every(val => val === false)).toBe(true)

    dispatchKeyboardEvent({ target, key: 'v' })
    dispatchKeyboardEvent({ target, key: 'u' })
    dispatchKeyboardEvent({ target, key: 'shift', shiftKey: true })
    dispatchKeyboardEvent({ target, key: 'e', shiftKey: true })

    expect(v.value).toBe(true)
    expect(u.value).toBe(true)
    expect(shift.value).toBe(true)
    expect(e.value).toBe(true)

    // Clear key pressed after shift
    dispatchKeyboardEvent({ target, eventType: 'keyup', key: 'shift', shiftKey: true })
    expect(v.value).toBe(true)
    expect(u.value).toBe(true)
    expect(e.value).toBe(false)
    expect(shift.value).toBe(false)
  })

  it('prevent incorrect clearing of other keys after releasing alt', () => {
    // #5035
    const { current } = useMagicKeys({ target })

    dispatchKeyboardEvent({ target, key: 'v' })
    dispatchKeyboardEvent({ target, key: 'Alt', altKey: true })
    dispatchKeyboardEvent({ target, key: 'u', altKey: true })
    dispatchKeyboardEvent({ target, key: 'e', altKey: true })
    expect(current).toStrictEqual(new Set(['v', 'alt', 'u', 'e']))

    // Clear key pressed after alt
    dispatchKeyboardEvent({ target, key: 'Alt', altKey: true, eventType: 'keyup' })
    expect(current).toStrictEqual(new Set(['v']))
  })

  it('single separator characters as literal keys', () => {
    const keys = useMagicKeys({ target })
    const minus = keys['-']
    const plus = keys['+']
    const underscore = keys._

    dispatchKeyboardEvent({ target, key: '-' })
    expect(minus.value).toBe(true)
    expect(plus.value).toBe(false)
    expect(underscore.value).toBe(false)

    dispatchKeyboardEvent({ target, key: '+' })
    expect(plus.value).toBe(true)

    dispatchKeyboardEvent({ target, key: '_' })
    expect(underscore.value).toBe(true)

    dispatchKeyboardEvent({ target, eventType: 'keyup', key: '-' })
    expect(minus.value).toBe(false)
    expect(plus.value).toBe(true)
  })

  it('current return value', async () => {
    const { v, current } = useMagicKeys({ target })
    expect(v.value).toBe(false)
    dispatchKeyboardEvent({ target, key: 'v' })

    expect(v.value).toBe(true)
    expect(current.has('v')).toBe(true)
  })

  it('alias map option', async () => {
    const { ct } = useMagicKeys({ aliasMap: { ct: 'control' }, target })
    expect(ct.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'Control', ctrlKey: true })
    expect(ct.value).toBe(true)
  })

  it('use reactive mode', async () => {
    const keys = useMagicKeys({ target, reactive: true })
    expect(keys.a).toBe(false)
    dispatchKeyboardEvent({ target, key: 'a' })

    expect(keys.a).toBe(true)
    expect(keys.current.has('a')).toBe(true)
  })

  it('target blur', async () => {
    // #1350
    const { alt_tab } = useMagicKeys({ target })
    expect(alt_tab.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'Alt', altKey: true })
    dispatchKeyboardEvent({ target, key: 'Tab', altKey: true })
    expect(alt_tab.value).toBe(true)

    window.dispatchEvent(new Event('blur'))
    expect(alt_tab.value).toBe(false)
  })

  it('target focus', async () => {
    // #1350
    const { alt_tab } = useMagicKeys({ target })
    expect(alt_tab.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'Alt', altKey: true })
    dispatchKeyboardEvent({ target, key: 'Tab', altKey: true })
    expect(alt_tab.value).toBe(true)

    window.dispatchEvent(new Event('focus'))
    expect(alt_tab.value).toBe(false)
  })

  it('release modifiers whose keyup was missed', () => {
    // e.g. keyups swallowed by macOS Cmd+Shift+5
    const { meta, shift, ShiftLeft, ArrowRight, Shift_ArrowRight } = useMagicKeys({ target })

    dispatchKeyboardEvent({ target, key: 'Meta', code: 'MetaLeft', metaKey: true })
    dispatchKeyboardEvent({ target, key: 'Shift', code: 'ShiftLeft', metaKey: true, shiftKey: true })
    expect(meta.value).toBe(true)
    expect(shift.value).toBe(true)
    expect(ShiftLeft.value).toBe(true)

    dispatchKeyboardEvent({ target, key: 'ArrowRight', code: 'ArrowRight' })
    expect(meta.value).toBe(false)
    expect(shift.value).toBe(false)
    expect(ShiftLeft.value).toBe(false)
    expect(ArrowRight.value).toBe(true)
    expect(Shift_ArrowRight.value).toBe(false)
  })

  it('release modifiers released outside the target', () => {
    const { shift } = useMagicKeys({ target })

    dispatchKeyboardEvent({ target, key: 'Shift', shiftKey: true })
    // Released while focus was elsewhere
    dispatchKeyboardEvent({ target: document.body, eventType: 'keyup', key: 'Shift' })
    expect(shift.value).toBe(true)

    dispatchKeyboardEvent({ target, key: 'a' })
    expect(shift.value).toBe(false)
  })

  it('release missed modifiers before updating the pressed key', () => {
    const { shift_a } = useMagicKeys({ target })
    const onShiftA = vi.fn()
    watch(shift_a, onShiftA, { flush: 'sync' })

    dispatchKeyboardEvent({ target, key: 'Shift', shiftKey: true })
    // Shift's keyup was missed
    dispatchKeyboardEvent({ target, key: 'a' })
    expect(onShiftA).not.toHaveBeenCalled()
  })

  it('release keys pressed with a missed meta keyup', () => {
    const { current } = useMagicKeys({ target })

    dispatchKeyboardEvent({ target, key: 'Meta', metaKey: true })
    dispatchKeyboardEvent({ target, key: 'k', metaKey: true })
    // Keyups of k and Meta were missed
    dispatchKeyboardEvent({ target, key: 'a' })
    expect(current).toStrictEqual(new Set(['a']))
  })

  it('keep held modifiers when releasing a missed meta', () => {
    const { shift_a } = useMagicKeys({ target })
    expect(shift_a.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'Meta', metaKey: true })
    dispatchKeyboardEvent({ target, key: 'Shift', metaKey: true, shiftKey: true })
    // Meta's keyup was missed, Shift is still held
    dispatchKeyboardEvent({ target, key: 'a', shiftKey: true })
    expect(shift_a.value).toBe(true)
  })

  it('keep held modifiers when meta is released', () => {
    const { shift_a } = useMagicKeys({ target })
    expect(shift_a.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'Meta', metaKey: true })
    dispatchKeyboardEvent({ target, key: 'Shift', metaKey: true, shiftKey: true })
    dispatchKeyboardEvent({ target, eventType: 'keyup', key: 'Meta', shiftKey: true })
    dispatchKeyboardEvent({ target, key: 'a', shiftKey: true })
    expect(shift_a.value).toBe(true)
  })

  it('keep held modifiers when releasing a missed shift', () => {
    const { alt_a } = useMagicKeys({ target })
    expect(alt_a.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'Shift', shiftKey: true })
    dispatchKeyboardEvent({ target, key: 'Alt', shiftKey: true, altKey: true })
    // Shift's keyup was missed, Alt is still held
    dispatchKeyboardEvent({ target, key: 'a', altKey: true })
    expect(alt_a.value).toBe(true)
  })

  it('keep held modifiers when shift is released', () => {
    const { alt_a } = useMagicKeys({ target })
    expect(alt_a.value).toBe(false)

    dispatchKeyboardEvent({ target, key: 'Shift', shiftKey: true })
    dispatchKeyboardEvent({ target, key: 'Alt', shiftKey: true, altKey: true })
    dispatchKeyboardEvent({ target, eventType: 'keyup', key: 'Shift', altKey: true })
    dispatchKeyboardEvent({ target, key: 'a', altKey: true })
    expect(alt_a.value).toBe(true)
  })

  it('should handle empty or undefined key events without errors', async () => {
    const { a } = useMagicKeys({ target })

    // Test empty key
    expect(() => {
      target.dispatchEvent(new KeyboardEvent('keyup', {}))
    }).not.toThrow()

    // Test empty string key
    expect(() => {
      target.dispatchEvent(new KeyboardEvent('keyup', { key: '' }))
    }).not.toThrow()

    expect(a.value).toBe(false)
  })

  it('should be robust when key is explicitly undefined', () => {
    useMagicKeys({ target })

    const event = new KeyboardEvent('keyup', {})
    Object.defineProperty(event, 'key', { value: undefined })

    expect(() => {
      target.dispatchEvent(event)
    }).not.toThrow()
  })
})
