import { memo, useEffect, useRef, type CSSProperties } from 'react'
import { loadSheetImage, whenNearViewport } from './sheetImage'
import { cellRect, type Rect, type SheetInfo, type SourceCharacter } from './types'

/** 元画像の URL の置き場所。騎士は /sheets（characters/sheets/）、施設は /building-sheets（buildings/sources/） */
export type SheetBase = '/sheets' | '/building-sheets' | '/tech-sheets' | '/relic-sheets'

/** 元画像の一部だけを表示サイズの canvas に描き、スクロール時に巨大な背景画像を扱わない。 */
export function SheetCrop({ sheet, rect, width, base = '/sheets', className = '', style }: {
  sheet: SheetInfo
  rect: Rect
  width: number
  base?: SheetBase
  className?: string
  style?: CSSProperties
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const visible = useRef(false)
  const { x, y, width: cropWidth, height: cropHeight } = rect
  const height = cropHeight * width / cropWidth
  const url = `${base}/${encodeURIComponent(sheet.file)}`

  useEffect(() => {
    const canvas = canvasRef.current!
    let cancelled = false
    // 選択・顔の範囲を変えたときに、前の画像を残さない。
    const context = canvas.getContext('2d')!
    context.clearRect(0, 0, canvas.width, canvas.height)
    const draw = () => {
      visible.current = true
      loadSheetImage(url).then((image) => {
        if (cancelled) return
        const ratio = window.devicePixelRatio || 1
        canvas.width = Math.max(1, Math.round(width * ratio))
        canvas.height = Math.max(1, Math.round(height * ratio))
        context.imageSmoothingQuality = 'high'
        context.drawImage(image, x, y, cropWidth, cropHeight, 0, 0, canvas.width, canvas.height)
        canvas.removeAttribute('title')
      }).catch(() => {
        if (!cancelled) canvas.title = `画像を読み込めません: ${url}`
      })
    }
    let stop: (() => void) | undefined
    if (visible.current) draw()
    else stop = whenNearViewport(canvas, draw)
    return () => {
      cancelled = true
      stop?.()
    }
  }, [url, x, y, cropWidth, cropHeight, width, height])

  return (
    <canvas ref={canvasRef} width={width} height={height} className={`sheet-crop ${className}`} style={{
      width,
      height,
      ...style,
    }} />
  )
}

/** キャラクターの顔か全身。画像が無ければ空の枠 */
export const CharacterThumb = memo(function CharacterThumb({ character, sheets, mode, width, className = '' }: {
  character: SourceCharacter
  sheets: ReadonlyMap<string, SheetInfo>
  mode: 'face' | 'full'
  width: number
  className?: string
}) {
  const sheet = character.sprite && sheets.get(character.sprite.sheet)
  if (!sheet || !character.sprite) {
    const height = mode === 'face' ? width : width * 1.5
    return <div className={`sheet-crop sheet-crop--empty ${className}`} style={{ width, height }}>?</div>
  }
  const cell = cellRect(sheet, character.sprite.col, character.sprite.row)
  const rect = mode === 'face'
    ? { ...character.faceRect, x: cell.x + character.faceRect.x, y: cell.y + character.faceRect.y }
    : cell
  return <SheetCrop sheet={sheet} rect={rect} width={width} className={className} />
})
