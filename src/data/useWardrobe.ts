import { useEffect, useState } from 'react'
import type { Details, Piece } from './wardrobe'
import { createPiece, loadLibrary, writeFavorite, writeEntry, mutatePiece, storageMessage, type Photos } from './storage'

import type { Entry, Favorite } from './history'
import { refresh } from '../sync/queue'

export function useWardrobe() {
  const [favorites,setFavorites] = useState<Favorite[]>([])
  const [journal,setJournal] = useState<Entry[]>([])
  const [items, setItems] = useState<Piece[]>([])
  const [attempt, retry] = useState(0)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(()=>{
    const update=()=>retry(n=>n+1)
    window.addEventListener(refresh,update)
    return ()=>window.removeEventListener(refresh,update)
  },[])
  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    loadLibrary().then(rows => {
      if (active) {
        setItems(rows.items)
        setFavorites(rows.favorites)
        setJournal(rows.journal)
      }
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
  async function star(row: Favorite, remove: boolean) {
    await writeFavorite(row,remove)
    setFavorites(list=>remove ? list.filter(f=>f.key!==row.key) : [row,...list])
  }
  async function log(previous?: Entry, next?: Entry) {
    await writeEntry(previous,next)
    setJournal(list=>[...(next ? [next] : []),...list.filter(e=>e.date!==previous?.date)])
  }
  return { items, favorites, journal, star, log, error, loading, save, remove, retry: () => retry(n => n + 1) }
}
