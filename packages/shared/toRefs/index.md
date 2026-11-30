---
category: Reactivity
---

# toRefs

Extended [`toRefs`](https://vuejs.org/api/reactivity-utilities.html#torefs) that also accepts refs of an object.

## Usage

```ts
import { toRefs } from '@vueuse/core'
import { reactive, ref } from 'vue'

const objRef = ref({ a: 'a', b: 0 })
const arrRef = ref(['a', 0])

const { a, b } = toRefs(objRef)
const [a, b] = toRefs(arrRef)

const obj = reactive({ a: 'a', b: 0 })
const arr = reactive(['a', 0])

const { a, b } = toRefs(obj)
const [a, b] = toRefs(arr)
```

## Use-cases

### Destructuring a props object

```vue
<script lang="ts">
import { toRefs, useVModel } from '@vueuse/core'

export default {
  setup(props) {
    const refs = toRefs(useVModel(props, 'data'))

    console.log(refs.a.value) // props.data.a
    refs.a.value = 'a' // emit('update:data', { ...props.data, a: 'a' })

    return { ...refs }
  }
}
</script>

<template>
  <div>
    <input v-model="a" type="text">
    <input v-model="b" type="text">
  </div>
</template>
```

### Consecutive updates with controlled models

With the default `replaceRef: true`, each property assignment creates a replacement object from the current value of the source ref. When the source is a controlled model, such as `defineModel()` or `useVModel()`, an emitted update may not be reflected by the source immediately. Consecutive assignments in the same tick can therefore overwrite an earlier change in both flat and nested `toRefs` usage:

```vue
<script setup lang="ts">
import { toRefs } from '@vueuse/core'

const model = defineModel<{
  name: string
  extra: { uuid: string }
}>({ required: true })

const { name, extra } = toRefs(model)
const { uuid } = toRefs(extra)

function update() {
  name.value = 'New name'
  uuid.value = '002'
  // The second update can be based on the previous name value.
}
</script>
```

When multiple properties must be updated together, assign one complete replacement object instead:

```ts
model.value = {
  ...model.value,
  name: 'New name',
  extra: { ...model.value.extra, uuid: '002' },
}
```

If the parent accepts the emitted update, awaiting `nextTick()` between assignments can also allow the updated value to be received before the next write:

```ts
import { nextTick } from 'vue'

name.value = 'New name'
await nextTick()
uuid.value = '002'
```

This controlled-model timing is also discussed in [Vue's issue #11832](https://github.com/vuejs/core/issues/11832). Using `replaceRef: false` mutates the underlying object directly and does not necessarily invoke the original model setter, so it is not equivalent to a controlled-model update.
