import { Link } from 'react-router-dom'
import { games } from '../games/registry.js'
import { Gamepad2 } from 'lucide-react'
import styles from './Home.module.scss'

// icon в конфиге может быть:
//   null / undefined    → фолбэк Gamepad2 (lucide)
//   строка-эмодзи ('🧱') → рендерим текстом
//   путь ('/icons/x.svg') → рендерим <img>
const isEmoji = (str) => typeof str === 'string' && !str.includes('/') && !str.includes('.')

function GameIcon({ icon, title }) {
  if (!icon) return <Gamepad2 size={48} color="#f75d31" />
  if (isEmoji(icon)) return <span className={styles.iconEmoji} aria-label={title}>{icon}</span>
  return <img src={icon} alt={title} />
}

export default function Home() {
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Выбери игру</h1>

      <div className={styles.grid}>
        {games.map((game) => (
          <Link key={game.slug} to={game.route} className={styles.card}>
            <div className={styles.iconWrapper}>
              <GameIcon icon={game.icon} title={game.title} />
            </div>
            <h2 className={styles.cardTitle}>{game.title}</h2>
            <p className={styles.cardDesc}>{game.description}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
