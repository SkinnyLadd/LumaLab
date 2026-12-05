import { useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';

const shadingExamples = [
  {
    label: 'Flat',
    stops: [
      [0, '#cfe9e6'],
      [0.3, '#cfe9e6'],
      [0.3, '#8cc4bf'],
      [0.55, '#8cc4bf'],
      [0.55, '#5fa8a3'],
      [0.8, '#5fa8a3'],
      [0.8, '#2f6b68'],
    ],
  },
  {
    label: 'Gouraud',
    stops: [
      [0, '#bfe0dc'],
      [0.45, '#6fb3ae'],
      [1, '#244f4d'],
    ],
  },
  {
    label: 'Phong',
    stops: [
      [0, '#fff'],
      [0.07, '#fff'],
      [0.12, '#8cc4bf'],
      [1, '#244f4d'],
    ],
  },
  {
    label: 'PBR',
    stops: [
      [0, '#e6f3f1'],
      [0.1, '#9fd0cb'],
      [0.75, '#3d7c78'],
      [1, '#7aa9a5'],
    ],
  },
] as const;

const progressExample = [
  { label: 'Direction', value: 62 },
  { label: 'Intensity', value: 41 },
  { label: 'Specular highlights', value: 18 },
];

function Story({
  id,
  title,
  children,
  illustration,
}: {
  id: string;
  title: ReactNode;
  children: ReactNode;
  illustration: ReactNode;
}) {
  return (
    <section className="story" aria-labelledby={id}>
      <div className="story-grid">
        <div className="story-copy">
          <h2 id={id}>{title}</h2>
          <p>{children}</p>
        </div>
        {illustration}
      </div>
    </section>
  );
}

function ShadingExamples() {
  return (
    <div className="story-panel shading-examples">
      {shadingExamples.map(({ label, stops }) => (
        <figure key={label}>
          <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
            <defs>
              <radialGradient id={`shade-${label}`} cx=".62" cy=".34" r=".8">
                {stops.map(([offset, colour]) => (
                  <stop key={`${offset}-${colour}`} offset={offset} stopColor={colour} />
                ))}
              </radialGradient>
            </defs>
            <circle cx="60" cy="60" r="52" fill={`url(#shade-${label})`} />
          </svg>
          <figcaption>{label}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function ShadowPlot() {
  return (
    <div className="story-panel shadow-plot">
      <svg viewBox="0 0 300 300" aria-hidden="true" focusable="false">
        <defs>
          <radialGradient id="plot-glow">
            <stop stopColor="var(--sun)" />
            <stop offset="1" stopColor="var(--sun)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle
          cx="150"
          cy="150"
          r="128"
          fill="none"
          stroke="var(--control-outline-strong)"
          strokeWidth="1.5"
        />
        <path d="M241 241 112 150 160 114Z" fill="var(--sun)" opacity=".18" />
        <circle cx="116" cy="160" r="15" fill="var(--sphere)" />
        <rect x="140" y="128" width="22" height="22" rx="2" fill="var(--cube)" />
        <circle cx="186" cy="160" r="12" fill="none" stroke="var(--knot)" strokeWidth="7" />
        <circle
          cx="100"
          cy="110"
          r="11"
          fill="none"
          stroke="var(--cue)"
          strokeWidth="2"
          strokeDasharray="3 4"
        />
        <circle cx="241" cy="241" r="20" fill="url(#plot-glow)" />
        <circle cx="241" cy="241" r="7" fill="var(--lamp-core)" />
      </svg>
    </div>
  );
}

function ProgressExample() {
  return (
    <figure className="story-panel progress-example">
      <figcaption>Example progress</figcaption>
      <ul role="list">
        {progressExample.map(({ label, value }) => (
          <li key={label}>
            <span>{label}</span>
            <span>{value}%</span>
            <span className="progress-track" aria-hidden="true">
              <span style={{ width: `${value}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <p>Open Progress in the studio to find Forget me.</p>
    </figure>
  );
}

export function Features() {
  const featuresRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const stories = featuresRef.current?.querySelectorAll('.story-grid');
    if (!stories || !('IntersectionObserver' in window)) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.setAttribute('data-reveal', 'shown');
        observer.unobserve(target);
      }
    });

    for (const story of stories) {
      // Content already on screen (for instance after a history restore)
      // is visible immediately instead of flashing out before observation.
      const { top, bottom } = story.getBoundingClientRect();
      if (top < window.innerHeight && bottom > 0) continue;
      story.setAttribute('data-reveal', 'pending');
      observer.observe(story);
    }

    return () => observer.disconnect();
  }, []);

  return (
    <div ref={featuresRef}>
      <Story
        id="shading-title"
        title={
          <>
            Four ways
            <br />
            <span>to shade.</span>
          </>
        }
        illustration={<ShadingExamples />}
      >
        Flat, Gouraud, Phong and physically based. Switch any object between them and see where each
        one cuts corners.
      </Story>
      <Story
        id="shadow-title"
        title={
          <>
            Shadows
            <br />
            <span>you can aim.</span>
          </>
        }
        illustration={<ShadowPlot />}
      >
        Drag the lamp around the set from above, raise it, dim it, turn it into the sun. Then land a
        shadow on a target.
      </Story>
      <Story
        id="hint-title"
        title={
          <>
            Hints that
            <br />
            <span>wait their turn.</span>
          </>
        }
        illustration={
          <ol className="story-panel hint-examples" role="list">
            <li>Shadows fall on the side opposite the light.</li>
            <li>Increase azimuth to move the light around the scene. Lower the light.</li>
            <li>Increase azimuth by 155°. Decrease elevation by 5°.</li>
          </ol>
        }
      >
        The tutor estimates your mastery from challenge checks. Miss once and it reminds you of the
        idea. Miss again and it points the way. The third hint gives the exact correction. You can
        also ask for it when help is offered.
      </Story>
      <Story
        id="privacy-title"
        title={
          <>
            Yours
            <br />
            <span>and nobody else’s.</span>
          </>
        }
        illustration={<ProgressExample />}
      >
        No account and no camera required. Tutor progress stays in this browser, you can use the
        studio from the keyboard, and Forget me clears your tutor profile.
      </Story>
    </div>
  );
}
