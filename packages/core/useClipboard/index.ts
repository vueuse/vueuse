/* this implementation is original ported from https://github.com/logaretm/vue-use-web by Abdelrahman Awad */

import type { MaybeRefOrGetter, ShallowRef } from 'vue'
import type { ConfigurableNavigator } from '../_configurable'
import type { Supportable } from '../types'
import { useTimeoutFn } from '@vueuse/shared'
import { computed, shallowReadonly, shallowRef, toValue } from 'vue'
import { defaultNavigator } from '../_configurable'
import { useEventListener } from '../useEventListener'
import { usePermission } from '../usePermission'
import { useSupported } from '../useSupported'

export interface UseClipboardOptions<Source> extends ConfigurableNavigator {
  /**
   * Enabled reading for clipboard
   *
   * @default false
   */
  read?: boolean

  /**
   * Copy source
   */
  source?: Source

  /**
   * Milliseconds to reset state of `copied` ref
   *
   * @default 1500
   */
  copiedDuring?: number

  /**
   * Whether fallback to document.execCommand('copy') if clipboard is undefined.
   *
   * @default false
   */
  legacy?: boolean
}

type ClipboardValue = string | (() => Promise<string | undefined>)

export interface UseClipboardReturn<Optional> extends Supportable {
  text: Readonly<ShallowRef<string>>
  copied: Readonly<ShallowRef<boolean>>
  copyPending: Readonly<ShallowRef<boolean>>
  copy: Optional extends true
    ? (text?: ClipboardValue) => Promise<void>
    : (text: ClipboardValue) => Promise<void>
}

/**
 * Reactive Clipboard API.
 *
 * @see https://vueuse.org/useClipboard
 * @param options
 *
 * @__NO_SIDE_EFFECTS__
 */
export function useClipboard(options?: UseClipboardOptions<undefined>): UseClipboardReturn<false>
export function useClipboard(options: UseClipboardOptions<MaybeRefOrGetter<string>>): UseClipboardReturn<true>
/* @__NO_SIDE_EFFECTS__ */
export function useClipboard(options: UseClipboardOptions<MaybeRefOrGetter<string> | undefined> = {}): UseClipboardReturn<boolean> {
  const {
    navigator = defaultNavigator,
    read = false,
    source,
    copiedDuring = 1500,
    legacy = false,
  } = options

  const isClipboardApiSupported = useSupported(() => (navigator && 'clipboard' in navigator))
  const permissionRead = usePermission('clipboard-read')
  const permissionWrite = usePermission('clipboard-write')
  const isSupported = computed(() => isClipboardApiSupported.value || legacy)
  const text = shallowRef('')
  const copied = shallowRef(false)
  const copyPending = shallowRef(false)
  const timeout = useTimeoutFn(() => copied.value = false, copiedDuring, { immediate: false })
  let lastCopyId = 0

  async function updateText() {
    let useLegacy = !(isClipboardApiSupported.value && isAllowed(permissionRead.value))
    if (!useLegacy) {
      try {
        text.value = await navigator!.clipboard.readText()
      }
      catch {
        useLegacy = true
      }
    }
    if (useLegacy) {
      text.value = legacyRead()
    }
  }

  if (isSupported.value && read)
    useEventListener(['copy', 'cut'], updateText, { passive: true })

  async function copy(value?: ClipboardValue) {
    const resolvedValue = value ?? toValue(source)
    if (isSupported.value && resolvedValue != null) {
      const copyId = ++lastCopyId
      copyPending.value = true
      try {
        let useLegacy = !(isClipboardApiSupported.value && isAllowed(permissionWrite.value))
        let didCopy = false

        if (!useLegacy) {
          try {
            const clipboardItem = createClipboardItem(resolvedValue, copyId)
            await navigator!.clipboard.write([clipboardItem])
            didCopy = true
          }
          catch {
            useLegacy = true
          }
        }

        if (useLegacy && copyId === lastCopyId) {
          if (typeof resolvedValue === 'string') {
            text.value = resolvedValue
            legacyCopy(resolvedValue)
            didCopy = true
          }
          else {
            // For async functions in legacy mode, resolve and copy
            const resolvedText = await resolvedValue()
            if (resolvedText != null && copyId === lastCopyId) {
              text.value = resolvedText
              legacyCopy(resolvedText)
              didCopy = true
            }
          }
        }

        if (didCopy && copyId === lastCopyId) {
          copied.value = true
          timeout.start()
        }
      }
      finally {
        if (copyId === lastCopyId) {
          copyPending.value = false
        }
      }
    }
  }

  function createClipboardItem(value: ClipboardValue, copyId: number): ClipboardItem {
    if (typeof value === 'string') {
      text.value = value
      return new ClipboardItem({ 'text/plain': value })
    }
    else {
      return new ClipboardItem({
        'text/plain': value().then((resolvedText = '') => {
          if (copyId === lastCopyId)
            text.value = resolvedText
          return new Blob([resolvedText], { type: 'text/plain' })
        }),
      })
    }
  }

  function legacyCopy(value: string) {
    const ta = document.createElement('textarea')
    ta.value = value
    ta.style.position = 'absolute'
    ta.style.opacity = '0'
    ta.setAttribute('readonly', '')
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }

  function legacyRead() {
    return document?.getSelection?.()?.toString() ?? ''
  }

  function isAllowed(status: PermissionState | undefined) {
    return status === 'granted' || status === 'prompt'
  }

  return {
    copyPending: shallowReadonly(copyPending),
    isSupported,
    text: shallowReadonly(text),
    copied: shallowReadonly(copied),
    copy,
  }
}
