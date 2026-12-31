import { describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, shallowRef } from 'vue'
import { useMediaControls } from './index'

function nextAddTrack(el: HTMLMediaElement) {
  return new Promise(resolve => el.textTracks.addEventListener('addtrack', resolve, { once: true }))
}

describe('useMediaControls', () => {
  it('follows the current target for text tracks', async () => {
    const a = document.createElement('video')
    const b = document.createElement('video')
    const target = shallowRef<HTMLMediaElement | null>(null)
    const scope = effectScope()
    const { tracks } = scope.run(() => useMediaControls(target))!
    const labels = () => tracks.value.map(track => track.label)

    target.value = a
    await nextTick()
    target.value = b
    await nextTick()

    // Checked before b gets any track, so no event from b can replace the tracks meanwhile
    const tracksOfB = tracks.value
    const addedToA = nextAddTrack(a)
    a.addTextTrack('subtitles', 'A', 'en')
    await addedToA
    // A listener left on the previous target would replace the tracks, even with equal ones
    expect(tracks.value).toBe(tracksOfB)

    b.addTextTrack('subtitles', 'B', 'en')
    await vi.waitFor(() => expect(labels()).toEqual(['B']))

    // Switching back shows a's tracks at once, before any event from a can arrive
    target.value = a
    await nextTick()
    expect(labels()).toEqual(['A'])

    scope.stop()
  })

  it('reflects the text tracks of a target set before the call', async () => {
    const el = document.createElement('video')
    const added = nextAddTrack(el)
    el.addTextTrack('subtitles', 'Existing', 'en')
    await added

    const scope = effectScope()
    const { tracks } = scope.run(() => useMediaControls(el))!

    // Checked at once: the browser may still have a track event pending for el
    expect(tracks.value.map(track => track.label)).toEqual(['Existing'])

    scope.stop()
  })
})
