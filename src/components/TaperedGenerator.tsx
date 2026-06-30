'use client'
import { useRef, useEffect, useState, useCallback } from 'react'

const DEFAULTS = { top: 260, bottom: 228, height: 96, radius: 6, coverage: 100 }

const PRESETS = [
  { label: 'Tapered cup',  top: 260, bottom: 228, height: 96,  coverage: 100, radius: 6 },
  { label: 'Jar wrap',     top: 188, bottom: 172, height: 78,  coverage: 92,  radius: 4 },
  { label: 'Bottle label', top: 145, bottom: 120, height: 110, coverage: 88,  radius: 5 },
]

type Values = typeof DEFAULTS

/**
 * Frustum arc-unwrap geometry.
 * r_t = C_t / 2π,  r_b = C_b / 2π
 * Slant height L = √(h² + (r_t - r_b)²)
 * Apex distances: R_b = r_b·L / (r_t - r_b),  R_t = R_b + L
 * Sector angle θ = C_b / R_b  (full 360° wrap)
 */
function computeFrustum(v: Values) {
  const TWO_PI = 2 * Math.PI
  const r_t = v.top    / TWO_PI
  const r_b = v.bottom / TWO_PI
  const h   = v.height
  const L   = Math.sqrt(h * h + (r_t - r_b) ** 2)
  const isCylinder = Math.abs(r_t - r_b) < 0.001
  const R_b = isCylinder ? 1e6 : Math.abs(r_b * L / (r_t - r_b))
  const R_t = R_b + L
  const theta_full = v.bottom / R_b
  const theta      = theta_full * (v.coverage / 100)
  const topW       = v.top    * v.coverage / 100
  const bottomW    = v.bottom * v.coverage / 100
  const sideOffset = Math.abs(topW - bottomW) / 2
  return { r_t, r_b, L, R_b, R_t, theta, topW, bottomW, sideOffset, isCylinder }
}

function drawCanvas(canvas: HTMLCanvasElement, v: Values, dark: boolean) {
  const dpi = window.devicePixelRatio || 1
  const W   = canvas.clientWidth  || 700
  const H   = canvas.clientHeight || 520
  canvas.width  = W * dpi
  canvas.height = H * dpi
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpi, 0, 0, dpi, 0, 0)
  ctx.clearRect(0, 0, W, H)

  const primary  = dark ? '#59a5ae' : '#01696f'
  const fillClr  = dark ? 'rgba(89,165,174,0.13)' : 'rgba(1,105,111,0.11)'
  const textClr  = dark ? '#d7d3cb' : '#28251d'
  const guideClr = dark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)'

  // dot grid
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)'
  for (let x = 0; x < W; x += 24)
    for (let y = 0; y < H; y += 24)
      ctx.fillRect(x + 0.5, y + 0.5, 1, 1)

  const f = computeFrustum(v)

  // Scale to fit canvas
  const pad   = 80
  const scale = Math.min((W - pad * 2) / Math.max(f.topW, f.bottomW, 1), (H - pad * 2) / Math.max(f.L, 1))
  const Rb = f.R_b * scale
  const Rt = f.R_t * scale

  // Apex sits below canvas centre so arcs open upward
  const apexX = W / 2
  const apexY = H / 2 + (Rb + (Rt - Rb) / 2)

  const startAngle = -Math.PI / 2 - f.theta / 2
  const endAngle   = -Math.PI / 2 + f.theta / 2

  const TL = { x: apexX + Rt * Math.cos(startAngle), y: apexY + Rt * Math.sin(startAngle) }
  const TR = { x: apexX + Rt * Math.cos(endAngle),   y: apexY + Rt * Math.sin(endAngle)   }
  const BL = { x: apexX + Rb * Math.cos(startAngle), y: apexY + Rb * Math.sin(startAngle) }

  // --- Label shape ---
  ctx.beginPath()
  ctx.arc(apexX, apexY, Rb, startAngle, endAngle, false)   // bottom arc
  ctx.lineTo(TR.x, TR.y)                                    // right seam
  ctx.arc(apexX, apexY, Rt, endAngle, startAngle, true)    // top arc (reversed)
  ctx.closePath()
  ctx.fillStyle = fillClr
  ctx.fill()
  ctx.strokeStyle = primary
  ctx.lineWidth = 3
  ctx.setLineDash([])
  ctx.stroke()

  // --- Guide arcs ---
  ctx.strokeStyle = guideClr
  ctx.lineWidth = 1.5
  ctx.setLineDash([8, 8])
  ctx.beginPath(); ctx.arc(apexX, apexY, Rt + 22, startAngle, endAngle, false); ctx.stroke()
  ctx.beginPath(); ctx.arc(apexX, apexY, Rb - 22, startAngle, endAngle, false); ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(apexX + (Rb - 28) * Math.cos(startAngle), apexY + (Rb - 28) * Math.sin(startAngle))
  ctx.lineTo(apexX + (Rt + 28) * Math.cos(startAngle), apexY + (Rt + 28) * Math.sin(startAngle))
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(apexX + (Rb - 28) * Math.cos(endAngle), apexY + (Rb - 28) * Math.sin(endAngle))
  ctx.lineTo(apexX + (Rt + 28) * Math.cos(endAngle), apexY + (Rt + 28) * Math.sin(endAngle))
  ctx.stroke()
  ctx.setLineDash([])

  // --- Labels ---
  ctx.fillStyle = textClr
  ctx.font = 'bold 14px system-ui,-apple-system,Arial,sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`Top: ${f.topW.toFixed(1)} mm`, apexX, apexY + (Rt + 42) * Math.sin(-Math.PI / 2))
  ctx.fillText(`Bottom: ${f.bottomW.toFixed(1)} mm`, apexX, apexY + (Rb - 36) * Math.sin(-Math.PI / 2))

  // Height on left seam
  ctx.save()
  ctx.translate((TL.x + BL.x) / 2 - 20, (TL.y + BL.y) / 2)
  ctx.rotate(Math.atan2(TL.y - BL.y, TL.x - BL.x))
  ctx.textAlign = 'center'
  ctx.fillText(`Height: ${v.height.toFixed(1)} mm`, 0, -10)
  ctx.restore()

  // Footer info
  ctx.font = '12px system-ui,-apple-system,Arial,sans-serif'
  ctx.fillStyle = guideClr
  ctx.textAlign = 'left'
  ctx.fillText(`Slant: ${f.L.toFixed(1)} mm  |  Sector: ${(f.theta * 180 / Math.PI).toFixed(1)}°`, 12, H - 12)
}

function buildSVGPath(v: Values, W: number, H: number): string {
  const f     = computeFrustum(v)
  const pad   = 80
  const scale = Math.min((W - pad * 2) / Math.max(f.topW, f.bottomW, 1), (H - pad * 2) / Math.max(f.L, 1))
  const Rb    = f.R_b * scale
  const Rt    = f.R_t * scale
  const apexX = W / 2
  const apexY = H / 2 + (Rb + (Rt - Rb) / 2)
  const sa    = -Math.PI / 2 - f.theta / 2
  const ea    = -Math.PI / 2 + f.theta / 2
  const BL    = { x: apexX + Rb * Math.cos(sa), y: apexY + Rb * Math.sin(sa) }
  const BR    = { x: apexX + Rb * Math.cos(ea), y: apexY + Rb * Math.sin(ea) }
  const TL    = { x: apexX + Rt * Math.cos(sa), y: apexY + Rt * Math.sin(sa) }
  const TR    = { x: apexX + Rt * Math.cos(ea), y: apexY + Rt * Math.sin(ea) }
  const la    = f.theta > Math.PI ? 1 : 0
  return [
    `M ${BL.x.toFixed(2)} ${BL.y.toFixed(2)}`,
    `A ${Rb.toFixed(2)} ${Rb.toFixed(2)} 0 ${la} 1 ${BR.x.toFixed(2)} ${BR.y.toFixed(2)}`,
    `L ${TR.x.toFixed(2)} ${TR.y.toFixed(2)}`,
    `A ${Rt.toFixed(2)} ${Rt.toFixed(2)} 0 ${la} 0 ${TL.x.toFixed(2)} ${TL.y.toFixed(2)}`,
    'Z',
  ].join(' ')
}

export default function TaperedGenerator() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [vals, setVals] = useState<Values>(DEFAULTS)
  const [dark, setDark] = useState(false)
  const [copied, setCopied] = useState(false)

  const f = computeFrustum(vals)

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
    const W = canvasRef.current.clientWidth || 700
    const H = canvasRef.current.clientHeight || 520
    const primary = dark ? '#59a5ae' : '#01696f'
    const pathD = buildSVGPath(vals, W, H)
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
  <rect width="${W}" height="${H}" fill="white"/>
  <!-- Top: ${vals.top.toFixed(1)}mm  Bottom: ${vals.bottom.toFixed(1)}mm  Height: ${vals.height.toFixed(1)}mm  Coverage: ${vals.coverage}% -->
  <!-- Slant: ${f.L.toFixed(2)}mm  Sector: ${(f.theta * 180 / Math.PI).toFixed(2)}deg  Inner R: ${f.R_b.toFixed(2)}mm  Outer R: ${f.R_t.toFixed(2)}mm -->
  <path d="${pathD}" fill="rgba(1,105,111,0.10)" stroke="${primary}" stroke-width="2.5" stroke-linejoin="round"/>
</svg>`
    const blob = new Blob([svg], { type: 'image/svg+xml' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'tapered-label-arc.svg'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  function downloadPNG() {
    if (!canvasRef.current) return
    const a = document.createElement('a')
    a.href = canvasRef.current.toDataURL('image/png')
    a.download = 'tapered-label-arc.png'
    a.click()
  }

  function copySpecs() {
    const text = [
      `Top circumference:    ${vals.top.toFixed(1)} mm`,
      `Bottom circumference: ${vals.bottom.toFixed(1)} mm`,
      `Label height:         ${vals.height.toFixed(1)} mm`,
      `Wrap coverage:        ${vals.coverage}%`,
      `--- Computed ---`,
      `Top arc width:        ${f.topW.toFixed(1)} mm`,
      `Bottom arc width:     ${f.bottomW.toFixed(1)} mm`,
      `Slant height:         ${f.L.toFixed(2)} mm`,
      `Sector angle:         ${(f.theta * 180 / Math.PI).toFixed(2)}°`,
      `Inner arc radius:     ${f.R_b.toFixed(2)} mm`,
      `Outer arc radius:     ${f.R_t.toFixed(2)} mm`,
    ].join('\n')
    navigator.clipboard?.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  const inputClass = `w-full px-3 py-2 rounded-xl border text-sm bg-[var(--bg)] border-black/10 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]`
  const btnPrimary = `px-4 py-2 rounded-full text-sm font-bold bg-[var(--primary)] text-white hover:opacity-90 transition-opacity`
  const btnGhost   = `px-4 py-2 rounded-full text-sm font-bold bg-[var(--surface2)] border border-black/10 dark:border-white/10 hover:bg-[var(--primary-light)] transition-colors`

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] p-4">
      <div className="max-w-6xl mx-auto flex flex-col gap-4">

        <header className="flex justify-between items-center py-2">
          <div>
            <div className="font-bold tracking-widest uppercase text-xs text-[var(--primary)]">Label Draft</div>
            <div className="text-[var(--muted)] text-xs">Frustum arc-unwrap · 360° full wrap</div>
          </div>
          <button onClick={() => setDark(d => !d)} className={btnGhost} aria-label="Toggle dark mode">
            {dark ? '☀' : '☾'}
          </button>
        </header>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-[var(--surface)] rounded-2xl p-8 border border-black/10 dark:border-white/10 shadow-sm">
            <div className="text-xs font-bold tracking-widest uppercase text-[var(--primary)] mb-2">Arc-unwrap geometry</div>
            <h1 className="text-3xl font-bold leading-tight mb-3" style={{fontFamily:'Georgia,serif'}}>Accurate frustum unwrap for full 360° tapered labels.</h1>
            <p className="text-[var(--muted)] text-sm">Top and bottom edges are true circular arcs — not flat lines — so the label lies perfectly flat when wrapped all the way around.</p>
          </div>
          <div className="bg-[var(--surface2)] rounded-2xl p-6 border border-black/10 dark:border-white/10 flex flex-col gap-3">
            <span className="inline-flex px-3 py-1 rounded-full bg-[var(--primary-light)] text-[var(--primary)] text-xs font-bold uppercase tracking-widest w-fit">How it works</span>
            <h2 className="font-bold text-base">Frustum → sector → flat label</h2>
            <ul className="text-sm text-[var(--muted)] list-disc pl-5 space-y-1">
              <li>Cone apex distance is calculated from the taper ratio.</li>
              <li>Sector angle = bottom circumference ÷ inner arc radius.</li>
              <li>Top and bottom edges become circular arcs of different radii.</li>
              <li>Export SVG, print at actual size, cut and test-fit before production.</li>
            </ul>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[400px_1fr] gap-4 items-start">

          <form className="bg-[var(--surface)] rounded-2xl p-5 border border-black/10 dark:border-white/10 shadow-sm flex flex-col gap-5" onSubmit={e=>e.preventDefault()}>
            <div>
              <h2 className="font-bold text-base mb-3">Container inputs <span className="text-[var(--muted)] font-normal text-xs">(mm)</span></h2>
              <div className="grid grid-cols-2 gap-3">
                {(['top','bottom','height','radius'] as const).map(key => (
                  <label key={key} className="flex flex-col gap-1">
                    <span className="text-xs font-bold">
                      {key === 'top' ? 'Top circumference' : key === 'bottom' ? 'Bottom circumference' : key === 'height' ? 'Label height' : 'Corner radius'}
                    </span>
                    <input type="number" step="0.1" min={key === 'radius' ? 0 : 5} value={vals[key]} onChange={e => set(key, e.target.value)} className={inputClass} />
                  </label>
                ))}
              </div>
              <div className="mt-3">
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-bold">Wrap coverage</span>
                  <span className="font-mono text-[var(--primary)] font-bold">{vals.coverage}%</span>
                </div>
                <input type="range" min={25} max={100} step={1} value={vals.coverage} onChange={e => set('coverage', e.target.value)} className="w-full accent-[var(--primary)]" />
                <div className="flex justify-between text-xs text-[var(--muted)] mt-1"><span>Partial wrap</span><span>Full 360°</span></div>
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
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Top arc width',    val: `${f.topW.toFixed(1)} mm` },
                  { label: 'Bottom arc width', val: `${f.bottomW.toFixed(1)} mm` },
                  { label: 'Slant height',     val: `${f.L.toFixed(1)} mm` },
                  { label: 'Sector angle',     val: `${(f.theta * 180 / Math.PI).toFixed(1)}°` },
                  { label: 'Inner radius',     val: `${f.R_b.toFixed(1)} mm` },
                  { label: 'Outer radius',     val: `${f.R_t.toFixed(1)} mm` },
                ].map(m => (
                  <div key={m.label} className="bg-[var(--surface2)] rounded-xl p-3 border border-black/10 dark:border-white/10">
                    <div className="text-xs text-[var(--muted)]">{m.label}</div>
                    <div className="font-bold text-sm font-mono">{m.val}</div>
                  </div>
                ))}
              </div>
            </div>
          </form>

          <div className="bg-[var(--surface)] rounded-2xl p-5 border border-black/10 dark:border-white/10 shadow-sm flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <div>
                <span className="inline-flex px-3 py-1 rounded-full bg-[var(--primary-light)] text-[var(--primary)] text-xs font-bold uppercase tracking-widest">Preview</span>
                <h2 className="font-bold text-base mt-2">Arc-unwrapped frustum label</h2>
              </div>
              <p className="text-xs text-[var(--muted)] max-w-[180px] text-right">Curved edges = true cone arcs · Straight sides = seam lines</p>
            </div>
            <canvas
              ref={canvasRef}
              className="w-full rounded-xl border border-black/10 dark:border-white/10"
              style={{ height: 520, background: dark ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.01)', display: 'block' }}
              aria-label="Arc-unwrapped tapered label canvas preview"
            />
            <p className="text-xs text-[var(--muted)]">
              {vals.coverage}% wrap · sector {(f.theta * 180 / Math.PI).toFixed(1)}° · slant {f.L.toFixed(1)} mm · top arc {f.topW.toFixed(1)} mm · bottom arc {f.bottomW.toFixed(1)} mm
            </p>
          </div>
        </div>

        <div className="bg-[var(--surface)] rounded-2xl p-5 border border-black/10 dark:border-white/10 shadow-sm">
          <h2 className="font-bold text-base mb-3">Notes & FAQs</h2>
          <div className="flex flex-col gap-2">
            {[
              ['Why are the top and bottom edges curved?', 'A tapered container is a truncated cone (frustum). When you unroll it flat, the edges become circular arcs — not straight lines. Straight lines would cause the label to buckle when wrapped 360°.'],
              ['What is the sector angle?', 'The sector angle is how wide the unwrapped cone slice is. For 100% coverage it equals (bottom circumference / inner arc radius) × (180/π). Partial coverage scales it proportionally.'],
              ['How do I use the SVG?', 'Open in Inkscape or Illustrator, place artwork inside the arc shape, print at 100% actual size, cut along the outer path, and test-fit before production.'],
              ['What if top and bottom are equal?', 'Equal circumferences = cylinder, no taper. The inner arc radius becomes very large and the shape approaches a rectangle — which is correct.'],
            ].map(([q, a]) => (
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
