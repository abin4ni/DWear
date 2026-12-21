import { animate, createScope, spring, utils } from 'animejs'
import { placement, railGeometry, type Rail } from './rackGeometry'

type Drag = {
  id: number; x: number; y: number; start: number; time: number
  velocity: number; horizontal: boolean
}

export function mountRack(root: HTMLElement, count: number, index: number,
  commit: (index: number) => void, renderWindow: (center: number, sides: number) => void) {
  const surface = root.querySelector<HTMLElement>('[data-track]')!
  const scope = createScope({ root })
  const events = new AbortController()
  const { signal } = events
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let rail: Rail
  let q = index, destination = index, from = index, windowCenter = -1
  let drag: Drag | undefined
  let suppress = false
  let keyboard = false
  const limit = (n: number) => Math.max(0, Math.min(count - 1, n))

  function paint() {
    const center = Math.round(q)
    if (windowCenter !== center) {
      windowCenter = center
      renderWindow(center, rail.sides)
    }
    for (const node of surface.children as HTMLCollectionOf<HTMLButtonElement>) {
      const offset = Number(node.dataset.index) - q
      const { x, y, scale, angle, opacity } = placement(rail, offset)
      node.style.transform = `translate3d(${x}px,${y}px,0) translateX(-50%)`
      node.style.zIndex = String(500 - Math.round(Math.abs(offset) * 80))
      node.style.opacity = String(opacity)
      node.style.visibility = opacity ? 'visible' : 'hidden'
      const layer = node.firstElementChild as HTMLElement
      layer.style.transform = `perspective(1100px) rotateY(${angle}deg) scale(${scale})`
    }
  }
  function finish() {
    q = destination
    paint()
    if (keyboard) surface.querySelector<HTMLButtonElement>('[data-index="' + q + '"]')?.focus({preventScroll:true})
    keyboard = false
    if (index !== q) commit(q)
  }
  // Reuse one scoped spring. Only the proxy is animated, never the fixed rail.
  const proxy = { fraction: 0 }
  const motion = scope.execute(() => animate(proxy, {
    fraction: [0, 1], ease: spring({ stiffness: 520, damping: 43 }),
    autoplay: false,
    onUpdate: () => {
      q = limit(from + (destination - from) * proxy.fraction)
      paint()
    },
    onComplete: finish,
  }))
  function release() {
    const id = drag?.id
    drag = undefined
    delete surface.dataset.dragging
    if (id !== undefined && surface.hasPointerCapture(id)) surface.releasePointerCapture(id)
  }
  function cancel() {
    if (drag) suppress = true
    release()
    motion.pause()
    keyboard = false
    q = destination = index
    paint()
  }
  function measure() {
    const next = railGeometry(root.clientWidth, root.clientHeight)
    if (rail && rail.span === next.span && rail.length === next.length) return
    rail = next
    windowCenter = -1
    root.style.setProperty('--breadth', rail.breadth + 'px')
    root.style.setProperty('--length', rail.length + 'px')
    root.style.setProperty('--axis', rail.top + 'px')
    root.style.setProperty('--inset', rail.inset + 'px')
    root.querySelectorAll('[data-rail] path').forEach(path => path.setAttribute('d', rail.path))
    cancel()
  }
  function snap(next: number, focus = false) {
    release()
    motion.pause()
    keyboard = focus
    destination = limit(utils.snap(next, 1))
    from = q
    if (reduced.matches || Math.abs(from - destination) < .001) finish()
    else motion.restart()
  }
  const step = (direction: number, focus = false) => snap(destination + direction, focus)

  window.addEventListener('pointerdown', e => {
    if (drag && drag.id !== e.pointerId) cancel()
  }, { capture: true, signal })
  surface.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || count < 2) return
    suppress = false
    motion.pause()
    drag = {id: e.pointerId, x: e.clientX, y: e.clientY, start: q, time: e.timeStamp, velocity: 0, horizontal: false}
  }, {signal})
  window.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x
    if (!drag.horizontal) {
      const dy = Math.abs(e.clientY - drag.y)
      if (Math.max(Math.abs(dx), dy) < 6) return
      if (dy >= Math.abs(dx)) return cancel()
      drag.horizontal = suppress = true
      surface.dataset.dragging = 'true'
      if (e.buttons) surface.setPointerCapture(e.pointerId)
    }
    const next = limit(drag.start - dx / rail.step)
    const dt = Math.max(4, e.timeStamp - drag.time)
    drag.velocity = (dt > 80 ? 0 : drag.velocity * .32) + .68 * (next - q) / dt
    drag.time = e.timeStamp
    q = next
    paint()
  }, {signal})
  window.addEventListener('pointerup', e => {
    if (!drag || drag.id !== e.pointerId) return
    const inertia = reduced.matches || e.timeStamp - drag.time > 80 ? 0 :
      Math.max(-1.5, Math.min(1.5, drag.velocity * 125))
    snap(drag.horizontal ? q + inertia : destination)
  }, {signal})
  const abortPointer = (e: PointerEvent) => { if (drag?.id === e.pointerId) cancel() }
  window.addEventListener('pointercancel', abortPointer, {signal})
  // Touch starts with implicit capture on the image. Its loss bubbles during transfer.
  surface.addEventListener('lostpointercapture', e => {
    if (e.target === surface) abortPointer(e)
  }, {signal})
  surface.addEventListener('click', e => {
    if (suppress && e.detail) {
      e.preventDefault()
      e.stopPropagation()
    }
  }, {capture: true, signal})
  window.addEventListener('blur', cancel, {signal})
  document.addEventListener('visibilitychange', cancel, {signal})
  reduced.addEventListener('change', cancel, {signal})
  const modal = new MutationObserver(() => {
    if (document.querySelector('dialog[open]')) cancel()
  })
  modal.observe(document.body, {subtree:true, attributes:true, attributeFilter:['open']})
  const resize = new ResizeObserver(measure)
  resize.observe(root)
  measure()
  return {
    paint, step, snap,
    destroy() {
      events.abort()
      modal.disconnect()
      resize.disconnect()
      release()
      scope.revert()
    },
  }
}
