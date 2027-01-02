import type { VueWrapper } from '@vue/test-utils'
import type { OnKeyStrokeOptions } from './index'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, effectScope, nextTick } from 'vue'
import { vOnKeyStroke, vOnKeyStrokeVapor } from './directive'

const App = defineComponent({
  props: {
    onUpdate: {
      type: Function,
      required: true,
    },
    options: {
      type: Object,
      required: false,
    },
  },

  template: `<template>
  <div v-if="options" v-on-key-stroke="[onUpdate, options]">Hello world!</div>
  <div v-else v-on-key-stroke="onUpdate">Hello world!</div>
  </template>
  `,
})

describe('vOnKeyStroke', () => {
  let onUpdate = vi.fn()
  let wrapper: VueWrapper<any>

  describe('given no options', () => {
    beforeEach(() => {
      onUpdate = vi.fn()
      wrapper = mount(App, {
        props: {
          onUpdate,
        },
        global: {
          directives: {
            'on-key-stroke': vOnKeyStroke,
          },
        },
      })
    })

    it('should be defined', () => {
      expect(wrapper).toBeDefined()
    })

    it('should clear directive when component is unmounted', async () => {
      const element = wrapper.element.querySelector('div')!
      element.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
      await nextTick()
      expect(onUpdate).toBeCalledTimes(1)
      wrapper.unmount()
      onUpdate.mockClear()
      await nextTick()

      element.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
      await nextTick()

      expect(onUpdate).toBeCalledTimes(0)
    })
  })

  describe('given options', () => {
    beforeEach(() => {
      onUpdate = vi.fn()
      const options: OnKeyStrokeOptions = {
        passive: false,
      }
      wrapper = mount(App, {
        props: {
          onUpdate,
          options,
        },
        global: {
          directives: {
            'on-key-stroke': vOnKeyStroke,
          },
        },
      })
    })

    it('should be defined', () => {
      expect(wrapper).toBeDefined()
    })

    it('should clear directive when component is unmounted', async () => {
      const element = wrapper.element.querySelector('div')!
      element.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
      await nextTick()
      expect(onUpdate).toBeCalledTimes(1)
      wrapper.unmount()
      onUpdate.mockClear()
      await nextTick()

      element.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
      await nextTick()

      expect(onUpdate).toBeCalledTimes(0)
    })
  })
})

describe('vOnKeyStrokeVapor', () => {
  it('should filter keys by the Vapor argument and dispose with the component scope', async () => {
    const onUpdate = vi.fn()
    const element = document.createElement('div')
    const scope = effectScope()

    scope.run(() => {
      vOnKeyStrokeVapor(element, () => onUpdate, () => 'a')
    })
    await nextTick()

    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' }))
    expect(onUpdate).not.toHaveBeenCalled()

    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    await nextTick()
    expect(onUpdate).toHaveBeenCalledOnce()

    scope.stop()
    onUpdate.mockClear()
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    await nextTick()
    expect(onUpdate).not.toHaveBeenCalled()
  })
})
