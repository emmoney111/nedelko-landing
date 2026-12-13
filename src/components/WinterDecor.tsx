import type { CSSProperties } from 'react';
import './winter-decor.css';

const bulbs = [
  [15, 5], [39, 9], [64, 12], [90, 14], [117, 14], [143, 12], [169, 9],
  [194, 5], [207, 27], [196, 53], [167, 58], [134, 60], [102, 61],
  [70, 60], [38, 57], [12, 51], [3, 29],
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
      <svg className="winter-garland" viewBox="0 0 210 72" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M15 5 Q104 23 194 5 C211 1 211 47 196 53 Q105 69 12 51 C-1 48 0 3 15 5Z" fill="none" stroke="#90a58b" strokeWidth="1.25" />
        {bulbs.map(([x, y], i) => (
          <g key={i}>
            <path d={`M${x} ${y}v2.5`} stroke="#a9b79e" strokeWidth="1.5" />
            <ellipse cx={x} cy={y + 4.7} rx="2.35" ry="3" fill={colors[i % 3]} className="winter-bulb" />
            <circle cx={x - .6} cy={y + 4} r=".7" fill="#fff" opacity=".8" />
          </g>
        ))}
      </svg>
      <span className="winter-hero-text">
        <span className="winter-hatted-letter">
          {name[0]}
          <svg className="winter-hat" viewBox="0 0 43 34" aria-hidden="true" focusable="false">
            <path d="M8 24C10 17 10 5 19 3c7-2 17 4 21 15l-5 3c-3-6-6-7-8-7l4 10z" fill="#e4373e" stroke="#981c27" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M12 23c2-7 2-16 8-18 4-1 7 0 10 2-8-2-12 5-12 16z" fill="#ff7375" opacity=".75" />
            <rect x="5" y="21" width="28" height="8" rx="3.7" fill="#fff9ef" />
            <path d="M8 27h22" stroke="#dfdbd1" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="37" cy="21" r="4.8" fill="#fff9ef" />
          </svg>
        </span>{name.slice(1)}
      </span>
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
