import { useEffect, useState } from 'react'
import type { Details, Piece } from './wardrobe'
import { createPiece, loadPieces, mutatePiece, storageMessage, type Photos } from './storage'

export function useWardrobe() {
  const [items, setItems] = useState<Piece[]>([])
  const [attempt, retry] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    loadPieces().then(rows => {
      if (active) setItems(rows)
    }).catch(error => {
      if (active) setError(storageMessage(error, 'read your wardrobe'))
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [attempt])

  async function save(details: Details, current?: Piece, photos?: Photos) {
    if (loading || error) throw new Error('Your wardrobe is unavailable. Retry loading before saving.')
    if (!current && !photos) throw new Error('Choose a photo first.')
    const saved = current ? await mutatePiece(current, details) : await createPiece(details, photos!)
    setItems(list => current ? list.map(p => p.id === saved.id ? saved : p) : [saved, ...list])
    return saved
  }
  async function remove(piece: Piece) {
    await mutatePiece(piece)
    setItems(list => list.filter(p => p.id !== piece.id))
  }
  return { items, error, loading, save, remove, retry: () => retry(n => n + 1) }
}
