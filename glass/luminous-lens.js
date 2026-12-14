import { drawGlassLens } from './draw-glass-lens.js'
const { min, max, sin, cos, PI } = Math
const tau = 2 * PI
const sheet = (width, height) => {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c
}
export function glow(g, x, y, r, c, opacity = 1, ratio = 1) {
  g.save()
  g.translate(x, y)
  g.scale(1, ratio)
  const fill = g.createRadialGradient(0, 0, 0, 0, 0, r)
  fill.addColorStop(0, c)
  fill.addColorStop(0.27, c + '8c')
  fill.addColorStop(0.6, c + '27')
  fill.addColorStop(1, c + '00')
  g.fillStyle = fill
  g.globalAlpha = Math.min(1, g.globalAlpha * opacity)
  g.fillRect(-r, -r, 2 * r, 2 * r)
  g.restore()
}
export function star(g, x, y, r, c) {
  glow(g, x, y, r * 1.3, c, 0.55)
  glow(g, x, y, r * 1.7, c, 0.9, 0.022)
  glow(g, x, y, r * 0.052, c, 0.96, 16)
  glow(g, x, y, r * 0.22, '#ffffff', 1)
}
function rim(g, r, width, from, to, color, power = 1, blur = 0) {
  g.save()
  g.globalAlpha *= power
  g.strokeStyle = color
  g.lineWidth = width
  if (blur) {
    g.shadowColor = color
    g.shadowBlur = blur
  }
  g.beginPath()
  g.arc(0, 0, r, from, to)
  g.stroke()
  g.restore()
}
function grade(g, x, y, r, stops) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, r)
  for (const [loc, c] of stops) gradient.addColorStop(loc, c)
  g.fillStyle = gradient
  g.fillRect(-r * 2, -r * 2, 4 * r, 4 * r)
}
function optic(scene, x, y, r, fast) {
  // Downsample only the sampling pass. Keep the polished contours at display resolution.
  const size = Math.ceil(min(fast ? 168 : 460, r * 2) * 0.5) * 2
  const c = scene.sample?.width === size ? scene.sample : sheet(size, size),
    context = c.getContext('2d', { willReadFrequently: true })
  scene.sample = c
  context.clearRect(0, 0, size, size)
  context.drawImage(scene.source, x - r, y - r, r * 2, r * 2, 0, 0, size, size)
  const snapshot = context.getImageData(0, 0, size, size)
  drawGlassLens(context, snapshot, {
    x: 0,
    y: 0,
    width: size,
    height: size,
    shape: 'round',
    edge: 'smooth',
    refraction: scene.refraction,
    reflection: [244, 237, 255],
  })
  return c
}
function glass(scene, x, y, r, fast) {
  const { edge, tone, hot, shine, bloom } = scene
  const s = Math.ceil(r * 1.6),
    c = scene.lens?.width === s * 2 ? scene.lens : sheet(s * 2, s * 2),
    g = c.getContext('2d')
  g.resetTransform()
  g.globalCompositeOperation = 'source-over'
  g.clearRect(0, 0, s * 2, s * 2)
  g.translate(s, s)
  g.save()
  g.beginPath()
  g.arc(0, 0, max(0, r - 0.2), 0, tau)
  g.clip()
  g.fillStyle = 'black'
  g.fillRect(-r, -r, 2 * r, 2 * r)
  const refracted = optic(scene, x, y, r, fast)
  g.drawImage(refracted, -r, -r, r * 2, r * 2)
  grade(g, 0, 0, r, [
    [0, '#00000000'],
    [0.68, '#0b002612'],
    [0.86, '#00000c8a'],
    [0.948, '#000000c0'],
    [0.986, '#05022122'],
    [1, '#00000000'],
  ])
  g.globalCompositeOperation = 'lighter'
  grade(g, 0, 0, r, [
    [0, edge + '00'],
    [0.65, edge + '0c'],
    [0.83, edge + '25'],
    [0.89, edge + '0f'],
    [0.94, tone + '63'],
    [0.958, tone + '25'],
    [0.985, hot + 'ab'],
    [1, '#ffffff35'],
  ])
  g.save()
  g.globalAlpha = Math.min(1, bloom)
  glow(g, -r * 0.5, -r * 0.83, r * 1.03, edge, 0.7)
  glow(g, r * 0.64, r * 0.59, r * 0.93, tone, 0.83)
  glow(g, 0.25 * r, 0.98 * r, 1.09 * r, hot, 0.67, 0.43)
  g.restore()
  g.save()
  g.globalAlpha = shine
  // The two reflections have different radii and incidence angles.
  g.save()
  g.rotate(-0.4)
  grade(g, 0, r * 0.23, r * 1.18, [
    [0, '#ffffff00'],
    [0.65, '#ffffff00'],
    [0.9, '#e5e6ff27'],
    [0.975, '#ffffff50'],
    [0.981, '#dbe3ff05'],
    [1, '#ffffff00'],
  ])
  g.restore()
  g.save()
  g.rotate(0.57)
  grade(g, 0, -r * 0.12, r * 1.08, [
    [0, '#ffffff00'],
    [0.88, '#ffffff00'],
    [0.98, hot + '51'],
    [0.984, '#fffeee8a'],
    [0.986, tone + '00'],
    [1, tone + '00'],
  ])
  g.restore()
  for (let k = 0; k < 3; k++) {
    g.save()
    g.translate(r * 0.017 * (k + 1), r * 0.014 * k)
    rim(
      g,
      r * (0.924 - 0.016 * k),
      max(0.5, r * 0.003),
      3.1 + k * 0.09,
      4.3 + k * 0.15,
      ['#ff513a', '#68ffdd', '#9285ff'][k],
      0.82,
    )
    g.restore()
  }
  g.restore()
  g.restore()
  g.globalCompositeOperation = 'lighter'
  if (!scene.polish || scene.polish.width !== s * 2) {
    const polish = sheet(s * 2, s * 2),
      p = polish.getContext('2d')
    p.translate(s, s)
    p.globalCompositeOperation = 'lighter'
    finish(p, r, tone, hot, edge, shine, bloom)
    scene.polish = polish
  }
  g.drawImage(scene.polish, -s, -s)
  return c
}
function finish(g, r, tone, hot, edge, shine, bloom) {
  // Continuous thin-film rim with varying specular intensity.
  const ring = g.createConicGradient(0.08, 0, 0)
  for (const [i, color] of [
    [0, tone],
    [0.105, '#fff4d9'],
    [0.17, hot],
    [0.275, tone],
    [0.39, edge],
    [0.47, '#bebaff'],
    [0.55, edge],
    [0.62, '#fffcff'],
    [0.707, '#9181ff'],
    [0.78, edge],
    [0.94, hot],
    [1, tone],
  ])
    ring.addColorStop(i, color)
  rim(g, r * 0.998, r * 0.037, 0, tau, tone, 0.52 * bloom, r * 0.15)
  rim(g, r * 0.996, r * 0.014, 0, tau, ring, 1)
  rim(g, r * 1.004, max(0.7, r * 0.003), 0, tau, '#ffffff', 0.87)
  rim(g, r * 0.978, max(0.8, r * 0.0035), 0, tau, ring, 0.78)
  g.globalAlpha = shine
  for (const [a, len, col] of [
    [3.98, 0.43, '#ebecff'],
    [0.84, 0.72, hot],
    [1.83, 0.32, tone],
    [5.84, 0.24, edge],
  ]) {
    for (let k = 1; k < 11; k++) {
      rim(
        g,
        r * (0.991 - 0.0008 * k),
        r * 0.0026 * k,
        a - len / k,
        a + len / k,
        col,
        0.24,
        r * 0.024 * k * bloom,
      )
    }
  }
}

const tintPattern = /^#[0-9a-f]{6}$/i
/**
 * One instance per illuminated loupe. Pixel coordinates refer to the backing
 * surface. The source must be a separate, origin-clean matte canvas.
 * Pass a new revision when mutating it. The clock is in seconds.
 */
export function createLuminousLens() {
  const cache = {}
  return function render(g, source, options) {
    const {
      x,
      y,
      radius: r,
      refraction = 1,
      bloom = 1,
      shine = 1,
      tone = '#ff208e',
      edge = '#9034ff',
      hot = '#ff895d',
      time: t = 0,
      angle = 0,
      spark = 0,
      fast = false,
      revision = 0,
    } = options
    if (
      ![x, y, r, t, angle, spark, refraction, bloom, shine].every(Number.isFinite) ||
      r <= 0 ||
      refraction < 0 ||
      refraction > 2 ||
      bloom < 0 ||
      bloom > 1.8 ||
      shine < 0 ||
      shine > 1 ||
      spark < 0 ||
      spark > 1
    )
      throw new RangeError('Invalid luminous lens settings')
    if (
      ![tone, edge, hot].every(
        (color) => typeof color === 'string' && tintPattern.test(color),
      )
    )
      throw new TypeError('Use six-digit hex colors')
    if (
      source === g.canvas ||
      !source ||
      source.width !== g.canvas.width ||
      source.height !== g.canvas.height
    )
      throw new TypeError('Use a separate source at destination resolution')
    const key = [tone, edge, hot, r, shine, bloom].join('/')
    if (cache.key !== key) cache.polish = null
    if (
      !cache.lens ||
      cache.source !== source ||
      cache.revision !== revision ||
      cache.key !== key ||
      cache.x !== x ||
      cache.y !== y ||
      cache.refraction !== refraction ||
      cache.fast !== fast
    ) {
      Object.assign(cache, {
        source,
        revision,
        key,
        x,
        y,
        tone,
        edge,
        hot,
        refraction,
        shine,
        bloom,
        fast,
      })
      try {
        cache.lens = glass(cache, x, y, r, fast)
      } catch (error) {
        cache.lens = null
        throw error
      }
    }
    const pulse = 0.5 + 0.5 * sin(t * 1.35)
    g.save()
    g.resetTransform()
    g.globalCompositeOperation = 'lighter'
    const light = tone
    glow(
      g,
      x + r * 0.64,
      y + r * 0.73,
      r * 1.05,
      light,
      Math.min(1, bloom * (0.66 + 0.08 * pulse)),
    )
    glow(g, x - r * 0.62, y - r * 0.72, r * 0.92, edge, 0.54 * bloom)
    g.save()
    g.translate(x, y)
    rim(g, r, r * 0.07, 0, tau, edge, Math.min(1, 0.67 * bloom), r * 0.27)
    rim(g, r, r * 0.034, 0, tau, tone, Math.min(1, 0.96 * bloom), r * 0.095)
    rim(g, r, r * 0.015, 0, tau, hot, Math.min(1, 0.9 * bloom), r * 0.06)
    g.restore()
    const lens = cache.lens
    g.globalCompositeOperation = 'source-over'
    g.drawImage(lens, x - lens.width / 2, y - lens.height / 2)
    g.globalCompositeOperation = 'lighter'
    const phi = angle
    g.globalAlpha = shine * Math.min(1, bloom)
    for (const [a, size, color] of [
      [3.99 + 0.06 * sin(t * 0.58) + phi, 0.25, '#dfedff'],
      [0.83 + 0.1 * sin(t * 0.46) + phi, 0.36, hot],
      [1.58 - 0.22 * cos(t * 0.62), 0.11, tone],
    ]) {
      const sx = x + r * cos(a),
        sy = y + r * sin(a)
      glow(g, sx, sy, r * size * 1.6, color, 0.47)
      star(g, sx, sy, r * size * (0.68 + 0.3 * pulse), color)
    }
    // Grazing light crosses the bevel as the lens settles.
    if (spark > 0) {
      const a = spark * 2.8 + 0.1
      star(g, x + cos(a) * r, y + sin(a) * r, r * 0.5 * sin(spark * PI), hot)
    }
    g.globalCompositeOperation = 'source-over'
    g.restore()
  }
}
