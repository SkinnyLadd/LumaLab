import { Features } from './Features';
import { Hero } from './Hero';
import { SOURCE_URL, StudioLink } from './links';

export function Landing() {
  return (
    <>
      <header className="site-header">
        <p className="wordmark">LumaLab.</p>
        <nav aria-label="Site">
          <a href={SOURCE_URL}>Source</a>
          <StudioLink />
        </nav>
      </header>
      <main>
        <Hero />
        <Features />
        <section className="closing" aria-labelledby="closing-title">
          <h2 className="display-title" id="closing-title">
            Every shadow
            <br />
            <span>has a reason.</span>
          </h2>
          <StudioLink primary />
        </section>
      </main>
      <footer className="site-footer">
        <p>
          CS-337 Human-Computer Interaction and Computer Graphics. Ahsan Adil, Hamza Malik, Maheen
          Munir.
        </p>
        <a href={SOURCE_URL}>Source on GitHub</a>
      </footer>
    </>
  );
}
