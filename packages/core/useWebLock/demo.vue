<script setup lang="ts">
import { useWebLock } from '@vueuse/core'
import { shallowRef } from 'vue'

const { isSupported, hasLock, request } = useWebLock('vueuse-demo-web-lock')

const message = shallowRef('Idle')
const isPending = shallowRef(false)
let release: (() => void) | undefined

async function acquire(options: { ifAvailable?: boolean, steal?: boolean } = {}) {
  isPending.value = true
  message.value = 'Waiting for the lock…'
  const { unlockReason } = await request({ ...options, releaseOnDispose: true }, () => {
    message.value = 'Holding the lock'
    return new Promise<void>(resolve => release = resolve)
  })
  message.value = `Request finished: ${unlockReason}`
  isPending.value = false
}
</script>

<template>
  <div v-if="isSupported">
    <note>Open this page in a second tab and request the lock in both of them.</note>
    <p>
      Has lock: <BooleanDisplay :value="hasLock" />
    </p>
    <p>{{ message }}</p>
    <button :disabled="isPending" @click="acquire()">
      Request
    </button>
    <button :disabled="isPending" @click="acquire({ ifAvailable: true })">
      Request if available
    </button>
    <button :disabled="isPending" @click="acquire({ steal: true })">
      Steal
    </button>
    <button :disabled="!hasLock" @click="release?.()">
      Release
    </button>
  </div>
  <div v-else>
    The Web Locks API is not supported in your browser.
  </div>
</template>
