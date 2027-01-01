import { describe, expect, it, vi } from 'vitest'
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

  it('should accept null as the initial value', () => {
    const list = ['light', null, 'dark']

    const { state, index, next } = useCycleList(list, { initialValue: null })

    expect(state.value).toBe(null)
    expect(index.value).toBe(1)

    next()

    expect(state.value).toBe('dark')
    expect(index.value).toBe(2)
  })

  it('should accept a ref of null as the initial value', () => {
    const list = ['light', null, 'dark']

    const { state, index, next } = useCycleList(list, { initialValue: deepRef(null) })

    expect(state.value).toBe(null)
    expect(index.value).toBe(1)

    next()

    expect(state.value).toBe('dark')
    expect(index.value).toBe(2)
  })

  it.each([undefined, deepRef(undefined)])('should start on the first item when the initial value is %o', (initialValue) => {
    const list = ['light', undefined, 'dark']

    const { state, index, next } = useCycleList(list, { initialValue })

    expect(state.value).toBe('light')
    expect(index.value).toBe(0)
    expect(next()).toBeUndefined()
    expect(index.value).toBe(1)
    expect(next()).toBe('dark')
    expect(index.value).toBe(2)
  })

  it('should start on a null first item', () => {
    const { state, index } = useCycleList([null, 'light', 'dark'])

    expect(state.value).toBe(null)
    expect(index.value).toBe(0)
  })

  it('selects explicit and fallback function values without calling them', () => {
    const first = vi.fn()
    const second = vi.fn()
    const list = [first, undefined, second]

    const explicit = useCycleList(list, { initialValue: second })
    const fallback = useCycleList(list, { initialValue: deepRef(undefined) })

    expect(first).not.toHaveBeenCalled()
    expect(second).not.toHaveBeenCalled()
    expect(explicit.state.value).toBe(second)
    expect(explicit.index.value).toBe(2)
    expect(fallback.state.value).toBe(first)
    expect(fallback.index.value).toBe(0)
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
