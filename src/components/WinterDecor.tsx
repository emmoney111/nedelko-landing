import { useState, type CSSProperties } from 'react';
import './winter-decor.css';

const drape = 'M1 61 C0 43 4 25 14 24 C22 23 25 26 33 25 C47 25 50 42 65 39 C78 37 83 26 94 24 C106 24 115 38 129 36 C141 34 145 22 157 23 C169 22 177 33 188 28 C194 25 200 27 203 36 Q209 48 207 59';
const bulbs = [
  [1, 53, -15], [4, 38, -20], [12, 24.5, -12], [23, 24.4, 4],
  [34, 25, 12], [43, 29, -7], [52, 35.8, -13], [63, 39.3, 5],
  [74, 35.8, 13], [84, 28.7, -8], [94, 24, 4], [105, 27.1, 13],
  [116, 33.6, -8], [128, 36.1, -7], [139, 31.7, 12], [149, 25.2, -12],
  [160, 23.1, 5], [171, 27.8, -10], [182, 29.5, 6], [194, 27.2, 9],
  [203, 36, -13], [207.6, 49, 16],
];
const colors = ['#ffd488', '#fa8b82', '#94dbb0'];
const snowLanes = [4, 95, 10, 89, 22, 76, 35, 63, 7, 92, 48, 56, 16, 84, 28, 72, 43, 58, 12, 88, 18, 83, 37, 68];
const sizes = [15, 11, 9, 17, 8, 13, 12];
const fireworkColors = ['#ffd07a', '#ff727d', '#72e0ba', '#9cbbff', '#eab4ff'];

function isWinterSeason() {
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Moscow', month: 'numeric', day: 'numeric',
  }).formatToParts(new Date());
  const month = Number(date.find((part) => part.type === 'month')?.value);
  const day = Number(date.find((part) => part.type === 'day')?.value);
  return month === 12 || (month === 1 && day <= 14);
}

export function WinterHeroName({ name }: { name: string }) {
  if (!isWinterSeason() || !name) return <>{name}</>;

  return (
    <span className="winter-hero-name">
      <span className="winter-hero-text">
        <span className="winter-hatted-letter">
          {name[0]}
          <svg className="winter-hat z-10" viewBox="0 0 56 46" aria-hidden="true" focusable="false"
            style={{ width: '1.33em', height: '1.08em', insetInlineStart: '-.26em', insetBlockStart: '-.74em', transform: 'rotate(-10deg)' }}>
            <defs>
              <linearGradient id="winter-hat-velvet" x1="0" x2="1" y1="0" y2="1">
                <stop stopColor="#ff7a79" />
                <stop offset=".43" stopColor="#dc293b" />
                <stop offset="1" stopColor="#86162e" />
              </linearGradient>
              <linearGradient id="winter-hat-fur" x1="0" x2="0" y1="0" y2="1">
                <stop stopColor="#fffdf6" />
                <stop offset=".65" stopColor="#f4e9dc" />
                <stop offset="1" stopColor="#c8b9b1" />
              </linearGradient>
              <radialGradient id="winter-hat-pom" cx=".35" cy=".29" r=".7">
                <stop stopColor="#fffdf6" />
                <stop offset=".69" stopColor="#f5eadd" />
                <stop offset="1" stopColor="#cbbab3" />
              </radialGradient>
            </defs>
            <path d="M7 34C9 29 10 21 13 13C17 3 25 3 34 6c9 3 14 10 17 20l-5 3c-3-7-8-10-13-11 0 5 1 11 4 16Z" fill="url(#winter-hat-velvet)" stroke="#831c31" strokeWidth="1.1" strokeLinejoin="round" />
            <path d="M14 30c2-7 3-13 6-16 4-5 9-5 13-4-7-4-13-3-17 1-3 3-5 10-6 19z" fill="#ffb0a2" opacity=".27" />
            <path d="M33 18c-2-2-5-3-8-2 4 1 5 8 6 14l5 2c-2-6-3-11-3-14z" fill="#7d142b" opacity=".55" />
            <path d="M10 40Q22 38 33 37" fill="none" stroke="#1b0d13" strokeWidth="3" strokeLinecap="round" opacity=".45" />
            <path d="M7 32Q8 30 11 31q2-2 5-1 3-2 6-1 3-2 6-1 4-1 7 0 3 1 4 5 0 3-3 4-2 2-5 1-2 2-4 1-3 2-6 1-3 1-5 0-3 2-5 1-4 0-5-3-2-4 1-6Z" fill="url(#winter-hat-fur)" stroke="#e1d3cb" strokeWidth=".55" />
            <path d="M9 34q12-4 25-3M11 37l4-1m5 0 3-1m5 0 4-1" fill="none" stroke="#fffdf8" strokeWidth=".85" strokeLinecap="round" opacity=".8" />
            <path d="M46 23q2-2 4-.5 3-.1 4 2.4 2 2.2.5 4.7.2 2.6-2.6 3.5-2 1.7-4.5.2-2.6.1-3.5-2.6-1.6-2.6.2-4.7.2-2 1.9-3Z" fill="url(#winter-hat-pom)" />
          </svg>
        </span>{name.slice(1)}
      </span>
      <svg className="winter-garland" viewBox="0 0 210 72" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <defs>
          {colors.map((color, i) => (
            <radialGradient key={color} id={`winter-glass-${i}`} cx="42%" cy="36%" r="65%">
              <stop stopColor="#fffdf3" />
              <stop offset=".46" stopColor={color} />
              <stop offset="1" stopColor={color} stopOpacity=".73" />
            </radialGradient>
          ))}
          {colors.map((color, i) => (
            <radialGradient key={color} id={`winter-light-${i}`}>
              <stop stopColor={color} stopOpacity=".64" />
              <stop offset=".32" stopColor={color} stopOpacity=".35" />
              <stop offset="1" stopColor={color} stopOpacity="0" />
            </radialGradient>
          ))}
        </defs>
        <path d={drape} fill="none" stroke="#111a16" strokeWidth="2.7" strokeLinecap="round" />
        <path d={drape} fill="none" stroke="#6b8876" strokeWidth="1.25" strokeLinecap="round" />
        {bulbs.map(([x, y, angle], i) => (
          <g key={i} transform={`translate(${x} ${y}) rotate(${angle})`}>
            <ellipse cx="0" cy="6" rx="8.5" ry="10" fill={`url(#winter-light-${i % 3})`} />
            <rect x="-1.55" y="-.2" width="3.1" height="3.5" rx=".7" fill="#3c5447" />
            <path d="M-1.1 1h2.2" stroke="#86a292" strokeWidth=".55" />
            <path d="M-1.2 2.8C-1.8 3.9-2.65 5.2-2.65 6.35c0 1.65 1.15 2.8 2.65 2.8S2.65 8 2.65 6.35C2.65 5.2 1.8 3.9 1.2 2.8Z" fill={`url(#winter-glass-${i % 3})`} className="winter-bulb" style={{ filter: `drop-shadow(0 1px 2px ${colors[i % 3]})` }} />
            <path d="M-.95 4.65q-.65.85-.56 1.75" fill="none" stroke="#fffdf4" strokeWidth=".6" strokeLinecap="round" opacity=".87" />
          </g>
        ))}
      </svg>
    </span>
  );
}

export default function WinterDecor() {
  const [motionEnabled, setMotionEnabled] = useState(false);
  if (!isWinterSeason()) return null;

  return (
    <>
      <button
        type="button"
        className="winter-motion-toggle"
        aria-pressed={motionEnabled}
        onClick={() => setMotionEnabled((enabled) => !enabled)}
      >
        ❄ {motionEnabled ? 'Остановить снег' : 'Включить снег'}
      </button>
      <div className={`winter-snow${motionEnabled ? ' winter-snow--motion' : ''}`} aria-hidden="true">
        {snowLanes.map((left, index) => {
          const duration = 17 + (index * 7) % 12;
          return (
            <svg key={left} className="winter-flake" viewBox="0 0 24 24" fill="none" focusable="false" style={{
              left: `${left}%`,
              '--flake-size': `${sizes[index % sizes.length]}px`,
              '--flake-duration': `${duration}s`,
              '--flake-delay': `-${(index * 8.37 + 3) % duration}s`,
              '--flake-opacity': left < 18 || left > 82 ? '.64' : '.32',
              '--flake-drift': index % 2 ? '13px' : '-13px',
              '--flake-still-y': `${7 + (index * 31) % 88}vh`,
            } as CSSProperties}>
              {[0, 60, 120, 180, 240, 300].map((angle) => (
                <path key={angle} d="M12 2v10 M8.7 5.2 12 8.5l3.3-3.3" transform={`rotate(${angle} 12 12)`} />
              ))}
            </svg>
          );
        })}
        {[0, 1].map((burst) => (
          <span key={burst} className={`winter-firework winter-firework--${burst + 1}`}>
            {Array.from({ length: 14 }, (_, spark) => (
              <span key={spark} className="winter-spark" style={{
                '--spark-x': Math.cos((spark + burst * .5) * Math.PI / 7).toFixed(4),
                '--spark-y': Math.sin((spark + burst * .5) * Math.PI / 7).toFixed(4),
                '--spark-distance': spark % 3 === 0 ? '.72' : '1',
                '--spark-color': fireworkColors[(spark + burst * 2) % fireworkColors.length],
                '--spark-delay': `${burst * .95 + .35 + (spark % 3) * .035}s`,
              } as CSSProperties} />
            ))}
          </span>
        ))}
      </div>
    </>
  );
}
