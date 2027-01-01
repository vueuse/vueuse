import type { ComputedRef, MaybeRefOrGetter } from 'vue'
import { noop } from '@vueuse/shared'
import { computed, reactive, shallowRef, toValue } from 'vue'
import { defaultWindow } from '../_configurable'
import { useEventListener } from '../useEventListener'
import { DefaultMagicKeysAliasMap } from './aliasMap'

const modifiers = ['Shift', 'Control', 'Alt', 'Meta']

// Modifiers report their own state, so keep the ones still held
function isHeldModifier(e: KeyboardEvent, key: string) {
  const modifier = modifiers.find(m => key.startsWith(m.toLowerCase()))
  return !!modifier && !!e.getModifierState?.(modifier)
}

export interface UseMagicKeysOptions<Reactive extends boolean> {
  /**
   * Returns a reactive object instead of an object of refs
   *
   * @default false
   */
  reactive?: Reactive

  /**
   * Target for listening events
   *
   * @default window
   */
  target?: MaybeRefOrGetter<EventTarget>

  /**
   * Alias map for keys, all the keys should be lowercase
   * { target: keycode }
   *
   * @example { ctrl: "control" }
   * @default <predefined-map>
   */
  aliasMap?: Record<string, string>

  /**
   * Register passive listener
   *
   * @default true
   */
  passive?: boolean

  /**
   * Custom event handler for keydown/keyup event.
   * Useful when you want to apply custom logic.
   *
   * When using `e.preventDefault()`, you will need to pass `passive: false` to useMagicKeys().
   */
  onEventFired?: (e: KeyboardEvent) => void | boolean
}

export interface MagicKeysInternal {
  /**
   * A Set of currently pressed keys,
   * Stores raw keyCodes.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/API/KeyboardEvent/key
   */
  current: Set<string>
}

export type UseMagicKeysReturn<Reactive extends boolean>
  = Readonly<
    Record<
      string,
      Reactive extends true ? boolean : ComputedRef<boolean>
    > & MagicKeysInternal
  >

/**
 * Reactive keys pressed state, with magical keys combination support.
 *
 * @see https://vueuse.org/useMagicKeys
 */
export function useMagicKeys<T extends boolean = false>(options: UseMagicKeysOptions<T> = {}): UseMagicKeysReturn<T> {
  const {
    reactive: useReactive = false,
    target = defaultWindow,
    aliasMap = DefaultMagicKeysAliasMap,
    passive = true,
    onEventFired = noop,
  } = options
  const current = reactive(new Set<string>())
  const obj = {
    toJSON() { return {} },
    current,
  }
  const refs: Record<string, any> = useReactive ? reactive(obj) : obj
  const metaDeps = new Set<string>()
  const depsMap = new Map<string, Set<string>>([
    ['Meta', metaDeps],
    ['Shift', new Set<string>()],
    ['Alt', new Set<string>()],
  ])
  const usedKeys = new Set<string>()

  function setRefs(key: string, value: boolean) {
    if (key in refs) {
      if (useReactive)
        refs[key] = value
      else
        refs[key].value = value
    }
  }

  function reset() {
    current.clear()
    for (const key of usedKeys)
      setRefs(key, false)
  }

  function updateDeps(value: boolean, e: KeyboardEvent, keys: string[]) {
    if (!value || typeof e.getModifierState !== 'function')
      return
    for (const [modifier, depsSet] of depsMap) {
      if (e.getModifierState(modifier)) {
        keys.forEach(key => depsSet.add(key))
        break
      }
    }
  }

  function clearDeps(value: boolean, e: KeyboardEvent, key: string) {
    if (value)
      return
    const depsMapKey = `${key[0].toUpperCase()}${key.slice(1)}`
    const deps = depsMap.get(depsMapKey)
    if (!(['shift', 'alt'].includes(key)) || !deps)
      return

    const depsArray = Array.from(deps)
    const depsIndex = depsArray.indexOf(key)
    depsArray.forEach((key, index) => {
      if (index >= depsIndex && !isHeldModifier(e, key)) {
        current.delete(key)
        setRefs(key, false)
      }
    })
    deps.clear()
  }

  function clearMetaDeps(e: KeyboardEvent) {
    metaDeps.forEach((key) => {
      if (isHeldModifier(e, key))
        return
      current.delete(key)
      setRefs(key, false)
    })
    metaDeps.clear()
  }

  // Keyups can be missed without a blur, e.g. swallowed by macOS screenshot shortcuts,
  // so trust the modifier state reported by each event
  function releaseStaleModifiers(e: KeyboardEvent) {
    if (typeof e.getModifierState !== 'function')
      return
    for (const modifier of modifiers) {
      const key = modifier.toLowerCase()
      if (!current.has(key) || e.getModifierState(modifier))
        continue
      current.delete(key)
      for (const ref of [key, `${key}left`, `${key}right`])
        setRefs(ref, false)
      clearDeps(false, e, key)
      if (key === 'meta')
        clearMetaDeps(e)
    }
  }

  function updateRefs(e: KeyboardEvent, value: boolean) {
    const key = e.key?.toLowerCase()
    const code = e.code?.toLowerCase()
    const values = [code, key].filter(Boolean)

    if (!key)
      return

    // Before updating this key, so its watchers see the real modifier state
    releaseStaleModifiers(e)

    // current set
    if (key) {
      if (value)
        current.add(key)
      else
        current.delete(key)
    }

    for (const key of values) {
      usedKeys.add(key)
      setRefs(key, value)
    }

    updateDeps(value, e, [...current, ...values])
    clearDeps(value, e, key)

    // #1312
    // In macOS, keys won't trigger "keyup" event when Meta key is released
    // We track it's combination and release manually
    if (key === 'meta' && !value) {
      // Meta key released
      clearMetaDeps(e)
    }
  }

  useEventListener(target, 'keydown', (e: KeyboardEvent) => {
    updateRefs(e, true)
    return onEventFired(e)
  }, { passive })
  useEventListener(target, 'keyup', (e: KeyboardEvent) => {
    updateRefs(e, false)
    return onEventFired(e)
  }, { passive })

  // #1350
  useEventListener('blur', reset, { passive })
  useEventListener('focus', reset, { passive })

  const proxy = new Proxy(
    refs,
    {
      get(target, prop, rec) {
        if (typeof prop !== 'string')
          return Reflect.get(target, prop, rec)

        prop = prop.toLowerCase()
        // alias
        if (prop in aliasMap)
          prop = aliasMap[prop]
        // create new tracking
        if (!(prop in refs)) {
          // a single character is always a literal key, never a combination
          if (prop.length > 1 && /[+_-]/.test(prop)) {
            const keys = prop.split(/[+_-]/g).map(i => i.trim())
            refs[prop] = computed(() => keys.map(key => toValue(proxy[key])).every(Boolean))
          }
          else {
            refs[prop] = shallowRef(false)
          }
        }
        const r = Reflect.get(target, prop, rec)
        return useReactive ? toValue(r) : r
      },
    },
  )

  return proxy as UseMagicKeysReturn<T>
}

export { DefaultMagicKeysAliasMap } from './aliasMap'
