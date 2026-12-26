// Keep a continuous preview under the original scan. Move the whole scene
// together so scrolling never has to wait for a JPEG decode or canvas redraw.
;(() => {
  const frame = document.querySelector('#painting')
  const scene = frame.firstElementChild
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const page = document.querySelector('.page')
  const inset = CSS.supports('-webkit-touch-callout', 'none') &&
    CSS.supports('height', '100dvh') && matchMedia('(display-mode: browser)').matches
  if (inset) {
    document.documentElement.classList.add('inset-page')
    page.scrollIntoView({behavior: 'instant'})
  }
  const scroller = inset ? page : document.documentElement
  const timeline = window.ScrollTimeline && new ScrollTimeline({source: scroller})
  const tiles = new Map()
  let width, height, artWidth, artHeight, level, tile, range, pending
  let previous = -1, start, end, fade
  let pivot, viewportWidth, viewportHeight, reducedPageHeight
  let activeDemo, demoHeight
  const clamp = n => Math.max(0, Math.min(1, n))
  function progress(y) {
    if (!pivot) return clamp(y / range)
    if (y <= pivot.y) return clamp(y / pivot.y) * pivot.p
    return pivot.p + clamp((y - pivot.y) / (range - pivot.y)) * (1 - pivot.p)
  }
  function animateCamera() {
    if (!timeline) return
    scene.getAnimations().forEach(a => a.cancel())
    const samples = Array.from({length: 101}, (_, i) => i / 100)
    if (pivot) samples.push(pivot.y / range)
    samples.sort((a, b) => a - b)
    const keys = samples.map(offset => ({
      offset, transform: transform(view(progress(offset * range)))
    }))
    scene.animate(keys, {timeline, fill:'both'})
  }
  function view(p) {
    const t = clamp((p - .26) / .74)
    const center = reduced.matches ? .5 : .505 - .271 * t * t * (3 - 2 * t)
    return {x: center * artWidth - width / 2, y: p * (artHeight - height)}
  }
  function transform({x,y}) {
    return 'translate3d(' + -x + 'px,' + -y + 'px,0)'
  }

  // Responsive summit crops exported from the 30,000px master. Select the
  // smallest one with at least one source pixel per display pixel.
  const crops = [
    ['portrait', .084, [882, 1470]],
    ['tablet', .20, [1500, 2250, 3300]],
    ['landscape', .36, [1680, 2520, 3600, 5040]]
  ]
  let summit, pixelRatio, mobile, motion
  function load(src, x, y, w, h, priority) {
    const img = new Image()
    img.decoding = 'async'
    img.fetchPriority = priority
    img.style.left = x + 'px'
    img.style.top = y + 'px'
    img.style.width = w + 'px'
    img.style.height = h + 'px'
    img.onload = () => img.classList.add('ready')
    img.onerror = () => {
      if (summit === img) {
        summit = false
        schedule()
      }
      if (tiles.get(src) === img) tiles.delete(src)
      img.remove()
    }
    img.src = src
    scene.append(img)
    return img
  }
  function loadSummit() {
    if (reduced.matches) return false
    for (const [name, fraction, sizes] of crops) {
      const w = artWidth * fraction
      if (w < width) continue
      const size = sizes.find(n => n >= w * pixelRatio)
      if (!size) return false
      return load('/babel/' + name + size + '.avif', artWidth * .505 - w / 2, 0,
        w, artWidth * .18, 'high')
    }
    return false
  }

  function update() {
    pending = 0
    const scrollTop = scroller.scrollTop
    const p = progress(scrollTop)
    const here = view(p)
    // Keep the intermediate detail layer underneath the full-resolution tiles.
    // Only fetch it once the visitor starts exploring the painting.
    if (p > 0) scene.classList.add('exploring')
    if (!timeline) {
      scene.style.transform = transform(here)
      if (fade) {
        const amount = clamp(Math.min(scrollTop - start, end - scrollTop) / fade)
        frame.style.filter = amount ? 'blur(' + (8 * amount).toFixed(1) + 'px)' : ''
      }
    }
    // Keep adjacent rows and columns along the actual path, including
    // diagonal movement. Avoid speculative downloads on a cold landing.
    const ahead = view(clamp(p + (p === 0 ? 0 : (p >= previous ? .10 : -.10))))
    previous = p
    const keep = new Set()
    for (const pos of [here, ahead]) {
      // The camera stays horizontally centered for the first 26%.
      // Request only the rows below the summit while it covers the viewport.
      if (pos.y < artWidth * .18 && summit == null) summit = loadSummit()
      const top = summit ? Math.max(pos.y, artWidth * .18) : pos.y
      if (top >= pos.y + height) continue
      for (let r = Math.floor(top / tile); r * tile < pos.y + height && r * tile < artHeight; r++) {
        for (let c = Math.floor(pos.x / tile); c * tile < pos.x + width && c * tile < artWidth; c++) {
          const key = mobile ? '/babel/mobile/' + c + '_' + r + '.webp'
            : '/babel/tower_files/' + level + '/' + c + '_' + r + '.jpeg'
          if (!tiles.has(key)) {
            const x = c * tile, y = r * tile
            tiles.set(key, load(key, x, y, Math.min(tile, artWidth - x),
              Math.min(tile, artHeight - y), pos === here ? 'auto' : 'low'))
          }
          keep.add(key)
        }
      }
    }
    if (summit && p > .55) {
      summit.remove()
      summit = null
    }
    // A small reverse-scroll buffer avoids thrashing at tile boundaries.
    for (const [key, img] of tiles) {
      if (tiles.size <= keep.size + 5) break
      if (!keep.has(key)) {
        if (!img.complete) img.removeAttribute('src')
        img.remove()
        tiles.delete(key)
      }
    }
  }
  function schedule() {
    if (!pending) pending = requestAnimationFrame(update)
  }

  function measure() {
    // Large viewport units stay stable while mobile browser chrome retracts.
    const w = frame.clientWidth, h = frame.clientHeight
    const pageHeight = scroller.scrollHeight
    const nextRange = Math.max(1, pageHeight - scroller.clientHeight)
    const resized = viewportWidth !== scroller.clientWidth || viewportHeight !== scroller.clientHeight ||
      w !== width || h !== height || motion !== reduced.matches
    const rangeChanged = range !== nextRange
    if (resized) {
      viewportWidth = scroller.clientWidth
      viewportHeight = scroller.clientHeight
      reducedPageHeight = pageHeight
      pivot = null
      demoHeight = undefined
    } else if (rangeChanged) {
      // Keep the current camera position when interactive content changes the
      // scroll range, while still reaching both ends of the painting.
      const y = scroller.scrollTop
      pivot = y > 0 && y < Math.min(range, nextRange) ? {y, p: progress(y)} : null
    }
    range = nextRange
    const target = reduced.matches ? Math.max(w, reducedPageHeight * 30000 / 21952) : Math.max(w * 2.85, h * 5.85)
    const ratio = Math.min(devicePixelRatio, 3, 5120 / w)
    const nextLevel = Math.max(0, Math.min(5, Math.ceil(Math.log2(target * ratio / 937.5))))
    // Avoid jumping from 15k to the full 30k scan on 3x phones.
    const portrait = !reduced.matches && nextLevel === 5 && target * ratio <= 17408 && w / h <= .7
    const sourceWidth = portrait ? 17408 : 937.5 * 2 ** nextLevel
    const nextTile = Math.ceil(1024 * target / sourceWidth)
    if (mobile !== portrait || motion !== reduced.matches || ratio !== pixelRatio || w !== width || h !== height || nextLevel !== level || nextTile !== tile) {
      mobile = portrait
      motion = reduced.matches
      pixelRatio = ratio
      summit = null
      width = w
      height = h
      level = nextLevel
      tile = nextTile
      artWidth = tile * sourceWidth / 1024
      artHeight = artWidth * 21952 / 30000
      scene.style.width = artWidth + 'px'
      scene.style.height = artHeight + 'px'
      scene.replaceChildren()
      tiles.clear()
    }
    if (resized || rangeChanged) animateCamera()
    schedule()
  }
  function soften() {
    const demo = [...document.querySelectorAll('.feature')].find(el => el.offsetHeight)
    if (!demo) return
    const box = demo.getBoundingClientRect()
    if (demo !== activeDemo || demoHeight === undefined) {
      activeDemo = demo
      demoHeight = box.height
    }
    // Fade only while the demo intersects the visible foreground. The
    // extra painting beyond Safari's controls isn't part of the demo.
    const viewport = scroller.clientHeight
    const top = box.top + scroller.scrollTop
    start = top - viewport
    end = top + demoHeight
    fade = Math.min(viewport, demoHeight)
    frame.getAnimations().forEach(a => a.cancel())
    if (timeline) {
      const keys = [start, start + fade, end - fade, end].map((y,i) => ({
        offset: clamp(y / range), filter: i === 1 || i === 2 ? 'blur(8px)' : 'none', easing: 'ease-in-out'
      }))
      frame.animate(keys, {timeline, fill:'both'})
    }
  }
  const observer = new ResizeObserver(() => { measure(); soften() })
  observer.observe(frame)
  observer.observe(page)
  observer.observe(document.querySelector('main'))
  observer.observe(document.querySelector('footer'))
  document.querySelectorAll('.feature').forEach(el => observer.observe(el))
  reduced.addEventListener('change', measure)
  const scrollTarget = inset ? page : window
  scrollTarget.addEventListener('scroll', schedule, {passive:true})
  window.addEventListener('resize', measure)
  measure()
})()
