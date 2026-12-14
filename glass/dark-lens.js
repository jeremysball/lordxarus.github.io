// Dark finishes for the sampled Lustreware lens. All lengths in backing pixels.
import { drawGlassLens } from './draw-glass-lens.js'
import { glow, star } from './luminous-lens.js'
const { min, max, sin, cos, PI, abs, ceil } = Math
const tau = PI * 2
const clamp = (x) => min(1, max(0, x))
function stops(gradient, colors) {
  for (const [p, c] of colors) gradient.addColorStop(p, c)
  return gradient
}
function stroke(g, path, paint, width, alpha = 1) {
  g.save()
  g.strokeStyle = paint
  g.globalAlpha *= clamp(alpha)
  g.lineWidth = width
  g.stroke(path)
  g.restore()
}
function surface(r, b) {
  const path = new Path2D()
  path.roundRect(-r, -b, r * 2, b * 2, b)
  return path
}
function capture(cache, source, o, b) {
  const { x, y, radius: r, fast, refraction, revision } = o
  const key = [x, y, r, b, fast, refraction, revision, source.width, source.height].join('|')
  if (cache.key === key && cache.source === source) return cache.image
  const width = max(2, 2 * ceil(min(r, fast ? 92 : 255))),
    height = 2 * ceil((width * b) / (2 * r))
  const c = cache.image ?? document.createElement('canvas')
  if (c.width !== width || c.height !== height) {
    c.width = width
    c.height = height
  }
  const ctx = c.getContext('2d', { willReadFrequently: true })
  ctx.fillStyle = 'black'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(source, x - r, y - b, 2 * r, 2 * b, 0, 0, width, height)
  drawGlassLens(ctx, ctx.getImageData(0, 0, width, height), {
    x: 0,
    y: 0,
    width,
    height,
    shape: b === r ? 'round' : 'capsule',
    edge: 'smooth',
    refraction,
  })
  Object.assign(cache, { key, source, image: c })
  return c
}
// A spectrum confined to the rim. The black spans separate the two grazing lights.
function crystal(g, path, o) {
  const { radius: r, time: t, tilt, bloom, shine, tone, edge, hot } = o
  const a = tilt * 0.23 + 0.1 * sin(t * 0.62)
  const paint = stops(g.createConicGradient(a, 0, 0), [
    [0, '#100e1b'],
    [0.052, edge],
    [0.095, tone],
    [0.116, hot],
    [0.137, '#fffdf4'],
    [0.149, '#fcfffc'],
    [0.169, tone],
    [0.24, '#181021'],
    [0.288, '#030208'],
    [0.347, edge],
    [0.38, '#b5bef7'],
    [0.393, '#2d1f47'],
    [0.47, '#030409'],
    [0.535, '#28163e'],
    [0.574, edge],
    [0.61, tone],
    [0.641, '#fffff9'],
    [0.663, hot],
    [0.703, edge],
    [0.76, '#070610'],
    [0.84, '#050408'],
    [0.894, '#676883'],
    [0.916, '#c2ceec'],
    [0.955, '#181a24'],
    [1, '#100e1b'],
  ])
  const shade = stops(g.createRadialGradient(0, 0, 0, 0, 0, r), [
    [0, '#010106f3'],
    [0.69, '#020207ed'],
    [0.84, '#030307e7'],
    [0.925, '#020206c8'],
    [0.956, '#02020878'],
    [0.975, '#000003fe'],
    [1, '#040207a1'],
  ])
  g.fillStyle = shade
  g.fill(path)
  g.save()
  g.clip(path)
  g.globalCompositeOperation = 'lighter'
  g.save()
  g.rotate(-0.51 + a)
  g.globalAlpha *= shine
  // Curved reflection of a narrow softbox in the upper face.
  const spec = stops(g.createRadialGradient(0, 1.04 * r, 0, 0, 1.04 * r, 2.14 * r), [
    [0, '#b4c4ff00'],
    [0.65, '#b4c4ff00'],
    [0.78, '#b4c4ff09'],
    [0.845, '#c4bfff21'],
    [0.85, '#eff2ff06'],
    [0.9, '#9395c406'],
    [1, '#b4c4ff00'],
  ])
  g.fillStyle = spec
  g.fillRect(-2 * r, -2 * r, 4 * r, 4 * r)
  g.restore()
  for (const [scale, width, alpha] of [
    [0.904, 0.011, 0.09],
    [0.932, 0.018, 0.19],
    [0.95, 0.005, 0.67],
    [0.962, 0.012, 0.16],
    [0.979, 0.008, 0.72],
    [0.99, 0.017, 0.8],
  ]) {
    g.save()
    g.scale(scale, scale)
    stroke(g, path, paint, max(0.65, width * r), alpha * (0.55 + 0.45 * shine))
    g.restore()
  }
  glow(g, r * 0.68, r * 0.68, r * 0.5, tone, 0.32 * bloom)
  glow(g, -r * 0.56, -r * 0.8, r * 0.39, edge, 0.41 * bloom)
  g.restore()
  g.globalCompositeOperation = 'lighter'
  stroke(g, path, paint, max(0.9, r * 0.009))
  stroke(g, path, '#ffffff', max(0.55, r * 0.002), 0.45 * shine)
  for (const [angle, col, size] of [
    [0.142 * tau + a, tone, 0.23],
    [0.638 * tau + a, edge, 0.17],
  ]) {
    const dx = cos(angle) * r,
      dy = sin(angle) * r
    glow(g, dx, dy, r * 0.52, col, 0.66 * bloom)
    g.save()
    g.globalAlpha *= clamp(shine * bloom)
    star(g, dx, dy, r * size * (1 + 0.25 * sin(t * 1.75 + angle) + o.spark), '#fffdf7')
    g.restore()
  }
}
// A vertical slice through three refracting sheets. Phase offsets displace
// the caustic of each color slightly. The light falls away at the side walls.
const bellTable = Float32Array.from({ length: 4096 }, (_, i) => Math.exp(-((i / 1024) ** 2)))
function bell(x) {
  return bellTable[Math.min(4095, Math.floor(abs(x) * 1024))]
}
function rgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
}
function current(g, o, b, cache) {
  const { radius: r, time: t, tilt, spark, shine, bloom, tone, hot, edge } = o
  const phase = 1.58 * t
  const swing = tilt * 0.25 + spark * 0.1 * sin(spark * 10)
  const amp = 0.142 + 0.024 * cos(1.66 * phase) + 0.052 * abs(tilt) + 0.068 * spark
  const w = min(520, max(36, ceil(r * 2))),
    h = ceil(w * 0.32)
  const c = (cache.wave ??= document.createElement('canvas'))
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
    cache.frame = c.getContext('2d').createImageData(w, h)
  }
  const data = cache.frame.data
  const cool = rgb(edge),
    warm = rgb(hot),
    color = rgb(tone)
  for (let i = 0; i < w; i++) {
    const x = ((i + 0.5) * 2) / w - 1
    const spread = (1 - x * x) ** 2
    const z = amp * spread
    const mid = 0.055 + 0.027 * x * x + swing * x * (1 - x * x)
    const a = mid + z * (-0.87 + 0.33 * sin(4 * x + phase))
    const d = mid + z * (0.92 + 0.32 * sin(5 * x - phase * 1.21))
    const e = mid + z * (0.68 * sin(5.1 * x + phase * 1.32) - 0.18 * cos(2 * x - phase))
    const soft = 0.007 + 0.022 * spread
    const fill = 0.035 + z * 0.82
    const strength = (0.1 + 0.9 * spread) * (0.52 + 0.44 * bloom)
    const focus = bell((x - 0.12 * sin(phase)) / 0.39)
    const gleam = bell((x + 0.4 * cos(phase * 0.82)) / 0.31)
    const shift = 0.5 + 0.5 * sin(6 * x - phase * 0.83)
    const weight = shine * strength
    for (let j = 0, p = 4 * i; j < h; j++, p += 4 * w) {
      const y = ((j + 0.5) / h - 0.5) * 0.86 + 0.06
      const core = bell((y - mid) / fill)
      const haze = bell((y - mid) / (fill + 0.098))
      const lower = bell((y - d) / soft),
        upper = bell((y - a) / soft),
        fold = bell((y - e) / (0.008 + 0.036 * spread))
      const diffuse =
        strength * (81 * core + 38 * haze * bloom + 19 * bell((y - e) / (0.025 + z * 0.46)))
      const white =
        weight * (fold * (33 + 63 * gleam) + lower * 56 * focus + upper * 35 * (1 - focus))
      const caustic =
        weight *
        (bell((y - d + soft) / (0.026 + 0.03 * spread)) * 120 * focus +
          bell((y - a - soft) / 0.046) * 60 * gleam)
      const l = (lower + upper * 0.66) * weight * 149
      const m = weight * 125 * bell((y - e - soft * 0.76) / soft)
      const k = weight * 102 * bell((y - e + soft * 0.65) / soft)
      for (let channel = 0; channel < 3; channel++) {
        const spectral =
          l * (shift * cool[channel] + (1 - shift) * warm[channel]) +
          m * (shift * color[channel] + (1 - shift) * cool[channel]) +
          k * warm[channel]
        data[p + channel] = diffuse + white + caustic + spectral
      }
      data[p + 3] = 255
    }
  }
  c.getContext('2d').putImageData(cache.frame, 0, 0)
  g.save()
  g.globalCompositeOperation = 'lighter'
  g.drawImage(c, -r, -0.37 * b, 2 * r, 0.86 * b)
  g.restore()
}
function liquid(g, path, o, b, cache) {
  const { radius: r, bloom, shine } = o
  g.save()
  g.clip(path)
  const shade = stops(g.createLinearGradient(0, -b, 0, b), [
    [0, '#000004ff'],
    [0.26, '#010104fa'],
    [0.39, '#02020aff'],
    [0.48, '#0d0b12f5'],
    [0.53, '#191328dc'],
    [0.615, '#17132694'],
    [0.82, '#27234332'],
    [1, '#efdeff60'],
  ])
  g.fillStyle = shade
  g.fill(path)
  const bowl = stops(g.createRadialGradient(0, -0.24 * b, 0, 0, -0.24 * b, 1.26 * b), [
    [0, '#fffaff00'],
    [0.81, '#ffefff00'],
    [0.968, '#ffefff1c'],
    [1, '#fffaff38'],
  ])
  g.fillStyle = bowl
  g.fill(path)
  current(g, o, b, cache)
  g.globalCompositeOperation = 'lighter'
  glow(g, 0, b, r * 0.86, '#ffe9ff', 0.34 * bloom, 0.21)
  g.restore()
  const rim = stops(g.createLinearGradient(0, -b, 0, b), [
    [0, '#b4b1dc38'],
    [0.2, '#8687aa22'],
    [0.44, '#d1beea51'],
    [0.53, '#ffffffbf'],
    [0.64, '#efe3ff88'],
    [0.95, '#fbedffdd'],
    [1, '#fffdff'],
  ])
  g.globalCompositeOperation = 'lighter'
  stroke(g, path, rim, max(0.75, r * 0.007), 0.42 + 0.58 * shine)
  g.save()
  g.clip(path)
  stroke(g, path, rim, r * 0.034, 0.24 * shine)
  g.restore()
  glow(g, 0, b, r * 0.7, '#fff7ff', shine * 0.29 * bloom, 0.047)
}
export function createDarkLens() {
  const cache = {}
  return (g, source, options) => {
    const o = {
      finish: 'crystal',
      tone: '#ff356e',
      edge: '#5846ff',
      hot: '#ffbc5c',
      bloom: 1,
      refraction: 1,
      shine: 1,
      tilt: 0,
      spark: 0,
      time: 0,
      fast: false,
      revision: 0,
      ...options,
    }
    const { x, y, radius: r, finish, shine, bloom, refraction, time, tilt, spark } = o
    if (
      !['crystal', 'liquid'].includes(finish) ||
      ![r, x, y, shine, bloom, refraction, time, tilt, spark].every(Number.isFinite) ||
      r <= 0 ||
      shine < 0 ||
      shine > 1 ||
      bloom < 0 ||
      bloom > 1.8 ||
      refraction < 0 ||
      refraction > 2 ||
      abs(tilt) > 1 ||
      spark < 0 ||
      spark > 1
    )
      throw new RangeError('Invalid dark lens settings')
    if (
      ![o.tone, o.edge, o.hot].every(
        (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v),
      )
    )
      throw new TypeError('Use six-digit hex colors')
    if (
      !source ||
      source === g.canvas ||
      source.width !== g.canvas.width ||
      source.height !== g.canvas.height
    )
      throw new TypeError('Use a separate source at destination resolution')
    const b = finish === 'crystal' ? r : r * 0.755
    const image = capture(cache, source, o, b)
    const path = surface(r, b)
    g.save()
    try {
      g.resetTransform()
      g.translate(x, y)
      g.globalCompositeOperation = 'source-over'
      g.save()
      g.shadowBlur = r * 0.23
      g.shadowOffsetY = r * 0.075
      g.shadowColor = '#000000a0'
      g.fillStyle = '#020106'
      g.fill(path)
      g.restore()
      g.save()
      g.clip(path)
      g.drawImage(image, -r, -b, 2 * r, 2 * b)
      g.restore()
      if (finish === 'crystal') crystal(g, path, o)
      else liquid(g, path, o, b, cache)
    } finally {
      g.restore()
    }
  }
}
