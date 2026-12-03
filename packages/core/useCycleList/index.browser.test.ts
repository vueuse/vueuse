import { describe, expect, it } from 'vitest'
import { ref as deepRef } from 'vue'
import { useCycleList } from './index'

describe('useCycleList', () => {
  it('should work with array', () => {
    const { state, next, prev, index } = useCycleList(['foo', 'bar', 'fooBar'])

    expect(state.value).toBe('foo')
    expect(index.value).toBe(0)

    next()

    expect(state.value).toBe('bar')
    expect(index.value).toBe(1)

    prev()

    expect(state.value).toBe('foo')
    expect(index.value).toBe(0)

    index.value = 2

    expect(state.value).toBe('fooBar')
    expect(index.value).toBe(2)

    state.value = 'foo'

    expect(state.value).toBe('foo')
    expect(index.value).toBe(0)
  })

  it('should work with ref', () => {
    const list = deepRef(['foo', 'bar', 'fooBar'])

    const { state, next, prev, index, go } = useCycleList(list)

    expect(state.value).toBe('foo')
    expect(index.value).toBe(0)

    next()

    expect(state.value).toBe('bar')
    expect(index.value).toBe(1)

    prev()

    expect(state.value).toBe('foo')
    expect(index.value).toBe(0)

    index.value = 2

    expect(state.value).toBe('fooBar')
    expect(index.value).toBe(2)

    state.value = 'foo'

    expect(state.value).toBe('foo')
    expect(index.value).toBe(0)

    go(1)

    expect(state.value).toBe('bar')
    expect(index.value).toBe(1)

    go(-1)

    expect(state.value).toBe('fooBar')
    expect(index.value).toBe(2)
  })

  it('should work with `null` as the initial value', () => {
    const { state, index } = useCycleList(['light', null, 'dark'], {
      initialValue: null,
    })

    expect(state.value).toBeNull()
    expect(index.value).toBe(1)
  })

  it('should work with a ref holding `null` as the initial value', () => {
    const initialValue = deepRef<string | null>(null)

    const { state, index } = useCycleList(['light', null, 'dark'], {
      initialValue,
    })

    expect(state.value).toBeNull()
    expect(index.value).toBe(1)
  })

  describe('when list empty', () => {
    it('returns the correctly data', () => {
      const list = deepRef(['foo', 'bar', 'fooBar'])

      const { state, index } = useCycleList(list)

      list.value = []
      index.value = 2

      expect(state.value).toBeUndefined()
      expect(index.value).toBe(0)
    })
  })
})
