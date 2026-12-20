import { useRef, type PointerEvent } from 'react'
import type { Crop } from '../images/process'
import styles from './Editor.module.css'

const corners = [['left','top'], ['right','top'], ['left','bottom'], ['right','bottom']] as const
type Corner = typeof corners[number]
const bound = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

export function CropBox({ url, crop, change }: { url: string; crop: Crop; change: (value: Crop) => void }) {
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; rect: Crop } | null>(null)
  function adjust(rect: Crop, dx: number, dy: number, corner?: Corner) {
    const { left, top, right, bottom } = rect
    if (corner) {
      const [x,y] = corner
      change({ ...rect,
        [x]: x === 'left' ? bound(left + dx, 0, right - .16) : bound(right + dx, left + .16, 1),
        [y]: y === 'top' ? bound(top + dy, 0, bottom - .16) : bound(bottom + dy, top + .16, 1),
      })
    } else {
      dx = bound(dx, -left, 1 - right)
      dy = bound(dy, -top, 1 - bottom)
      change({ left: left + dx, right: right + dx, top: top + dy, bottom: bottom + dy })
    }
  }
  function handlers(corner?: Corner) {
    return {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        event.stopPropagation()
        if (!event.isPrimary) return
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, rect: crop }
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        event.stopPropagation()
        const start = drag.current
        if (!start || start.id !== event.pointerId) return
        const box = frame.current!.getBoundingClientRect()
        adjust(start.rect, (event.clientX - start.x) / box.width, (event.clientY - start.y) / box.height, corner)
      },
      onLostPointerCapture() { drag.current = null },
    }
  }
  return <div ref={frame} className={styles.frame}>
    <img src={url} alt="Photo to crop" draggable={false}/>
    <div className={styles.rect} {...handlers()} style={{ inset: [crop.top, 1-crop.right, 1-crop.bottom, crop.left].map(v => v*100 + '%').join(' ') }}>
      {corners.map(corner => <button type="button" key={corner.join()} aria-label={'Crop ' + corner.join(' ')}
        {...handlers(corner)} style={{ [corner[0]]: -12, [corner[1]]: -12 }}
        onKeyDown={event => {
          if (!event.key.startsWith('Arrow')) return
          event.preventDefault()
          const step = event.shiftKey ? .05 : .01
          adjust(crop, event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0,
            event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0, corner)
        }}/>)}
    </div>
  </div>
}
