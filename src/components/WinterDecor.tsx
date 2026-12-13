import type { CSSProperties } from 'react';
import './winter-decor.css';

const bulbs = [
  [14, 4, '#ffd488'], [42, 8, '#eb9780'], [70, 10, '#b8d7ba'],
  [98, 11, '#ffd488'], [126, 11, '#eb9780'], [154, 10, '#b8d7ba'],
  [182, 8, '#ffd488'], [210, 4, '#eb9780'],
] as const;

const flakes = [
  ['2%', '5px', '19s', '-3s'], ['5%', '8px', '25s', '-17s'],
  ['8%', '4px', '23s', '-10s'], ['3%', '7px', '28s', '-20s'],
  ['98%', '7px', '24s', '-13s'], ['95%', '5px', '21s', '-8s'],
  ['92%', '8px', '28s', '-19s'], ['97%', '4px', '19s', '-5s'],
];

export default function WinterDecor() {
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Moscow', month: 'numeric', day: 'numeric',
  }).formatToParts(new Date());
  const month = Number(date.find((part) => part.type === 'month')?.value);
  const day = Number(date.find((part) => part.type === 'day')?.value);
  if (month !== 12 && !(month === 1 && day <= 14)) return null;

  return (
    <div className="winter-decor" aria-hidden="true">
      <svg className="winter-garland" viewBox="0 0 224 23" focusable="false">
        <path d="M1 1 Q112 21 223 1" fill="none" stroke="#969b72" strokeOpacity=".6" />
        {bulbs.map(([x, y, color]) => (
          <g key={x}>
            <path d={`M${x} ${y}v3`} stroke="#969b72" />
            <ellipse cx={x} cy={y + 6} rx="2.7" ry="3.5" fill={color} className="winter-bulb" />
          </g>
        ))}
      </svg>
      <div className="winter-snow">
        {flakes.map(([left, size, duration, delay], index) => (
          <i className="winter-flake" key={index} style={{
            left,
            '--flake-size': size,
            '--flake-duration': duration,
            '--flake-delay': delay,
          } as CSSProperties}>✦</i>
        ))}
      </div>
    </div>
  );
}
