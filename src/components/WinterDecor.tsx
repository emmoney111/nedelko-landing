import type { CSSProperties } from 'react';
import './winter-decor.css';

const drape = 'M1 61 C0 43 4 25 14 24 C22 23 25 26 33 25 C47 25 50 42 65 39 C78 37 83 26 94 24 C106 24 115 38 129 36 C141 34 145 22 157 23 C169 22 177 33 188 28 C194 25 200 27 203 36 Q209 48 207 59';
const bulbs = [
  [3, 43, -21], [13, 24.3, -9], [34, 25, 12], [51, 35, -13],
  [68, 38.2, 10], [88, 26, -8], [109, 29, 13], [128, 36, -7],
  [149, 26, -12], [167, 25.6, 9], [187, 28.5, 6], [201, 31.7, -13],
  [207.6, 49, 16],
];
const colors = ['#ffd488', '#fa8b82', '#94dbb0'];
const snowLanes = [4, 95, 10, 89, 22, 76, 35, 63, 7, 92, 48, 56, 16, 84, 28, 72, 43, 58, 12, 88, 18, 83, 37, 68];
const sizes = [15, 11, 9, 17, 8, 13, 12];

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
          <svg className="winter-hat z-10" viewBox="0 0 43 34" aria-hidden="true" focusable="false">
            <path d="M8 24C10 17 10 5 19 3c7-2 17 4 21 15l-5 3c-3-6-6-7-8-7l4 10z" fill="#e4373e" stroke="#981c27" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M12 23c2-7 2-16 8-18 4-1 7 0 10 2-8-2-12 5-12 16z" fill="#ff7375" opacity=".75" />
            <rect x="5" y="21" width="28" height="8" rx="3.7" fill="#fff9ef" />
            <path d="M8 27h22" stroke="#dfdbd1" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="37" cy="21" r="4.8" fill="#fff9ef" />
          </svg>
        </span>{name.slice(1)}
      </span>
      <svg className="winter-garland" viewBox="0 0 210 72" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d={drape} fill="none" stroke="#111a16" strokeWidth="2.7" strokeLinecap="round" />
        <path d={drape} fill="none" stroke="#6b8876" strokeWidth="1.25" strokeLinecap="round" />
        {bulbs.map(([x, y, angle], i) => (
          <g key={i} transform={`translate(${x} ${y}) rotate(${angle})`}>
            <rect x="-1.25" y="0" width="2.5" height="3.3" rx=".65" fill="#576858" />
            <ellipse cx="0" cy="5.6" rx="2.25" ry="3.05" fill={colors[i % 3]} className="winter-bulb" />
            <ellipse cx="-.62" cy="4.65" rx=".65" ry=".95" fill="#fff" opacity=".8" />
          </g>
        ))}
      </svg>
    </span>
  );
}

export default function WinterDecor() {
  if (!isWinterSeason()) return null;

  return (
    <div className="winter-snow" aria-hidden="true">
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
          } as CSSProperties}>
            {[0, 60, 120, 180, 240, 300].map((angle) => (
              <path key={angle} d="M12 2v10 M8.7 5.2 12 8.5l3.3-3.3" transform={`rotate(${angle} 12 12)`} />
            ))}
          </svg>
        );
      })}
    </div>
  );
}
