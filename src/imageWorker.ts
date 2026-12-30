import { quantize } from './imageChart'
self.onmessage = (event: MessageEvent<{ pixels: Uint8ClampedArray; cols: number; rows: number; colors: number; name: string }>) => {
  try {
    const { pixels, cols, rows, colors, name } = event.data
    self.postMessage({ chart: quantize(pixels, cols, rows, colors, name) })
  } catch {
    self.postMessage({ error: '画像を変換できませんでした。' })
  }
}
