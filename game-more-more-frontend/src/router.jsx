import { createBrowserRouter } from 'react-router-dom'
import Layout from './components/layout/Layout.jsx'
import Home from './pages/Home.jsx'
import Achievements from './pages/Achievements.jsx'
import NotFound from './pages/NotFound.jsx'
import MemoryGame from './games/memory/MemoryGame.jsx'
import TrollClicker from './games/troll-clicker/TrollClicker.jsx'
import BlockBlast from './games/block-blast/BlockBlast.jsx'
import StarClicker from './games/star-clicker/StarClicker.jsx'
import Snake from './games/snake/Snake.jsx'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      { path: 'achievements', element: <Achievements /> },
      { path: 'games/memory', element: <MemoryGame /> },
      { path: 'games/troll-clicker', element: <TrollClicker /> },
      { path: 'games/block-blast', element: <BlockBlast /> },
      { path: 'games/star-clicker', element: <StarClicker /> },
      { path: 'games/snake', element: <Snake /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])
