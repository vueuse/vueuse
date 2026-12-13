import { mount } from '@vue/test-utils'
import { unrefElement } from '@vueuse/core'
import Sortable from 'sortablejs'
import { describe, expect, it } from 'vitest'
import { defineComponent, shallowRef, useTemplateRef } from 'vue'
import { useSortable } from './index'

describe('useSortable', () => {
  it.each([
    { initial: ['1', '2', '3'], from: 2, order: ['3', '1', '2', '4'] },
    { initial: ['1', '2', '3'], from: 1, order: ['2', '1', '3', '4'] },
    { initial: ['1'], from: 0, order: ['1', '2'] },
  ])('keeps an appended item last after moving item $from', async ({ initial, from, order }) => {
    const items = shallowRef(initial)
    const wrapper = mount(defineComponent({
      template: '<ul ref="el"><li v-for="(item, index) in items" :key="index">{{ item }}</li></ul>',
      setup() {
        const el = useTemplateRef<HTMLElement>('el')
        useSortable(el, items)
        return { items }
      },
    }))

    try {
      const container = wrapper.get('ul').element
      const item = container.children[from] as HTMLElement
      const sortable = Sortable.get(container)!
      const onUpdate = sortable.option('onUpdate')!

      class UpdateEvent extends Event {
        override get target() {
          return container
        }
      }

      container.insertBefore(item, container.firstElementChild)
      const event: Sortable.SortableEvent = Object.assign(new UpdateEvent('update'), {
        clone: item.cloneNode(true) as HTMLElement,
        from: container,
        to: container,
        item,
        items: [],
        oldIndex: from,
        newIndex: 0,
        oldDraggableIndex: from,
        newDraggableIndex: 0,
        pullMode: undefined,
        oldIndicies: [],
        newIndicies: [],
        swapItem: null,
      })
      onUpdate.call(sortable, event)
      await wrapper.vm.$nextTick()
      await wrapper.vm.$nextTick()

      items.value = [...items.value, String(initial.length + 1)]
      await wrapper.vm.$nextTick()

      expect(items.value).toEqual(order)
      expect(wrapper.findAll('li').map(row => row.text())).toEqual(order)
    }
    finally {
      wrapper.unmount()
    }
  })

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
