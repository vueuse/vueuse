---
category: Browser
outline: deep
---

# useWebLock

Reactive [Web Locks API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API). Coordinate work between all tabs and workers of your origin, with automatic cleanup when the scope gets disposed.

## Usage

```ts
import { useWebLock } from '@vueuse/core'

const { isSupported, hasLock, request } = useWebLock('my-resource')

async function sync() {
  const { result, unlockReason } = await request(async (signal) => {
    // the lock is held until this callback is done
    const response = await fetch('/api/sync', { signal })
    return response.json()
  })

  if (unlockReason === 'success')
    console.log(result)
}
```

`hasLock` tells whether this instance currently holds a lock it requested.

The lock name can be a ref or getter; it is read each time you call `request`. Changing it does not release a held lock or request the new one: `hasLock` stays `true` until the callback that acquired the lock under the previous name is done.

::: tip
The Web Locks API is only available in secure contexts (HTTPS or `localhost`). `request` rejects when `isSupported` is `false`, so check `isSupported` before calling it. This is necessary even if you only target modern browsers, because the API is also missing when the page is served over plain HTTP and during server-side rendering.
:::

To use it inside a worker, pass the worker's `navigator` in the options.

## Unlock Reasons

Losing or not getting the lock is not an error. The promise resolves, and `unlockReason` tells you what happened:

| `unlockReason`   | Meaning                                                                                  |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `success`        | The callback is done, `result` is its return value                                       |
| `not-available`  | `ifAvailable` was set and the lock is held by someone else                               |
| `stolen`         | Someone else took the lock with `steal` while the callback was running                   |
| `scope-disposed` | The scope got disposed while waiting for the lock, or the callback stopped because of it |

The promise only rejects when the callback throws, your own `signal` aborts the request, or the request is invalid.

## Scope Dispose

When the scope gets disposed, requests that are still waiting for the lock are canceled. A running callback cannot be terminated from the outside, so its lock is **held until the callback is done**. This way nobody else can acquire the lock while your callback is still working.

The `signal` passed to the callback aborts when the scope gets disposed, and also when the lock is stolen. Hand it to functions that support it, or check it yourself to finish early:

```ts
import { useWebLock } from '@vueuse/core'

const { request } = useWebLock('my-resource')

request(async (signal) => {
  for (const item of items) {
    if (signal.aborted)
      return
    await processItem(item)
  }
})
```

If the callback ignores the signal and finishes normally, the request still resolves with `success` and its result.

### Release Immediately

Set `releaseOnDispose` to release the lock right away, without waiting for the callback. For example, use it for callbacks that never finish on their own:

```ts
import { useWebLock } from '@vueuse/core'

const { request } = useWebLock('my-resource')

request({ releaseOnDispose: true }, () => new Promise(() => {}))
```

::: warning
The callback may still be running after the lock is released. Do not use this option when it does work that needs the lock.
:::

## Request Options

```ts
import { useWebLock } from '@vueuse/core'

const { request } = useWebLock('my-resource')

// multiple `shared` locks can be held at the same time, but not together with an `exclusive` one
request({ mode: 'shared' }, () => read())

// do not wait for the lock
request({ ifAvailable: true }, () => write())

// take the lock away from its current holder
request({ steal: true }, () => write())

// wait at most one second for the lock, rejects with a `TimeoutError` afterwards
request({ signal: AbortSignal.timeout(1000) }, () => write())
```

The `signal` option only affects waiting for the lock. It does nothing once the lock is acquired.

## Common Patterns

### Refresh a Token Only Once

When a token expires, all open tabs try to refresh it at the same time. Let one tab do the work, and check again after acquiring the lock:

```ts
import { useWebLock } from '@vueuse/core'

const { request } = useWebLock('token-refresh')

async function ensureFreshToken() {
  if (!isExpired())
    return

  await request(async () => {
    // another tab may have refreshed the token while this one was waiting
    if (isExpired())
      await refreshToken()
  })
}
```

This works for everything that reads, changes and writes back shared data. The data must be stored where all tabs can access it, e.g. in `localStorage`. Read it from there inside of the callback, since a value read before may be outdated.

### Edit in One Tab Only

Let the first tab edit a document and make it read-only in all others, until one of them takes over:

```ts
import { useWebLock } from '@vueuse/core'

const { hasLock: canEdit, request } = useWebLock('document-42')

// hold the lock until the scope gets disposed or another tab takes over
const hold = () => new Promise<void>(() => {})

function tryEdit() {
  return request({ ifAvailable: true, releaseOnDispose: true }, hold)
}

function takeOver() {
  return request({ steal: true, releaseOnDispose: true }, hold)
}
```

`tryEdit` does not wait for the lock, so a read-only tab has to call it again once the lock is free. Leave out `ifAvailable` to become the editor automatically instead.

`canEdit` becomes `false` in the tab that lost the lock. Other browsers and devices do not share the lock, so the server still needs to detect conflicting changes.

### Read-Write Lock

Combine both modes on the same lock name to allow many readers at once, but only one writer and no readers while it writes. Two instances give you separate states for reading and writing:

```ts
import type { MaybeRefOrGetter } from 'vue'
import { useWebLock } from '@vueuse/core'

export function useReadWriteLock(name: MaybeRefOrGetter<string>) {
  const reader = useWebLock(name)
  const writer = useWebLock(name)

  return {
    isSupported: reader.isSupported,
    isReading: reader.hasLock,
    isWriting: writer.hasLock,
    read: <T>(callback: (signal: AbortSignal) => T) => reader.request({ mode: 'shared' }, callback),
    write: <T>(callback: (signal: AbortSignal) => T) => writer.request({ mode: 'exclusive' }, callback),
  }
}
```

`isReading` and `isWriting` only reflect the locks of this instance, not those of other components or tabs.

::: warning
Do not wait for a lock while holding another one with the same name; this can deadlock:

- `write` inside of `read` or `write` waits for the lock you are holding yourself. To write after reading, finish `read` first and check the data again inside of `write`.
- `read` inside of `read` gets stuck as soon as a writer is waiting in between, because requests are granted in order.

:::

### Leader Election

Hold the lock for as long as the component lives to elect one tab as the leader. When it is closed, the next one takes over. If the lock is stolen, the watcher requests it again to rejoin the election:

```ts
import { useWebLock } from '@vueuse/core'
import { watch } from 'vue'

const { isSupported, hasLock: isLeader, request } = useWebLock('leader')

if (isSupported.value) {
  watch(isLeader, (value) => {
    if (!value) {
      // hold the lock until the scope gets disposed or the lock is stolen
      request(signal => new Promise((resolve) => {
        signal.addEventListener('abort', resolve)
      }))
    }
  }, { immediate: true })
}
```
