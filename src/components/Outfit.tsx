import { photo, type Look } from '../data/wardrobe'
import styles from './Outfit.module.css'

export function Outfit({ look }: { look: Look }) {
  return <div className={styles.look}>
    <img key={look.top.id} className={styles.top} src={photo(look.top.id)} alt={look.top.name} draggable={false}/>
    <img key={look.bottom.id} className={styles.bottom} src={photo(look.bottom.id)} alt={look.bottom.name} draggable={false}/>
    <img className={styles.shoes} src={photo('sneakers')} alt="White sneakers" draggable={false}/>
  </div>
}
