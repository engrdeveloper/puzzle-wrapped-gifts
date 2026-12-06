import { Link } from 'react-router-dom'
import { ThemedGiftBox } from '../components/ThemedGiftBox'
import { getTheme, themeList } from '../themes'
import { useTheme } from '../components/ThemeProvider'

export function Home() {
  const { prefersReducedMotion } = useTheme()
  const showcaseThemes = themeList

  return (
    <div className="min-h-screen">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <main id="main-content" className="flex flex-col items-center justify-center px-4 py-12">
        <div className="text-center max-w-4xl mx-auto">
          <div className="mb-8 bounce-in">
            <ThemedGiftBox
              theme={getTheme('classic-holiday')}
              totalLayers={3}
              currentLayer={0}
              size="medium"
            />
          </div>

          <h1 
            className={`text-5xl md:text-7xl font-extrabold mb-6 bg-clip-text text-transparent ${
              !prefersReducedMotion ? 'animate-gradient' : ''
            }`}
            style={{
              backgroundImage: 'linear-gradient(135deg, #ffd700 0%, #ff6b9d 25%, #7b68ee 50%, #00d4aa 75%, #ffd700 100%)',
              backgroundSize: '200% 200%',
            }}
          >
            Puzzle Wrapped
          </h1>

          <p className="text-xl md:text-2xl opacity-80 mb-4 max-w-2xl mx-auto">
            Wrap your digital gifts in layers of riddles.
          </p>
          <p className="text-lg md:text-xl mb-8" style={{ color: 'var(--theme-accent)' }}>
            Only the right answers unwrap the surprise.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center mb-16">
            <Link to="/create" className="btn-primary text-lg px-8 py-4">
              🎁 Create a Gift
            </Link>
            <Link to="/unwrap/demo-unwrap" className="btn-secondary text-lg px-8 py-4">
              🎄 Try Demo Gift
            </Link>
          </div>

          <div className="mb-16">
            <h2 className="text-2xl font-bold mb-8 opacity-80">Choose Your Style</h2>
            <div className="flex flex-wrap justify-center gap-6">
              {showcaseThemes.map((theme) => (
                <div key={theme.id} className="text-center">
                  <ThemedGiftBox
                    theme={theme}
                    totalLayers={2}
                    currentLayer={0}
                    size="small"
                  />
                  <p className="mt-2 text-sm opacity-60">{theme.name}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-6 text-left max-w-3xl mx-auto">
            <article className="card-festive">
              <div className="text-4xl mb-4">🎁</div>
              <h3 className="font-bold text-lg mb-2">Wrap Your Gift</h3>
              <p className="opacity-60 text-sm">
                Add a message, image, or gift code. Choose from 6 stunning themes with unique animations.
              </p>
            </article>
            <article className="card-festive">
              <div className="text-4xl mb-4">🧩</div>
              <h3 className="font-bold text-lg mb-2">Add Puzzle Layers</h3>
              <p className="opacity-60 text-sm">
                Create 1-5 riddles about shared memories. Each answer tears off a layer with satisfying animations.
              </p>
            </article>
            <article className="card-festive">
              <div className="text-4xl mb-4">🔒</div>
              <h3 className="font-bold text-lg mb-2">Secure & Surprising</h3>
              <p className="opacity-60 text-sm">
                All answer checking happens server-side. The surprise is never revealed until it's earned.
              </p>
            </article>
          </div>

          <footer className="mt-16 opacity-40 text-sm">
            <p>
              Built for{' '}
              <a
                href="https://www.netlify.com/unwrapped/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:opacity-100 underline"
                style={{ color: 'var(--theme-accent)' }}
              >
                Netlify Unwrapped
              </a>{' '}
              hackathon
            </p>
            <p className="mt-1">Powered by Netlify Server</p>
          </footer>
        </div>
      </main>
    </div>
  )
}
