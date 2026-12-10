import { describe, expect, it } from 'vitest'
import { ref as deepRef } from 'vue'
import { useCycleList } from './index'

describe('useCycleList with a null entry', () => {
  it('starts on a null initial value', () => {
    const { state, index } = useCycleList(['light', null, 'dark'], { initialValue: null })

    expect(state.value).toBeNull()
    expect(index.value).toBe(1)
  })

  it('starts on a null initial value given as a ref', () => {
    const { state, index } = useCycleList(['light', null, 'dark'], { initialValue: deepRef(null) })

    expect(state.value).toBeNull()
    expect(index.value).toBe(1)
  })

  it('starts on a null first item when no initial value is given', () => {
    const { state, index } = useCycleList([null, 'dark'])

    expect(state.value).toBeNull()
    expect(index.value).toBe(0)
  })

  it('still falls back to the first item for an undefined initial value', () => {
    const { state } = useCycleList(['light', 'dark'], { initialValue: undefined })

    expect(state.value).toBe('light')
  })
})
