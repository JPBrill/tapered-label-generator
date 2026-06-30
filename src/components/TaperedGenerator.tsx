'use client'
import { useRef, useEffect, useState, useCallback } from 'react'

const DEFAULTS = { top: 260, bottom: 228, height: 96, radius: 6, coverage: 100 }

const PRESETS = [
  { label: 'Tapered cup', top: 260, bottom: 228, height: 96, coverage: 100, radius: 6 },
  { label: 'Jar wrap',    top: 188, bottom: 172, height: 78,  coverage: 92,  radius: 4 },
  { label: 'Bottle label',top: 145, bottom: 120, height: 110, coverage: 88,  radius: 5 },
]

type Values = typeof DEFAULTS
type Geometry = {
  topW: number; bottomW: number; sideOffset: number
  sTop: number; sBottom: number; sH: number; sR: number
  cx: number; cy: number; topY: number; bottomY: number
  leftTopX: number; leftBottomX: number
}
type PathPoints = {
  xLT: number; xRT: number; xLB: number; xRB: number
  p1: {x:number;y:number}; p2: {x:number;y:number}
  arc1CP: {x:number;y:number}; arc2end: {x:number;y:number}
  p3: {x:number;y:number}; p4: {x:number;y:number}
  arc3CP: {x:number;y:number}; arc4CP: {x:number;y:number}
  rr: number
}

function clampRadius(r: number, w: number, h: number) {
  return Math.max(0, Math.min(r, w / 2, h / 2))
}

function computeGeometry(v: Values, canvasW: number, canvasH: number): Geometry {
  const topW = v.top * v.coverage / 100
  const bottomW = v.bottom * v.coverage / 100
  const sideOffset = Math.abs(topW - bottomW) / 2
  const maxW = Math.max(topW, bottomW)
  const scale = Math.min(680 / Math.max(maxW, 1), 420 / Math.max(v.height, 1))
  const sTop = topW * scale
  const sBottom = bottomW * scale
  const sH = v.height * scale
  const sR = v.radius * scale
  const cx = canvasW / 2
  const cy = canvasH / 2
  const topY = cy - sH / 2
  const bottomY = cy + sH / 2
  const leftTopX = cx - sTop / 2
  const leftBottomX = cx - sBottom / 2
  return { topW, bottomW, sideOffset, sTop, sBottom, sH, sR, cx, cy, topY, bottomY, leftTopX, leftBottomX }
}

function buildPath(g: Geometry): PathPoints {
  const { leftTopX: xLT, leftBottomX: xLB, sTop: tW, sBottom: bW, topY: yT, bottomY: yB, sR: r } = g
  const xRT = xLT + tW
  const xRB = xLB + bW
  const dx = xLB - xLT
  const dy = yB - yT
  const sl = Math.hypot(dx, dy) || 1
  const ux = dx / sl, uy = dy / sl
  const rr = Math.min(clampRadius(r, tW, Math.abs(yB - yT)), clampRadius(r, bW, Math.abs(yB - yT)))
  return {
    xLT, xRT, xLB, xRB, rr,
    p1: { x: xLT + rr, y: yT },
    p2: { x: xRT - rr, y: yT },
    arc1CP: { x: xRT + ux * rr, y: yT + uy * rr },
    arc2end: { x: xRB - rr, y: yB },
    p3: { x: xRB - rr, y: yB },
    p4: { x: xLB + rr, y: yB },
    arc3CP: { x: xLB - ux * rr, y: yB - uy * rr },
    arc4CP: { x: xLT + ux * rr, y: yT + uy * rr },
  }
}

function drawCanvas(canvas: HTMLCanvasElement, v: Values, dark: boolean) {
  const dpi = window.devicePixelRatio || 1
  const W = canvas.clientWidth
  const H = canvas.clientHeight
  canvas.width = W * dpi
  canvas.height = H * dpi
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpi, 0, 0, dpi, 0, 0)
  ctx.clearRect(0, 0, W, H)

  // grid
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)'
  for (let x = 0; x < W; x += 24) for (let y = 0; y < H; y += 24) ctx.fillRect(x + 0.5, y + 0.5, 1, 1)

  const g = computeGeometry(v, W, H)
  const pp = buildPath(g)
  const primary = dark ? '#59a5ae' : '#01696f'
  const textColor = dark ? '#d7d3cb' : '#28251d'
  const guideColor = dark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.18)'

  // shape fill
  ctx.beginPath()
  ctx.moveTo(pp.p1.x, pp.p1.y)
  ctx.lineTo(pp.p2.x, pp.p2.y)
  ctx.quadraticCurveTo(pp.xRT, g.topY, pp.arc1CP.x, pp.arc1CP.y)
  ctx.lineTo(pp.arc2end.x, pp.arc2end.y)
  ctx.quadraticCurveTo(pp.xRB, g.bottomY, pp.p4.x, pp.p4.y)
  ctx.lineTo(pp.p4.x, pp.p4.y)
  ctx.quadraticCurveTo(pp.xLB, g.bottomY, pp.arc3CP.x, pp.arc3CP.y)
  ctx.lineTo(pp.arc4CP.x, pp.arc4CP.y)
  ctx.quadraticCurveTo(pp.xLT, g.topY, pp.p1.x, pp.p1.y)
  ctx.closePath()
  ctx.fillStyle = dark ? 'rgba(89,165,174,0.15)' : 'rgba(1,105,111,0.12)'
  ctx.fill()
  ctx.strokeStyle = primary
  ctx.lineWidth = 3
  ctx.setLineDash([])
  ctx.stroke()

  // guide lines
  ctx.strokeStyle = guideColor
  ctx.lineWidth = 1.5
  ctx.setLineDash([8, 8])
  ctx.beginPath(); ctx.moveTo(pp.xLT, g.topY - 24); ctx.lineTo(pp.xLT + g.sTop, g.topY - 24); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(pp.xLB, g.bottomY + 24); ctx.lineTo(pp.xLB + g.sBottom, g.bottomY + 24); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(pp.xLT - 32, g.topY); ctx.lineTo(pp.xLB - 32, g.bottomY); ctx.stroke()
  ctx.setLineDash([])

  // dimension labels
  ctx.fillStyle = textColor
  ctx.font = `bold 15px system-ui,-apple-system,Arial,sans-serif`
  ctx.textAlign = 'center'
  ctx.fillText(`Top: ${g.topW.toFixed(1)} mm`, W / 2, g.topY - 36)
  ctx.fillText(`Bottom: ${g.bottomW.toFixed(1)} mm`, W / 2, g.bottomY + 52)
  ctx.save()
  ctx.translate(pp.xLB - 52, g.cy)
  ctx.rotate(-Math.PI / 2)
  ctx.textAlign = 'center'
  ctx.fillText(`Height: ${v.height.toFixed(1)} mm`, 0, 0)
  ctx.restore()
}

export default function TaperedGenerator() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [vals, setVals] = useState<Values>(DEFAULTS)
  const [dark, setDark] = useState(false)
  const [copied, setCopied] = useState(false)

  const g = canvasRef.current
    ? computeGeometry(vals, canvasRef.current.clientWidth || 700, canvasRef.current.clientHeight || 500)
    : null

  const redraw = useCallback(() => {
    if (canvasRef.current) drawCanvas(canvasRef.current, vals, dark)
  }, [vals, dark])

  useEffect(() => { redraw() }, [redraw])

  useEffect(() => {
    const ro = new ResizeObserver(redraw)
    if (canvasRef.current) ro.observe(canvasRef.current)
    return () => ro.disconnect()
  }, [redraw])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  function set(key: keyof Values, raw: string) {
    const n = parseFloat(raw)
    if (!isNaN(n)) setVals(v => ({ ...v, [key]: Math.max(key === 'radius' ? 0 : key === 'coverage' ? 25 : 5, n) }))
  }

  function downloadSVG() {
    if (!canvasRef.current) return
    const W = canvasRef.current.clientWidth
    const H = canvasRef.current.clientHeight
    const geo = computeGeometry(vals, W, H)
    const pp = buildPath(geo)
    const primary = dark ? '#59a5ae' : '#01696f'
    const pathD = `M ${pp.p1.x} ${pp.p1.y} L ${pp.p2.x} ${pp.p2.y} Q ${pp.xRT} ${geo.topY} ${pp.arc1CP.x} ${pp.arc1CP.y} L ${pp.arc2end.x} ${pp.arc2end.y} Q ${pp.xRB} ${geo.bottomY} ${pp.p4.x} ${pp.p4.y} Q ${pp.xLB} ${geo.bottomY} ${pp.arc3CP.x} ${pp.arc3CP.y} L ${pp.arc4CP.x} ${pp.arc4CP.y} Q ${pp.xLT} ${geo.topY} ${pp.p1.x} ${pp.p1.y} Z`
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="white"/><path d="${pathD}" fill="rgba(1,105,111,0.12)" stroke="${primary}" stroke-width="3"/><line x1="${pp.xLT}" y1="${geo.topY-24}" x2="${pp.xLT+geo.sTop}" y2="${geo.topY-24}" stroke="rgba(0,0,0,0.2)" stroke-dasharray="8 8"/><line x1="${pp.xLB}" y1="${geo.bottomY+24}" x2="${pp.xLB+geo.sBottom}" y2="${geo.bottomY+24}" stroke="rgba(0,0,0,0.2)" stroke-dasharray="8 8"/><text x="${W/2}" y="${geo.topY-38}" text-anchor="middle" font-size="15" font-family="Arial">Top: ${geo.topW.toFixed(1)} mm</text><text x="${W/2}" y="${geo.bottomY+54}" text-anchor="middle" font-size="15" font-family="Arial">Bottom: ${geo.bottomW.toFixed(1)} mm</text></svg>`
    const blob = new Blob([svg], { type: 'image/svg+xml' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'tapered-label.svg'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  function downloadPNG() {
    if (!canvasRef.current) return
    const a = document.createElement('a'); a.href = canvasRef.current.toDataURL('image/png'); a.download = 'tapered-label.png'; a.click()
  }

  function copySpecs() {
    const text = `Top circumference: ${vals.top.toFixed(1)} mm\nBottom circumference: ${vals.bottom.toFixed(1)} mm\nHeight: ${vals.height.toFixed(1)} mm\nWrap coverage: ${vals.coverage}%\nCorner radius: ${vals.radius.toFixed(1)} mm\nTop width: ${g?.topW.toFixed(1)} mm\nBottom width: ${g?.bottomW.toFixed(1)} mm`
    navigator.clipboard?.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  const inputClass = `w-full px-3 py-2 rounded-xl border text-sm bg-[var(--bg)] border-black/10 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]`
  const btnPrimary = `px-4 py-2 rounded-full text-sm font-bold bg-[var(--primary)] text-white hover:opacity-90 transition-opacity`
  const btnGhost = `px-4 py-2 rounded-full text-sm font-bold bg-[var(--surface2)] border border-black/10 dark:border-white/10 hover:bg-[var(--primary-light)] transition-colors`

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] p-4">
      <div className="max-w-6xl mx-auto flex flex-col gap-4">

        {/* Topbar */}
        <header className="flex justify-between items-center py-2">
          <div>
            <div className="font-bold tracking-widest uppercase text-xs text-[var(--primary)]">Label Draft</div>
            <div className="text-[var(--muted)] text-xs">Tapered label generator</div>
          </div>
          <button onClick={() => setDark(d => !d)} className={btnGhost} aria-label="Toggle dark mode">
            {dark ? '☀' : '☾'}
          </button>
        </header>

        {/* Hero */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[var(--surface)] rounded-2xl p-8 border border-black/10 dark:border-white/10 shadow-sm">
            <div className="text-xs font-bold tracking-widest uppercase text-[var(--primary)] mb-2">Single-page replica</div>
            <h1 className="text-3xl font-bold leading-tight mb-3" style={{fontFamily:'Georgia,serif'}}>Tapered label geometry with live canvas preview.</h1>
            <p className="text-[var(--muted)] text-sm">Enter top &amp; bottom circumference, height, wrap coverage and corner radius. The canvas redraws the flattened label shape in real-time.</p>
          </div>
          <div className="bg-[var(--surface2)] rounded-2xl p-6 border border-black/10 dark:border-white/10 flex flex-col gap-3">
            <span className="inline-flex px-3 py-1 rounded-full bg-[var(--primary-light)] text-[var(--primary)] text-xs font-bold uppercase tracking-widest w-fit">Fit workflow</span>
            <h2 className="font-bold text-lg">Use a paper test before printing finished labels.</h2>
            <ul className="text-sm text-[var(--muted)] list-disc pl-5 space-y-1">
              <li>Measure the actual wrap lines on the container.</li>
              <li>Print at actual size to avoid scaling errors.</li>
              <li>Cut and dry-fit before production.</li>
            </ul>
          </div>
        </div>

        {/* Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-4 items-start">

          {/* Controls */}
          <form className="bg-[var(--surface)] rounded-2xl p-5 border border-black/10 dark:border-white/10 shadow-sm flex flex-col gap-5" onSubmit={e=>e.preventDefault()}>
            <div>
              <h2 className="font-bold text-base mb-3">Container inputs <span className="text-[var(--muted)] font-normal text-xs">(mm except coverage)</span></h2>
              <div className="grid grid-cols-2 gap-3">
                {(['top','bottom','height','radius'] as const).map(key => (
                  <label key={key} className="flex flex-col gap-1">
                    <span className="text-xs font-bold capitalize">{key === 'top' ? 'Top circumference' : key === 'bottom' ? 'Bottom circumference' : key === 'height' ? 'Label height' : 'Corner radius'}</span>
                    <input type="number" step="0.1" min={key === 'radius' ? 0 : 5} value={vals[key]} onChange={e => set(key, e.target.value)} className={inputClass} />
                  </label>
                ))}
              </div>
              <div className="mt-3">
                <div className="flex justify-between text-xs mb-1"><span className="font-bold">Wrap coverage</span><span className="font-mono text-[var(--primary)] font-bold">{vals.coverage}%</span></div>
                <input type="range" min={25} max={100} step={1} value={vals.coverage} onChange={e => set('coverage', e.target.value)} className="w-full accent-[var(--primary)]" />
                <div className="flex justify-between text-xs text-[var(--muted)] mt-1"><span>Partial wrap</span><span>Full wrap</span></div>
              </div>
            </div>

            <div>
              <h2 className="font-bold text-base mb-2">Quick presets</h2>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map(p => (
                  <button key={p.label} type="button" onClick={() => setVals(p)} className={btnGhost}>{p.label}</button>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-bold text-base mb-2">Export</h2>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={downloadPNG} className={btnPrimary}>Download PNG</button>
                <button type="button" onClick={downloadSVG} className={btnGhost}>Download SVG</button>
              </div>
              <div className="grid grid-cols-2 gap-2 mt-2">
                <button type="button" onClick={copySpecs} className={btnGhost}>{copied ? '✓ Copied!' : 'Copy specs'}</button>
                <button type="button" onClick={() => setVals(DEFAULTS)} className={btnGhost}>Reset</button>
              </div>
            </div>

            <div>
              <h2 className="font-bold text-base mb-2">Computed dimensions</h2>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { label: 'Top width', val: g ? `${g.topW.toFixed(1)} mm` : '—' },
                  { label: 'Bottom width', val: g ? `${g.bottomW.toFixed(1)} mm` : '—' },
                  { label: 'Side offset', val: g ? `${g.sideOffset.toFixed(1)} mm` : '—' },
                ].map(m => (
                  <div key={m.label} className="bg-[var(--surface2)] rounded-xl p-3 border border-black/10 dark:border-white/10">
                    <div className="text-xs text-[var(--muted)]">{m.label}</div>
                    <div className="font-bold text-sm font-mono">{m.val}</div>
                  </div>
                ))}
              </div>
            </div>
          </form>

          {/* Canvas */}
          <div className="bg-[var(--surface)] rounded-2xl p-5 border border-black/10 dark:border-white/10 shadow-sm flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <div>
                <span className="inline-flex px-3 py-1 rounded-full bg-[var(--primary-light)] text-[var(--primary)] text-xs font-bold uppercase tracking-widest">Preview</span>
                <h2 className="font-bold text-base mt-2">Flattened tapered label</h2>
              </div>
              <p className="text-xs text-[var(--muted)] max-w-[160px] text-right">Solid line = cut line · Dashed = measured widths</p>
            </div>
            <canvas
              ref={canvasRef}
              className="w-full rounded-xl border border-black/10 dark:border-white/10"
              style={{ height: 520, background: dark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)', display:'block' }}
              aria-label="Tapered label canvas preview"
            />
            <p className="text-xs text-[var(--muted)]">
              {vals.coverage}% wrap · top {g?.topW.toFixed(1)} mm · bottom {g?.bottomW.toFixed(1)} mm · height {vals.height.toFixed(1)} mm
            </p>
          </div>
        </div>

        {/* FAQ */}
        <div className="bg-[var(--surface)] rounded-2xl p-5 border border-black/10 dark:border-white/10 shadow-sm">
          <h2 className="font-bold text-base mb-3">Notes &amp; FAQs</h2>
          <div className="flex flex-col gap-2">
            {[
              ['What does this replica reproduce?', 'It reproduces the core generator workflow: measurements, live canvas shape calculation, and export actions.'],
              ['How is the shape calculated?', 'Top and bottom widths come from circumference × coverage. The side walls connect as a symmetric tapered outline with optional rounded corners using quadratic bezier curves.'],
              ['What is the safest print workflow?', 'Export the SVG or PNG, print at actual size, cut the outline, and test-fit on the real container before production.'],
            ].map(([q,a]) => (
              <details key={q} className="bg-[var(--surface2)] rounded-xl p-4 border border-black/10 dark:border-white/10">
                <summary className="cursor-pointer font-bold text-sm">{q}</summary>
                <p className="text-sm text-[var(--muted)] mt-2">{a}</p>
              </details>
            ))}
          </div>
        </div>

      </div>
    </div>
  )
}
