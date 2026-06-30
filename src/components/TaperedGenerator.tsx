'use client'
import { useRef, useEffect, useState, useCallback } from 'react'

const DEFAULTS = { top: 260, bottom: 228, height: 96, radius: 6, coverage: 100 }

const PRESETS = [
  { label: 'Tapered cup',  top: 260, bottom: 228, height: 96,  coverage: 100, radius: 6 },
  { label: 'Jar wrap',     top: 188, bottom: 172, height: 78,  coverage: 92,  radius: 4 },
  { label: 'Bottle label', top: 145, bottom: 120, height: 110, coverage: 88,  radius: 5 },
]

type Values = typeof DEFAULTS

function computeFrustum(v: Values) {
  const TWO_PI = 2 * Math.PI
  const r_t = v.top    / TWO_PI
  const r_b = v.bottom / TWO_PI
  const h   = v.height
  const L   = Math.sqrt(h * h + (r_t - r_b) ** 2)
  const isCylinder = Math.abs(r_t - r_b) < 0.001
  const R_b = isCylinder ? 1e6 : Math.abs(r_b * L / (r_t - r_b))
  const R_t = R_b + L
  const theta   = (v.bottom / R_b) * (v.coverage / 100)
  const topW    = v.top    * v.coverage / 100
  const bottomW = v.bottom * v.coverage / 100
  const sideOffset = Math.abs(topW - bottomW) / 2
  return { r_t, r_b, L, R_b, R_t, theta, topW, bottomW, sideOffset, isCylinder }
}

function drawCanvas(
  canvas: HTMLCanvasElement,
  v: Values,
  bgColor: string,
  uploadedImage: HTMLImageElement | null
) {
  const dpi = window.devicePixelRatio || 1
  const W   = canvas.clientWidth  || 700
  const H   = canvas.clientHeight || 520
  canvas.width  = W * dpi
  canvas.height = H * dpi
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpi, 0, 0, dpi, 0, 0)

  ctx.fillStyle = bgColor
  ctx.fillRect(0, 0, W, H)

  ctx.fillStyle = 'rgba(255,255,255,0.03)'
  for (let x = 0; x < W; x += 24)
    for (let y = 0; y < H; y += 24)
      ctx.fillRect(x + 0.5, y + 0.5, 1, 1)

  const f = computeFrustum(v)
  const pad   = 80
  const scale = Math.min((W - pad * 2) / Math.max(f.topW, f.bottomW, 1), (H - pad * 2) / Math.max(f.L, 1))
  const Rb = f.R_b * scale
  const Rt = f.R_t * scale
  const apexX = W / 2
  const apexY = H / 2 + (Rb + (Rt - Rb) / 2)
  const startAngle = -Math.PI / 2 - f.theta / 2
  const endAngle   = -Math.PI / 2 + f.theta / 2

  const TL = { x: apexX + Rt * Math.cos(startAngle), y: apexY + Rt * Math.sin(startAngle) }
  const TR = { x: apexX + Rt * Math.cos(endAngle),   y: apexY + Rt * Math.sin(endAngle)   }
  const BL = { x: apexX + Rb * Math.cos(startAngle), y: apexY + Rb * Math.sin(startAngle) }

  ctx.save()
  ctx.beginPath()
  ctx.arc(apexX, apexY, Rb, startAngle, endAngle, false)
  ctx.lineTo(TR.x, TR.y)
  ctx.arc(apexX, apexY, Rt, endAngle, startAngle, true)
  ctx.closePath()

  if (uploadedImage) {
    ctx.clip()
    const bboxTop  = apexY - Rt
    const bboxLeft = apexX - Rt
    const bboxSize = Rt * 2
    ctx.drawImage(uploadedImage, bboxLeft, bboxTop, bboxSize, bboxSize)
  } else {
    ctx.fillStyle = 'rgba(201,168,76,0.06)'
    ctx.fill()
  }
  ctx.restore()

  ctx.beginPath()
  ctx.arc(apexX, apexY, Rb, startAngle, endAngle, false)
  ctx.lineTo(TR.x, TR.y)
  ctx.arc(apexX, apexY, Rt, endAngle, startAngle, true)
  ctx.closePath()
  ctx.strokeStyle = '#c9a84c'
  ctx.lineWidth = 2.5
  ctx.setLineDash([])
  ctx.stroke()

  ctx.strokeStyle = 'rgba(201,168,76,0.25)'
  ctx.lineWidth = 1.2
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

  ctx.fillStyle = '#c9a84c'
  ctx.font = 'bold 14px system-ui,-apple-system,Arial,sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(`Top: ${f.topW.toFixed(1)} mm`, apexX, apexY + (Rt + 42) * Math.sin(-Math.PI / 2))
  ctx.fillText(`Bottom: ${f.bottomW.toFixed(1)} mm`, apexX, apexY + (Rb - 36) * Math.sin(-Math.PI / 2))
  ctx.save()
  ctx.translate((TL.x + BL.x) / 2 - 20, (TL.y + BL.y) / 2)
  ctx.rotate(Math.atan2(TL.y - BL.y, TL.x - BL.x))
  ctx.textAlign = 'center'
  ctx.fillText(`Height: ${v.height.toFixed(1)} mm`, 0, -10)
  ctx.restore()
  ctx.font = '11px system-ui,-apple-system,Arial,sans-serif'
  ctx.fillStyle = 'rgba(201,168,76,0.45)'
  ctx.textAlign = 'left'
  ctx.fillText(`Slant: ${f.L.toFixed(1)} mm  |  Sector: ${(f.theta * 180 / Math.PI).toFixed(1)}°`, 12, H - 12)
}

export default function TaperedGenerator() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef   = useRef<HTMLInputElement>(null)
  const [vals, setVals]       = useState<Values>(DEFAULTS)
  const [bgColor, setBgColor] = useState('#000000')
  const [uploadedImage, setUploadedImage] = useState<HTMLImageElement | null>(null)
  const [copied, setCopied]   = useState(false)

  const f = computeFrustum(vals)

  const redraw = useCallback(() => {
    if (canvasRef.current) drawCanvas(canvasRef.current, vals, bgColor, uploadedImage)
  }, [vals, bgColor, uploadedImage])

  useEffect(() => { redraw() }, [redraw])
  useEffect(() => {
    const ro = new ResizeObserver(redraw)
    if (canvasRef.current) ro.observe(canvasRef.current)
    return () => ro.disconnect()
  }, [redraw])

  function set(key: keyof Values, raw: string) {
    const n = parseFloat(raw)
    if (!isNaN(n)) setVals(v => ({ ...v, [key]: Math.max(key === 'radius' ? 0 : key === 'coverage' ? 25 : 5, n) }))
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => { setUploadedImage(img); URL.revokeObjectURL(url) }
    img.src = url
  }

  function clearImage() {
    setUploadedImage(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  function downloadPNG() {
    if (!canvasRef.current) return
    const a = document.createElement('a')
    a.href = canvasRef.current.toDataURL('image/png')
    a.download = 'tapered-label.png'
    a.click()
  }

  function copySpecs() {
    const text = [
      `Top circumference:    ${vals.top.toFixed(1)} mm`,
      `Bottom circumference: ${vals.bottom.toFixed(1)} mm`,
      `Label height:         ${vals.height.toFixed(1)} mm`,
      `Wrap coverage:        ${vals.coverage}%`,
      `Background colour:    ${bgColor}`,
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

  const inputClass = `w-full px-3 py-2 rounded-xl border text-sm bg-[#0f0f0f] border-[#c9a84c]/20 text-[#e8e2d4] focus:outline-none focus:ring-2 focus:ring-[#c9a84c]`
  const btnPrimary = `px-4 py-2 rounded-full text-sm font-bold bg-[#c9a84c] text-black hover:opacity-90 transition-opacity`
  const btnGhost   = `px-4 py-2 rounded-full text-sm font-bold bg-[#181818] border border-[#c9a84c]/30 text-[#c9a84c] hover:bg-[#c9a84c]/10 transition-colors`
  const BG_SWATCHES = ['#000000','#0a0a0a','#1a1a1a','#ffffff','#f5f0e8','#1a2a1a','#0d1a2a','#2a0d0d']

  return (
    <div className="min-h-screen bg-black text-[#e8e2d4] p-4">
      <div className="max-w-6xl mx-auto flex flex-col gap-4">

        <header className="py-2">
          <div className="font-bold tracking-widest uppercase text-xs text-[#c9a84c]">CBD Releaf</div>
          <div className="text-[#888077] text-xs">Tapered label generator · 360° arc-unwrap</div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-4 items-start">

          <form className="bg-[#111] rounded-2xl p-5 border border-[#c9a84c]/20 flex flex-col gap-5" onSubmit={e=>e.preventDefault()}>

            <div>
              <h2 className="font-bold text-base mb-3 text-[#c9a84c]">Label artwork</h2>
              <div
                className="border-2 border-dashed border-[#c9a84c]/30 rounded-xl p-6 text-center cursor-pointer hover:border-[#c9a84c]/60 transition-colors"
                onClick={() => fileRef.current?.click()}
              >
                {uploadedImage ? (
                  <div className="flex flex-col items-center gap-2">
                    <div className="text-[#c9a84c] text-2xl">✓</div>
                    <div className="text-sm font-bold text-[#c9a84c]">Image loaded</div>
                    <div className="text-xs text-[#888077]">Click to replace</div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <div className="text-[#c9a84c]/40 text-3xl">↑</div>
                    <div className="text-sm font-bold">Upload label image</div>
                    <div className="text-xs text-[#888077]">PNG · JPG · SVG — clipped to label shape</div>
                  </div>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
              {uploadedImage && (
                <button type="button" onClick={clearImage} className={`${btnGhost} w-full mt-2`}>Remove image</button>
              )}
            </div>

            <div>
              <h2 className="font-bold text-base mb-3 text-[#c9a84c]">Background colour</h2>
              <div className="flex items-center gap-3 mb-3">
                <input
                  type="color"
                  value={bgColor}
                  onChange={e => setBgColor(e.target.value)}
                  className="w-12 h-12 rounded-xl border border-[#c9a84c]/20 cursor-pointer bg-transparent"
                />
                <input
                  type="text"
                  value={bgColor}
                  onChange={e => { if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) setBgColor(e.target.value) }}
                  className={`${inputClass} font-mono`}
                  maxLength={7}
                />
              </div>
              <div className="flex gap-2 flex-wrap">
                {BG_SWATCHES.map(c => (
                  <button
                    key={c} type="button" onClick={() => setBgColor(c)} title={c}
                    className="w-8 h-8 rounded-full border-2 transition-transform hover:scale-110"
                    style={{ background: c, borderColor: bgColor === c ? '#c9a84c' : 'rgba(201,168,76,0.2)' }}
                  />
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-bold text-base mb-3 text-[#c9a84c]">Container measurements <span className="text-[#888077] font-normal text-xs">(mm)</span></h2>
              <div className="grid grid-cols-2 gap-3">
                {(['top','bottom','height','radius'] as const).map(key => (
                  <label key={key} className="flex flex-col gap-1">
                    <span className="text-xs font-bold text-[#c9a84c]/80">
                      {key === 'top' ? 'Top circumference' : key === 'bottom' ? 'Bottom circumference' : key === 'height' ? 'Label height' : 'Corner radius'}
                    </span>
                    <input type="number" step="0.1" min={key === 'radius' ? 0 : 5} value={vals[key]} onChange={e => set(key, e.target.value)} className={inputClass} />
                  </label>
                ))}
              </div>
              <div className="mt-3">
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-bold text-[#c9a84c]/80">Wrap coverage</span>
                  <span className="font-mono text-[#c9a84c] font-bold">{vals.coverage}%</span>
                </div>
                <input type="range" min={25} max={100} step={1} value={vals.coverage} onChange={e => set('coverage', e.target.value)} className="w-full accent-[#c9a84c]" />
                <div className="flex justify-between text-xs text-[#888077] mt-1"><span>Partial wrap</span><span>Full 360°</span></div>
              </div>
            </div>

            <div>
              <h2 className="font-bold text-base mb-2 text-[#c9a84c]">Quick presets</h2>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map(p => (
                  <button key={p.label} type="button" onClick={() => setVals(p)} className={btnGhost}>{p.label}</button>
                ))}
              </div>
            </div>

            <div>
              <h2 className="font-bold text-base mb-2 text-[#c9a84c]">Export</h2>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={downloadPNG} className={btnPrimary}>Download PNG</button>
                <button type="button" onClick={copySpecs} className={btnGhost}>{copied ? '✓ Copied!' : 'Copy specs'}</button>
              </div>
              <button type="button" onClick={() => { setVals(DEFAULTS); setBgColor('#000000'); clearImage() }} className={`${btnGhost} w-full mt-2`}>Reset all</button>
            </div>

            <div>
              <h2 className="font-bold text-base mb-2 text-[#c9a84c]">Computed dimensions</h2>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { label: 'Top arc width',    val: `${f.topW.toFixed(1)} mm` },
                  { label: 'Bottom arc width', val: `${f.bottomW.toFixed(1)} mm` },
                  { label: 'Slant height',     val: `${f.L.toFixed(1)} mm` },
                  { label: 'Sector angle',     val: `${(f.theta * 180 / Math.PI).toFixed(1)}°` },
                  { label: 'Inner radius',     val: `${f.R_b.toFixed(1)} mm` },
                  { label: 'Outer radius',     val: `${f.R_t.toFixed(1)} mm` },
                ].map(m => (
                  <div key={m.label} className="bg-[#181818] rounded-xl p-3 border border-[#c9a84c]/15">
                    <div className="text-xs text-[#888077]">{m.label}</div>
                    <div className="font-bold text-sm font-mono text-[#c9a84c]">{m.val}</div>
                  </div>
                ))}
              </div>
            </div>
          </form>

          <div className="bg-[#111] rounded-2xl p-5 border border-[#c9a84c]/20 flex flex-col gap-3">
            <div className="flex justify-between items-center">
              <div>
                <span className="inline-flex px-3 py-1 rounded-full bg-[#c9a84c]/10 text-[#c9a84c] text-xs font-bold uppercase tracking-widest">Preview</span>
                <h2 className="font-bold text-base mt-2">Arc-unwrapped label</h2>
              </div>
              <p className="text-xs text-[#888077] max-w-[180px] text-right">Upload artwork — clipped to the exact label arc shape</p>
            </div>
            <canvas
              ref={canvasRef}
              className="w-full rounded-xl border border-[#c9a84c]/20"
              style={{ height: 520, background: bgColor, display: 'block' }}
              aria-label="Tapered label canvas preview"
            />
            <p className="text-xs text-[#888077]">
              {vals.coverage}% wrap · sector {(f.theta * 180 / Math.PI).toFixed(1)}° · slant {f.L.toFixed(1)} mm · top {f.topW.toFixed(1)} mm · bottom {f.bottomW.toFixed(1)} mm
            </p>
          </div>
        </div>

      </div>
    </div>
  )
}
