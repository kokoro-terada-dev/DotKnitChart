import { quantize, quantizeWithBackground } from './imageChart'
self.onmessage = (event: MessageEvent<{ pixels: Uint8ClampedArray; cols: number; rows: number; colors: number; name: string; background?: string }>) => {
  try {
    const { pixels, cols, rows, colors, name, background } = event.data
    self.postMessage({ chart: background ? quantizeWithBackground(pixels, cols, rows, colors, name, background) : quantize(pixels, cols, rows, colors, name) })
  } catch {
    self.postMessage({ error: '画像を変換できませんでした。' })
  }
}
