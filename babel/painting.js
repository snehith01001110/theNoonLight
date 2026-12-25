// The full painting is 30,000 × 21,952. Decode only tiles near the viewport.
const painting = document.querySelector('#painting')
const ctx = painting.getContext('2d', {alpha:false})
const tileCache = new Map()
const preview = new Image()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const demos = document.querySelectorAll('.feature')
let frame = 0
let pageHeight = 0

function schedulePaint() {
  if (!frame) frame = requestAnimationFrame(paint)
}

function resizePainting() {
  pageHeight = document.documentElement.scrollHeight
  const ratio = Math.min(window.devicePixelRatio, 3, 5120 / painting.clientWidth)
  painting.width = Math.round(painting.clientWidth * ratio)
  painting.height = Math.round(painting.clientHeight * ratio)
  schedulePaint()
}

function paint() {
  frame = 0
  if (!preview.naturalWidth) return
  // Soften only the painting as a demo comes into view.
  let coverage = 0
  for (const demo of demos) {
    const {top, bottom, height} = demo.getBoundingClientRect()
    if (!height) continue
    const visible = Math.min(innerHeight, bottom) - Math.max(0, top)
    coverage = Math.max(coverage, visible / Math.min(height, innerHeight))
  }
  const blur = 8 * coverage * coverage * (3 - 2 * coverage)
  painting.style.filter = blur ? 'blur(' + blur.toFixed(1) + 'px)' : 'none'
  const {width, height} = painting
  const progress = Math.min(1, Math.max(0, scrollY / Math.max(1, pageHeight - innerHeight)))
  const contentHeight = pageHeight * height / innerHeight
  const artWidth = reducedMotion.matches
    ? Math.max(width, contentHeight * 30000 / 21952)
    : Math.max(width * 2.85, height * 5.85)
  const artHeight = artWidth * 21952 / 30000
  // Start on the summit, follow the arches and finish at the stonecutters.
  const descent = Math.max(0, (progress - .26) / .74)
  const center = reducedMotion.matches ? .5 : .505 - .271 * descent * descent * (3 - 2 * descent)
  const left = center * artWidth - width / 2
  const top = progress * (artHeight - height)
  ctx.drawImage(preview, -left, -top, artWidth, artHeight)

  const level = Math.min(5, Math.ceil(Math.log2(artWidth / 937.5)))
  const tile = 1024 * artWidth / (30000 / 2 ** (5 - level))
  const keep = new Set()
  for (let row = Math.floor(top / tile); row < Math.ceil((top + height) / tile); row++) {
    if (row * tile >= artHeight - .01) break
    for (let col = Math.floor(left / tile); col < Math.ceil((left + width) / tile); col++) {
      const key = level + '/' + col + '_' + row
      keep.add(key)
      let image = tileCache.get(key)
      if (!image) {
        image = new Image()
        image.decoding = 'async'
        image.onload = schedulePaint
        image.src = '/babel/tower_files/' + key + '.jpeg'
        tileCache.set(key, image)
      }
      if (image.complete && image.naturalWidth) {
        const x = Math.round(col * tile - left)
        const y = Math.round(row * tile - top)
        ctx.drawImage(image, x, y, Math.round((col + 1) * tile - left) - x,
          Math.round((row + image.naturalHeight / 1024) * tile - top) - y)
      }
    }
  }
  // Decode the adjacent rows before they enter the viewport.
  const first = Math.floor(top / tile)
  const last = Math.ceil((top + height) / tile)
  for (const row of [last, first - 1]) {
    if (row < 0 || row * tile >= artHeight) continue
    for (let col = Math.floor(left / tile); col < Math.ceil((left + width) / tile); col++) {
      const key = level + '/' + col + '_' + row
      keep.add(key)
      if (tileCache.has(key)) continue
      const image = new Image()
      image.decoding = 'async'
      image.fetchPriority = 'low'
      image.src = '/babel/tower_files/' + key + '.jpeg'
      image.onload = schedulePaint
      tileCache.set(key, image)
    }
  }
  for (const key of tileCache.keys()) {
    if (!keep.has(key) && tileCache.size > keep.size + 12) tileCache.delete(key)
  }
  painting.style.opacity = 1
}

reducedMotion.addEventListener('change', schedulePaint)
preview.onload = schedulePaint
preview.src = '/babel/tower_files/0/0_0.jpeg'
window.addEventListener('scroll', schedulePaint, {passive:true})
window.addEventListener('resize', resizePainting)
new ResizeObserver(resizePainting).observe(document.body)
resizePainting()
