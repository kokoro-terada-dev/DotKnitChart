function channels(hex: string) {
  return [1,3,5].map(i => parseInt(hex.slice(i,i+2),16))
}
function luminance(hex: string) {
  const [r,g,b] = channels(hex).map(n => {
    const v = n/255
    return v <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4
  })
  return .2126*r + .7152*g + .0722*b
}
export function readableInk(background: string) {
  const l = luminance(background)
  const dark = '#354477', light = '#faf4e7'
  const contrast = (a: number, b: number) => (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
  return contrast(l,luminance(dark)) >= contrast(l,luminance(light)) ? dark : light
}
export function frameFromFill(fill: string) {
  return '#' + channels(fill).map(n => Math.round(n*.48).toString(16).padStart(2,'0')).join('')
}
