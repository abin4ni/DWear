import { useEffect, useState, type ImgHTMLAttributes } from 'react'
import type { Piece } from '../data/wardrobe'

export function useBlobUrl(blob?: Blob) {
  const [source, setSource] = useState<{ blob: Blob; url: string }>()
  useEffect(() => {
    if (!blob) { setSource(undefined); return }
    const url = URL.createObjectURL(blob)
    setSource({ blob, url })
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return source && source.blob === blob ? source.url : undefined
}

export function Photo({ piece, ...props }: { piece: Piece } & ImgHTMLAttributes<HTMLImageElement>) {
  const preview = useBlobUrl(piece.preview)
  return <img alt={piece.name} draggable={false} {...props} src={piece.demo ? piece.processedRef : preview}/>
}
