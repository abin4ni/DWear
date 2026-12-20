import type { Look } from '../data/wardrobe'
import { Photo } from './Photo'
import styles from './Outfit.module.css'

export function Outfit({ look }: { look: Look }) {
  return <div className={styles.look}>
    <Photo key={look.top.id} className={styles.top} piece={look.top}/>
    <Photo key={look.bottom.id} className={styles.bottom} piece={look.bottom}/>
    {look.shoes && <Photo key={look.shoes.id} className={styles.shoes} piece={look.shoes}/>}
  </div>
}
