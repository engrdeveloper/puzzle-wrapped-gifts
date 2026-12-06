import { Routes, Route } from 'react-router-dom'
import { Snowfall } from './components/Snowfall'
import { ThemeProvider } from './components/ThemeProvider'
import { Home } from './pages/Home'
import { Create } from './pages/Create'
import { Unwrap } from './pages/Unwrap'
import { Sender } from './pages/Sender'
import { Success } from './pages/Success'

function App() {
  return (
    <ThemeProvider>
      <div className="min-h-screen relative">
        <Snowfall />
        <div className="relative z-10">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/create" element={<Create />} />
            <Route path="/unwrap/:token" element={<Unwrap />} />
            <Route path="/sender/:token" element={<Sender />} />
            <Route path="/success" element={<Success />} />
          </Routes>
        </div>
      </div>
    </ThemeProvider>
  )
}

export default App
