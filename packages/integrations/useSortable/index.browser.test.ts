import { mount } from '@vue/test-utils'
import { unrefElement } from '@vueuse/core'
import Sortable from 'sortablejs'
import { describe, expect, it } from 'vitest'
import { defineComponent, nextTick, shallowRef, useTemplateRef } from 'vue'
import { moveArrayElement, useSortable } from './index'

describe('useSortable', () => {
  it('should initialize Sortable', () => {
    const wrapper = mount(defineComponent({
      template: '<div ref="el"></div>',
      setup() {
        const el = useTemplateRef<HTMLElement>('el')
        const list = shallowRef<string[]>([])
        const result = useSortable(el, list, {
        })

        return { ...result, el }
      },
    }))
    const vm = wrapper.vm
    try {
      const sortable = Sortable.get(vm.el!)
      expect(sortable).toBeDefined()
    }
    finally {
      wrapper.unmount()
    }
  })

  it('should accept selectors as el', () => {
    const wrapper = mount(defineComponent({
      template: '<div ref="el" id="el"></div>',
      setup() {
        const el = useTemplateRef<HTMLElement>('el')
        const list = shallowRef<string[]>([])
        const result = useSortable('#el', list, {
        })

        return { ...result, el }
      },
    }), {
      attachTo: document.body,
    })
    const vm = wrapper.vm
    try {
      const sortable = Sortable.get(vm.el!)
      expect(sortable).toBeDefined()
    }
    finally {
      wrapper.unmount()
    }
  })

  describe('stop', () => {
    it('should destroy instance', () => {
      const wrapper = mount(defineComponent({
        template: '<div ref="el"></div>',
        setup() {
          const el = useTemplateRef<HTMLElement>('el')
          const list = shallowRef<string[]>([])
          const result = useSortable(el, list, {
          })

          return { ...result, el }
        },
      }))
      const vm = wrapper.vm
      try {
        const sortable = Sortable.get(vm.el!)
        expect(sortable).toBeDefined()
        vm.stop()
        expect(Sortable.get(vm.el!)).toEqual(null)
      }
      finally {
        wrapper.unmount()
      }
    })
  })

  describe('start', () => {
    it('can recreate sortable after being stopped', () => {
      const wrapper = mount(defineComponent({
        template: '<div ref="el"></div>',
        setup() {
          const el = useTemplateRef<HTMLElement>('el')
          const list = shallowRef<string[]>([])
          const result = useSortable(el, list, {
          })

          return { ...result, el }
        },
      }))
      const vm = wrapper.vm
      try {
        const sortable = Sortable.get(vm.el!)
        expect(sortable).toBeDefined()
        vm.stop()
        expect(Sortable.get(vm.el!)).toEqual(null)
        vm.start()
        expect(Sortable.get(vm.el!)).toBeDefined()
      }
      finally {
        wrapper.unmount()
      }
    })
  })

  describe('option', () => {
    it('should set option in sortable', () => {
      const wrapper = mount(defineComponent({
        template: '<div ref="el"></div>',
        setup() {
          const el = useTemplateRef<HTMLElement>('el')
          const list = shallowRef<string[]>([])
          const result = useSortable(el, list, {
          })

          return { ...result, el }
        },
      }))
      const vm = wrapper.vm
      try {
        const sortable = Sortable.get(vm.el!)
        expect(sortable?.option('disabled')).toEqual(false)
        vm.option('disabled', true)
        expect(sortable?.option('disabled')).toEqual(true)
      }
      finally {
        wrapper.unmount()
      }
    })

    it('should get option in sortable', () => {
      const wrapper = mount(defineComponent({
        template: '<div ref="el"></div>',
        setup() {
          const el = useTemplateRef<HTMLElement>('el')
          const list = shallowRef<string[]>([])
          const result = useSortable(el, list, {
          })

          return { ...result, el }
        },
      }))
      const vm = wrapper.vm
      try {
        expect(vm.option('disabled')).toEqual(false)
      }
      finally {
        wrapper.unmount()
      }
    })
  })

  it('accepts component refs', () => {
    const SubComponent = defineComponent({
      template: '<p>foo</p>',
    })
    const wrapper = mount(defineComponent({
      components: { SubComponent },
      template: '<SubComponent ref="el"></SubComponent>',
      setup() {
        const el = useTemplateRef<InstanceType<typeof SubComponent>>('el')
        const list = shallowRef<string[]>([])
        const result = useSortable(el, list, {
        })

        return { ...result, el }
      },
    }))
    const vm = wrapper.vm
    try {
      const el = unrefElement(vm.el) as HTMLElement
      const sortable = Sortable.get(el)
      expect(sortable).toBeDefined()
    }
    finally {
      wrapper.unmount()
    }
  })

  describe('watchElement', () => {
    it('should auto-reinitialize when element changes with watchElement: true', async () => {
      const wrapper = mount(defineComponent({
        template: '<div v-if="show" ref="el"></div>',
        setup() {
          const el = useTemplateRef<HTMLElement>('el')
          const show = shallowRef(true)
          const list = shallowRef<string[]>([])
          const result = useSortable(el, list, {
            watchElement: true,
          })

          return { ...result, el, show }
        },
      }))
      const vm = wrapper.vm
      try {
        await wrapper.vm.$nextTick()

        expect(vm.el).toBeDefined()
        let sortable = Sortable.get(vm.el!)
        expect(sortable).toBeDefined()

        vm.show = false
        await wrapper.vm.$nextTick()
        expect(vm.el).toBeNull()

        vm.show = true
        await wrapper.vm.$nextTick()
        await wrapper.vm.$nextTick()
        expect(vm.el).toBeDefined()

        // Should be automatically reinitialized
        sortable = Sortable.get(vm.el!)
        expect(sortable).toBeDefined()
      }
      finally {
        wrapper.unmount()
      }
    })

    it('should NOT auto-reinitialize when element changes with watchElement: false', async () => {
      const wrapper = mount(defineComponent({
        template: '<div v-if="show" ref="el"></div>',
        setup() {
          const el = useTemplateRef<HTMLElement>('el')
          const show = shallowRef(true)
          const list = shallowRef<string[]>([])
          const result = useSortable(el, list, {
            watchElement: false,
          })

          return { ...result, el, show }
        },
      }))
      const vm = wrapper.vm
      try {
        expect(vm.el).toBeDefined()
        const firstElement = vm.el!
        let sortable = Sortable.get(firstElement)
        expect(sortable).toBeDefined()
        const firstInstance = sortable

        vm.show = false
        await wrapper.vm.$nextTick()
        expect(vm.el).toBeNull()

        vm.show = true
        await wrapper.vm.$nextTick()
        expect(vm.el).toBeDefined()
        const secondElement = vm.el!

        expect(secondElement).not.toBe(firstElement)

        // New element should not have Sortable
        sortable = Sortable.get(secondElement)
        expect(sortable).toBeFalsy()

        // Old instance still bound to removed element
        sortable = Sortable.get(firstElement)
        expect(sortable).toBe(firstInstance)

        // Manual cleanup and reinitialize required
        vm.stop()
        vm.start()
        sortable = Sortable.get(secondElement)
        expect(sortable).toBeDefined()
      }
      finally {
        wrapper.unmount()
      }
    })

    it('should work with conditional rendering using watchElement: true', async () => {
      const wrapper = mount(defineComponent({
        template: `
          <div>
            <div v-if="condition === 'a'" ref="el" data-test="a"></div>
            <div v-if="condition === 'b'" ref="el" data-test="b"></div>
          </div>
        `,
        setup() {
          const el = useTemplateRef<HTMLElement>('el')
          const condition = shallowRef<'a' | 'b'>('a')
          const list = shallowRef<string[]>([])
          const result = useSortable(el, list, {
            watchElement: true,
          })

          return { ...result, el, condition }
        },
      }))
      const vm = wrapper.vm
      try {
        await wrapper.vm.$nextTick()

        expect(vm.el?.getAttribute('data-test')).toBe('a')
        let sortable = Sortable.get(vm.el!)
        expect(sortable).toBeDefined()
        const firstInstance = sortable

        vm.condition = 'b'
        await wrapper.vm.$nextTick()
        await wrapper.vm.$nextTick()
        expect(vm.el?.getAttribute('data-test')).toBe('b')

        // Should be a new instance
        sortable = Sortable.get(vm.el!)
        expect(sortable).toBeDefined()
        expect(sortable).not.toBe(firstInstance)
      }
      finally {
        wrapper.unmount()
      }
    })
  })

  describe('moveArrayElement', () => {
    it('keeps the DOM in sync with the list when the last item is moved', async () => {
      const list = shallowRef(['1', '2', '3'])
      const wrapper = mount(defineComponent({
        template: '<div ref="el"><span v-for="(item, index) in list" :key="index">{{ item }}</span></div>',
        setup() {
          const el = useTemplateRef<HTMLElement>('el')

          return { el, list }
        },
      }))
      const vm = wrapper.vm
      try {
        const el = vm.el!
        const item = el.children[2]
        el.insertBefore(item, el.children[0])

        moveArrayElement(list, 2, 0, { item, from: el } as unknown as Sortable.SortableEvent)
        await nextTick()
        expect(list.value).toEqual(['3', '1', '2'])

        list.value = [...list.value, '4']
        await nextTick()
        expect(Array.from(el.children, child => child.textContent)).toEqual(['3', '1', '2', '4'])
      }
      finally {
        wrapper.unmount()
      }
    })
  })

  // Regression: 14.2 wrapped element lookup in a computed with no reactive
  // deps for the string-selector branch, so a null result from the mount-time
  // query was cached forever — later start()/stop()+start() calls never
  // re-queried the DOM. These tests pin that start() must always re-query.
  describe('string selector regression', () => {
    it('attaches Sortable when start() is called after the target appears', async () => {
      const wrapper = mount(defineComponent({
        template: '<div v-if="show" ref="el" id="late-el"></div>',
        setup() {
          const el = useTemplateRef<HTMLElement>('el')
          const show = shallowRef(false)
          const list = shallowRef<string[]>([])
          const result = useSortable('#late-el', list, {})

          return { ...result, el, show }
        },
      }), { attachTo: document.body })
      const vm = wrapper.vm
      try {
        // Target does not exist on mount — tryOnMounted(start) finds nothing.
        expect(document.querySelector('#late-el')).toBeNull()

        vm.show = true
        await wrapper.vm.$nextTick()
        expect(vm.el).toBeDefined()

        vm.start()
        expect(Sortable.get(vm.el!)).toBeDefined()
      }
      finally {
        wrapper.unmount()
      }
    })

    it('attaches Sortable when stop()+start() is called after the target appears', async () => {
      const wrapper = mount(defineComponent({
        template: '<div v-if="show" ref="el" id="late-el-2"></div>',
        setup() {
          const el = useTemplateRef<HTMLElement>('el')
          const show = shallowRef(false)
          const list = shallowRef<string[]>([])
          const result = useSortable('#late-el-2', list, {})

          return { ...result, el, show }
        },
      }), { attachTo: document.body })
      const vm = wrapper.vm
      try {
        expect(document.querySelector('#late-el-2')).toBeNull()

        vm.show = true
        await wrapper.vm.$nextTick()
        expect(vm.el).toBeDefined()

        // Common workaround: destroy first, then retry. Must still work.
        vm.stop()
        vm.start()
        expect(Sortable.get(vm.el!)).toBeDefined()
      }
      finally {
        wrapper.unmount()
      }
    })

    it('re-queries the DOM on every start() when the target is replaced', async () => {
      const wrapper = mount(defineComponent({
        template: '<div v-if="show" ref="el" id="toggle-el"></div>',
        setup() {
          const el = useTemplateRef<HTMLElement>('el')
          const show = shallowRef(true)
          const list = shallowRef<string[]>([])
          const result = useSortable('#toggle-el', list, {})

          return { ...result, el, show }
        },
      }), { attachTo: document.body })
      const vm = wrapper.vm
      try {
        const firstElement = vm.el!
        expect(Sortable.get(firstElement)).toBeDefined()

        vm.show = false
        await wrapper.vm.$nextTick()
        vm.stop()

        vm.show = true
        await wrapper.vm.$nextTick()
        const secondElement = vm.el!
        expect(secondElement).not.toBe(firstElement)

        vm.start()
        expect(Sortable.get(secondElement)).toBeDefined()
      }
      finally {
        wrapper.unmount()
      }
    })
  })
})
