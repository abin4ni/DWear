export const acceptPhotos = 'image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif'
export type Crop = { left: number; top: number; right: number; bottom: number }
export const full: Crop = { left: 0, top: 0, right: 1, bottom: 1 }
export const backgroundError = 'Could not isolate the clothing. Keep the photo or choose a transparent PNG or WebP.'

function canvas(width: number, height: number) {
  const el = document.createElement('canvas')
  el.width = Math.max(1, Math.round(width))
  el.height = Math.max(1, Math.round(height))
  const ctx = el.getContext('2d', { willReadFrequently: true })
  if (!ctx) throw new Error('Image editing is unavailable. Try another browser.')
  return ctx
}

export async function decode(file: File) {
  if (file.size > 25 * 1024 * 1024) throw new Error('Choose an image under 25 MB.')
  const bytes = new Uint8Array(await file.slice(0, 32).arrayBuffer())
  const prefix = String.fromCharCode(...bytes)
  const heic = /heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name) || /ftyp(hei[cx]|mif1)/.test(prefix)
  const supported = (bytes[0] === 255 && bytes[1] === 216) || prefix.startsWith('\x89PNG') ||
    (prefix.startsWith('RIFF') && prefix.slice(8,12) === 'WEBP') ||
    (heic && prefix.slice(4,8) === 'ftyp')
  const unsupported = heic ? 'This browser cannot decode this HEIC photo. Export it as JPEG or PNG and try again.' :
    'Choose a readable JPEG, PNG or WebP photo.'
  if (!supported) throw new Error(unsupported)
  const image = new Image()
  const url = URL.createObjectURL(file)
  try {
    image.src = url
    try { await image.decode() } catch { throw new Error(unsupported) }
    const w = image.naturalWidth, h = image.naturalHeight
    if (!w || !h) throw new Error(unsupported)
    const ratio = Math.min(1, 1280 / Math.max(w, h))
    const ctx = canvas(w * ratio, h * ratio)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, 0, 0, ctx.canvas.width, ctx.canvas.height)
    return ctx.canvas
  } finally {
    image.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
}

function removeBackground(image: ImageData, tolerance: number, signal: AbortSignal) {
  return new Promise<ImageData>((resolve, reject) => {
    const worker = new Worker(new URL('./background.worker.ts', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => finish(), 12000)
    const cancel = () => finish()
    function finish(result?: ImageData) {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      worker.terminate()
      if (result) resolve(result)
      else reject(new Error(backgroundError))
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onmessage = event => finish(event.data)
    worker.onerror = e => { e.preventDefault(); finish() }
    try { worker.postMessage({ image, tolerance }, [image.data.buffer]) } catch { finish() }
  })
}

export async function renderPhoto(source: HTMLCanvasElement, crop: Crop, tolerance: number, signal: AbortSignal) {
  const x = Math.round(source.width * crop.left), y = Math.round(source.height * crop.top)
  const ctx = canvas(source.width * crop.right - x, source.height * crop.bottom - y)
  const { width, height } = ctx.canvas
  try {
    ctx.drawImage(source, -x, -y)
    if (tolerance) {
      const result = await removeBackground(ctx.getImageData(0, 0, width, height), tolerance, signal)
      ctx.putImageData(result, 0, 0)
    }
    return await new Promise<Blob>((resolve, reject) => {
      ctx.canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode the photo. Try a smaller image.')), 'image/webp', .86)
    })
  } finally { ctx.canvas.width = ctx.canvas.height = 1 }
}
