import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

export function QrCode({ value, size = 176 }: { value: string; size?: number }) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    let alive = true
    QRCode.toString(value, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', width: size })
      .then((s) => alive && setSvg(s))
      .catch(() => alive && setSvg(''))
    return () => {
      alive = false
    }
  }, [value, size])
  return (
    <div
      className="rounded-xl bg-white p-2 shadow-sm"
      style={{ width: size + 16, height: size + 16 }}
      aria-label={`QR code para ${value}`}
      role="img"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
