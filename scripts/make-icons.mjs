import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
function crc32(buf) {
  let crc = 0xffffffff
  for (const b of buf) {
    crc ^= b
    for (let i=0; i<8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return (crc ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const tag = Buffer.from(type), len = Buffer.alloc(4), crc = Buffer.alloc(4)
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([tag,data])))
  return Buffer.concat([len,tag,data,crc])
}
function distance(x,y,ax,ay,bx,by) {
  const t = Math.max(0,Math.min(1,((x-ax)*(bx-ax)+(y-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2)))
  return Math.hypot(x-ax-t*(bx-ax),y-ay-t*(by-ay))
}
for (const n of [192,512]) {
  const raw = Buffer.alloc(n*(n*4+1))
  const lines = [[27,30,69,68],[22,40,61,75],[37,22,77,58],[49,20,77,46],[26,62,51,22],[35,71,60,27],[45,76,68,36],[66,70,85,81]]
  for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
    const a=x/n*100,b=y/n*100,d=Math.hypot(a-49,b-48)
    let color = d < 29 ? [157,196,231] : [229,227,250]
    if (Math.abs(d-29)<2 || lines.some(l => distance(a,b,...l)<1.5)) color=[53,68,119]
    const i=y*(n*4+1)+1+x*4
    raw.set([...color,255],i)
  }
  const header=Buffer.alloc(13); header.writeUInt32BE(n,0); header.writeUInt32BE(n,4); header[8]=8; header[9]=6
  writeFileSync('public/icon-'+n+'.png',Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]))
}
