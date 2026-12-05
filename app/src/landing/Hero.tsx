import { useLayoutEffect, useRef } from 'react';
import { StudioLink } from './links';
import { sceneAt } from './scene';

const firstFrame = sceneAt(0);
const sunTrail = Array.from({ length: 25 }, (_, step) => {
  const { sunX, sunY } = sceneAt(step / 24);
  return `${step === 0 ? 'M' : 'L'}${sunX} ${sunY.toFixed(2)}`;
}).join(' ');

export function Hero() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<SVGSVGElement>(null);

  useLayoutEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const scene = sceneRef.current;
    if (!section || !stage || !scene) return;
    const sun = scene.querySelector('#hero-sun');
    const pool = scene.querySelector('#hero-pool');
    const shadows = scene.querySelectorAll('.hero-shadow');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame: number | null = null;
    let lastProgress: number | null = null;

    function paint(progress: number) {
      if (progress === lastProgress) return;
      lastProgress = progress;
      const { sunX, sunY, poolCx, shadows: positions } = sceneAt(progress);
      sun?.setAttribute('cx', String(sunX));
      sun?.setAttribute('cy', String(sunY));
      pool?.setAttribute('cx', poolCx);
      positions.forEach(({ cx, rx }, index) => {
        shadows[index]?.setAttribute('cx', String(cx));
        shadows[index]?.setAttribute('rx', String(rx));
      });
    }

    function update() {
      frame = null;
      if (!section || !stage) return;
      // While the stage sticks, its offset within the section covers exactly
      // the extra scroll distance reserved below it, even on short screens.
      const area = section.getBoundingClientRect();
      const pinned = stage.getBoundingClientRect();
      const travel = area.height - pinned.height;
      paint(travel > 0 ? (pinned.top - area.top) / travel : 0);
    }

    function schedule() {
      frame ??= requestAnimationFrame(update);
    }

    function stop() {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame !== null) cancelAnimationFrame(frame);
      frame = null;
    }

    function syncMotion() {
      stop();
      if (motion.matches) {
        paint(0.5);
      } else {
        update();
        window.addEventListener('scroll', schedule, { passive: true });
        window.addEventListener('resize', schedule);
      }
    }

    syncMotion();
    motion.addEventListener('change', syncMotion);
    return () => {
      stop();
      motion.removeEventListener('change', syncMotion);
    };
  }, []);

  return (
    <section className="hero" ref={sectionRef} aria-labelledby="hero-title">
      <div className="hero-stage" ref={stageRef}>
        <div className="hero-copy">
          <h1 className="display-title" id="hero-title">
            Learn light
            <br />
            <span>by moving it.</span>
          </h1>
          <p className="hero-intro">
            A small 3D studio for shading, shadows and surfaces, with a tutor that waits until you
            need it.
          </p>
          <StudioLink primary />
          <p className="scroll-prompt">Scroll to move the sun.</p>
        </div>
        <div
          className="hero-illustration"
          role="img"
          aria-label="A sun crosses an arc above a sphere, a cube and a ring. Their shadows stretch away from the light and shorten as the sun rises."
        >
          <svg ref={sceneRef} viewBox="0 510 1440 630" aria-hidden="true" focusable="false">
            <defs>
              <radialGradient id="hero-glow">
                <stop stopColor="var(--lamp-core)" />
                <stop offset=".25" stopColor="var(--sun)" />
                <stop offset="1" stopColor="var(--sun)" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="hero-pool" cx={firstFrame.poolCx} cy=".5" r=".6">
                <stop stopColor="#4a4740" />
                <stop offset="1" stopColor="var(--set)" />
              </radialGradient>
            </defs>
            <path
              d={sunTrail}
              fill="none"
              stroke="var(--hairline)"
              strokeWidth="1.5"
              strokeDasharray="4 10"
            />
            <ellipse cx="720" cy="1020" rx="640" ry="120" fill="url(#hero-pool)" />
            {firstFrame.shadows.map(({ cx, cy, rx, ry }) => (
              <ellipse
                className="hero-shadow"
                key={cx}
                cx={cx}
                cy={cy}
                rx={rx}
                ry={ry}
                fill="#0d0e10"
                opacity=".75"
              />
            ))}
            <circle cx="560" cy="936" r="62" fill="var(--sphere)" />
            <rect x="682" y="898" width="96" height="96" rx="4" fill="var(--cube)" />
            <ellipse
              cx="900"
              cy="950"
              rx="64"
              ry="46"
              fill="none"
              stroke="var(--knot)"
              strokeWidth="26"
            />
            <circle
              id="hero-sun"
              data-testid="hero-sun"
              cx={firstFrame.sunX}
              cy={firstFrame.sunY}
              r="90"
              fill="url(#hero-glow)"
            />
          </svg>
        </div>
      </div>
    </section>
  );
}
