export function backdrop(w, h) {
  const sky = document.createElement('canvas')
  sky.width = w
  sky.height = h
  const g = sky.getContext('2d'),
    stars = [],
    ripples = []
  let seed = 71
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const grad = g.createLinearGradient(0, 0, 0, h)
  for (const [p, c] of [
    [0, '#030921'],
    [0.32, '#102454'],
    [0.59, '#255681'],
    [0.76, '#df9090'],
    [0.81, '#ffde9e'],
    [0.815, '#325379'],
    [1, '#040b20'],
  ])
    grad.addColorStop(p, c)
  g.fillStyle = grad
  g.fillRect(0, 0, w, h)
  function halo(x, y, r, color) {
    const glow = g.createRadialGradient(x, y, 0, x, y, r)
    glow.addColorStop(0, color)
    glow.addColorStop(1, 'transparent')
    g.fillStyle = glow
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  g.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 100; i++) {
    const p = rand()
    halo(
      p * w,
      h * (0.5 - p * 0.4 + rand() * 0.26),
      rand() * h * 0.18,
      '#522e850d',
    )
  }
  for (let i = 0; i < (w * h) / 550; i++) {
    const x = rand() * w,
      y = rand() * h * 0.73
    g.fillStyle = 'rgba(188,235,255,' + rand() * 0.63 + ')'
    g.fillRect(x, y, 1, 1)
    if (i % 24 === 0) stars.push([x, y, 1 + rand() * 3])
  }
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < w; i += 2) {
      const x = i / w
      const y =
        h *
        (0.26 +
          0.09 * Math.sin(8 * x + j * 0.8) +
          0.04 * Math.cos(17 * x + j) +
          0.19 * j)
      const ribbon = g.createLinearGradient(0, y - h * 0.25, 0, y)
      ribbon.addColorStop(0, 'transparent')
      ribbon.addColorStop(0.88, j ? '#684fd7' : '#1ee6ab')
      ribbon.addColorStop(1, 'transparent')
      g.globalAlpha =
        (0.04 + 0.24 * Math.abs(x - 0.5) + rand() * 0.035) *
        (1 + 0.36 * Math.sin(x * 19))
      g.fillStyle = ribbon
      g.fillRect(i, y - h * 0.25, 2, h * 0.25)
    }
  }
  g.globalAlpha = 1
  const mx = w * 0.79,
    my = h * 0.343,
    mr = Math.min(h * 0.067, w * 0.083)
  halo(mx, my, mr * 3.6, '#f7af7666')
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = '#fff2c9'
  g.beginPath()
  g.arc(mx, my, mr, 0, 7)
  g.fill()
  g.strokeStyle = '#ffe9ba77'
  g.beginPath()
  g.arc(mx, my, mr * 1.21, 0, 7)
  g.stroke()
  for (let j = 0; j < 4; j++) {
    g.fillStyle = ['#77658a', '#464778', '#1c3056', '#0a1838'][j]
    g.beginPath()
    g.moveTo(0, h * 0.815)
    for (let x = 0; x < w + 4; x += 3) {
      const p = x / w,
        edge = Math.pow(Math.abs(p - 0.5) * 2, 1.7)
      const y =
        0.796 +
        j * 0.01 -
        edge *
          (0.24 -
            j * 0.021 +
            0.08 * Math.sin(18 * p + j * 4) +
            0.026 * Math.sin(52 * p + j * 3) +
            0.017 * rand()) -
        0.035 * Math.sin(p * 10 + j)
      g.lineTo(x, Math.min(0.815, y) * h)
    }
    g.lineTo(w, h * 0.815)
    g.fill()
  }
  for (let i = 0; i < 800; i++) {
    const p = rand()
    ripples.push([
      w * rand(),
      h * (0.815 + p * 0.185),
      rand() * w * 0.04,
      rand() * (1 - p),
    ])
  }
  return (ctx, t) => {
    ctx.drawImage(sky, 0, 0)
    ctx.fillStyle = '#fff4ce'
    for (const [x, y, r] of stars) {
      ctx.globalAlpha = 0.52 + 0.43 * Math.sin(t * 1.6 + x)
      ctx.fillRect(x - r, y, 2 * r, 1)
      ctx.fillRect(x, y - r, 1, 2 * r)
    }
    for (const [x, y, d, a] of ripples) {
      ctx.globalAlpha = a * (0.18 + 0.11 * Math.cos(t * 2 + y))
      ctx.fillStyle = Math.abs(x / w - 0.5) < 0.13 ? '#ffdf99' : '#7edffe'
      ctx.fillRect(x + 5 * Math.sin(y + t), y, d, 1)
    }
    ctx.globalAlpha = 1
  }
}
