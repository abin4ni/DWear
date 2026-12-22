import type { Look } from '../data/wardrobe'
import { piecesOf } from '../data/history'
import { Photo } from './Photo'
import styles from './Pick.module.css'

export function Pick({ look, select }: { look: Look; select: () => void }) {
  return <button className={styles.pick} onClick={select}>
    <span>{piecesOf(look).map(piece => <Photo key={piece.id} piece={piece} alt=""/>)}</span>
    {piecesOf(look).map(p => p.name).join(' · ')}
  </button>
}
