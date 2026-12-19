import scene from './studio.jpg';

export function Landing() {
  return (
    <div id="top">
      <header>
        <a className="wordmark" href="#top">
          LumaLab.
        </a>
      </header>
      <main>
        <div>
          <h1>
            Learn light <span>by moving it.</span>
          </h1>
          <p>Adjust light and surfaces in a 3D scene, then try three challenges.</p>
          <a className="studio-link" href="/studio/">
            Open the studio <span aria-hidden="true">↗</span>
          </a>
        </div>
        <img
          src={scene}
          alt="A spotlight casts shadows from a teal sphere, a cube and a lavender knot."
          width="1280"
          height="960"
        />
      </main>
      <footer className="site-footer">
        <p>
          CS-337 Human-Computer Interaction and Computer Graphics. Ahsan Adil, Hamza Malik, Maheen
          Munir.
        </p>
        <a href="https://github.com/SkinnyLadd/LumaLab">Source on GitHub</a>
      </footer>
    </div>
  );
}
