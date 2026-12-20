// Remove only edge-connected pixels close to the dominant border color.
// Input and queue are bounded by the resized working canvas.
function cutout({ data, width, height }: ImageData, tolerance: number) {
  const total = width * height
  const queue = new Uint32Array(total)
  const seen = new Uint8Array(total)
  const border: number[] = []
  for (let x = 0; x < width; x++) border.push(x, total - width + x)
  for (let y = 1; y < height - 1; y++) border.push(y * width, y * width + width - 1)
  const opaque = border.filter(i => data[i * 4 + 3] > 220)
  if (opaque.length < border.length * .5) return false
  const median = (channel: number) => opaque.map(i => data[i * 4 + channel]).sort((a,b) => a - b)[Math.floor(opaque.length / 2)]
  const r = median(0), g = median(1), b = median(2)
  let tail = 0
  function test(i: number) {
    if (seen[i]) return
    seen[i] = 1
    const p = i * 4
    const distance = Math.max(Math.abs(data[p] - r), Math.abs(data[p+1] - g), Math.abs(data[p+2] - b))
    if (distance > tolerance || !data[p+3]) return
    const edge = Math.max(0, (distance - tolerance * .78) / (tolerance * .22))
    data[p+3] = Math.round(data[p+3] * edge)
    queue[tail++] = i
  }
  border.forEach(test)
  if (tail < border.length * .62) return false
  for (let head = 0; head < tail; head++) {
    const i = queue[head]
    if (i % width) test(i - 1)
    if (i % width < width - 1) test(i + 1)
    if (i >= width) test(i - width)
    if (i < total - width) test(i + width)
  }
  if (tail < total * .015) return false
  let remaining = 0
  for (let p = 3; p < data.length; p += 4) if (data[p] > 200) remaining++
  return remaining > total * .015
}

self.onmessage = ({ data: { image, tolerance } }) => {
  if (cutout(image, tolerance)) self.postMessage(image, { transfer: [image.data.buffer] })
  else self.postMessage(null)
}
export {}
