import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref as deepRef, defineComponent, effectScope, useTemplateRef } from 'vue'
import { useInfiniteScroll } from './index'

describe('useInfiniteScroll', () => {
  enableAutoUnmount(afterEach)

  it('should be defined', () => {
    expect(useInfiniteScroll).toBeDefined()
  })

  it('basic usage', async () => {
    const handlerSpy = vi.fn()
    const wrapper = mount(defineComponent({
      template: `
        <div ref="el" style="height: 50px; overflow: auto;">
          <div style="height: 100px;"></div>
          <div v-for="i in data" style="height: 100px;">
            {{ i }}
          </div>
        </div>
      `,
      setup() {
        const data = deepRef<number[]>([])
        const el = useTemplateRef<HTMLElement>('el')

        handlerSpy.mockImplementation(() => data.value.push(1))
        const { isLoading } = useInfiniteScroll(el, handlerSpy)

        return { data, el, isLoading }
      },
    }), { attachTo: document.body })

    const vm = wrapper.vm

    expect(vm.el!.scrollHeight).toBe(100)
    await flushPromises()
    expect(handlerSpy).not.toBeCalled()

    vm.el!.scrollTo({ top: 20 })
    await flushPromises()
    expect(handlerSpy).not.toBeCalled()

    vm.el!.scrollTo({ top: 50 })
    await vi.waitFor(() => {
      expect(handlerSpy).toHaveBeenCalled()
    })

    await flushPromises()
    expect(vm.el!.scrollHeight).toBe(200)

    await vi.waitFor(() => {
      expect(vm.isLoading).toBe(false)
    })
  })

  it('should not call loadMore when canLoadMore returns false', async () => {
    const handlerSpy = vi.fn()
    const canLoadMoreSpy = vi.fn(() => false)
    mount(defineComponent({
      template: `
        <div ref="el" style="height: 50px; overflow: auto;">
          <div style="height: 50px;"></div>
        </div>
      `,
      setup() {
        const el = useTemplateRef<HTMLElement>('el')
        useInfiniteScroll(el, handlerSpy, {
          canLoadMore: canLoadMoreSpy,
        })
      },
    }), { attachTo: document.body })

    await flushPromises()
    expect(canLoadMoreSpy).toHaveBeenCalledOnce()
    expect(handlerSpy).not.toBeCalled()
  })

  it('should not load more after the scope is disposed during a load', async () => {
    const el = document.createElement('div')
    document.body.appendChild(el)

    let resolveLoad!: () => void
    const handlerSpy = vi.fn(() => new Promise<void>((resolve) => {
      resolveLoad = resolve
    }))
    const scope = effectScope()
    const { isLoading } = scope.run(() => useInfiniteScroll(el, handlerSpy))!

    await vi.waitFor(() => {
      expect(handlerSpy).toHaveBeenCalledOnce()
    })

    scope.stop()
    el.remove()
    resolveLoad()

    await new Promise(resolve => setTimeout(resolve, 600))
    expect(handlerSpy).toHaveBeenCalledOnce()
    expect(isLoading.value).toBe(false)
  })
})
