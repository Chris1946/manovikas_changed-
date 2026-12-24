import React from 'react';
import './focus.css';
const paths = {
  sound: 'M3 9h4l5-5v16l-5-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3z M16 9l6 6m-6 0 6-6',
  pause: 'M8 5v14M16 5v14',
  play: 'M6 4l13 8-13 8Z',
  again: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  teacher: 'M12 3l9 4v5q0 6-9 10-9-4-9-10V7z M9 12l2 2 4-4',
  check: 'M4 12l5 5L20 6',
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'pause' ? 4 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Brand() {
  return (
    <div className="mv-brand">
      <svg width="43" height="43" viewBox="0 0 44 44" aria-hidden="true">
        <path fill="#117365" d="M3 20Q23 20 22 40 2 40 3 20" />
        <path fill="#53a888" d="M41 12Q20 13 23 40 43 38 41 12" />
        <circle fill="#efab48" cx="17" cy="10" r="7" />
      </svg>
      Manovikas
    </div>
  );
}
export function Progress({ i, n }: { i: number; n: number }) {
  return (
    <div
      className="mv-progress"
      role="progressbar"
      aria-label="Activity"
      aria-valuenow={i + 1}
      aria-valuemin={1}
      aria-valuemax={n}
    >
      {n <= 10 &&
        Array.from({ length: n }, (_, k) => (
          <i key={k} data-filled={k <= i} />
        ))}{' '}
      <span>
        {i + 1} / {n}
      </span>
    </div>
  );
}
export function Picture({ name }: { name: string }) {
  const art: Record<string, React.ReactNode> = {
    Apple: (
      <>
        <path
          d="M82 56Q84 28 74 18"
          stroke="#714724"
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path fill="#409459" d="M83 40Q87 10 124 16 114 44 83 40" />
        <path
          fill="#e14741"
          d="M80 49C25 19 10 86 46 130Q59 144 79 137Q105 145 117 128C152 77 128 24 80 49"
        />
        <path
          fill="#ba3435"
          d="M40 119Q96 160 128 69Q137 89 117 128Q104 146 79 137Q55 146 40 119"
        />
        <path
          d="M46 79Q46 64 59 60"
          stroke="#ffaba1"
          strokeWidth="9"
          strokeLinecap="round"
          fill="none"
        />
      </>
    ),
    Ball: (
      <>
        <circle
          cx="80"
          cy="81"
          r="59"
          fill="#fafbff"
          stroke="#a8bac7"
          strokeWidth="3"
        />
        <path fill="#d9e4ee" d="M33 116Q114 147 130 51A59 59 0 0 1 33 116" />
        <g stroke="#3a5267" strokeWidth="3" fill="none">
          <path d="M80 78V33M80 78L31 61M80 78l49-17M80 78l-30 44M80 78l30 44" />
        </g>
        <path
          fill="#243e55"
          d="M80 55l23 16-9 27H66l-9-27z M59 26Q80 17 101 26L80 40Z M29 51L43 65 22 87Q20 67 29 51M131 51L117 65 138 87Q140 67 131 51M36 120L55 109 65 138Q48 133 36 120M124 120L105 109 95 138Q112 133 124 120"
        />
      </>
    ),
    Car: (
      <>
        <path
          d="M15 107V82Q16 72 36 67L52 44Q58 36 71 36H91Q103 36 110 47L124 71Q144 73 146 85V104Q146 113 134 113H26Q15 113 15 107"
          fill="#efa322"
        />
        <path d="M20 86H142V100H20Z" fill="#ffbc3e" />
        <path
          fill="#d9f2fa"
          stroke="#795622"
          strokeWidth="3"
          d="M46 68L59 48Q61 45 68 45H77V68ZM86 45H94Q99 45 102 50L114 68H86Z"
        />
        <path
          d="M85 80h9"
          stroke="#9c6420"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <rect x="130" y="80" width="15" height="9" rx="4" fill="#fff8d3" />
        {[44, 116].map((x) => (
          <g key={x}>
            <circle cx={x} cy="110" r="17" fill="#263c50" />
            <circle cx={x} cy="110" r="8" fill="#d9e5eb" />
          </g>
        ))}
      </>
    ),
    Fish: (
      <>
        <path
          fill="#2478ac"
          d="M53 52Q71 13 108 40L98 66ZM61 109Q83 144 109 118L92 99ZM107 83Q132 47 146 50Q134 80 146 111Q130 115 107 83"
        />
        <path d="M13 81Q55 6 124 82Q51 157 13 81" fill="#46a9d7" />
        <path d="M13 81Q69 108 124 82Q51 157 13 81" fill="#84d3e8" />
        <path
          d="M59 56Q75 79 59 103"
          fill="none"
          stroke="#2385b4"
          strokeWidth="4"
        />
        <path fill="#246caa" d="M73 84Q94 65 99 91Q85 96 73 84" />
        <circle cx="43" cy="73" r="10" fill="white" />
        <circle cx="41" cy="73" r="5" fill="#203749" />
        <path
          d="M26 94Q37 97 42 90"
          stroke="#23526d"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </>
    ),
  };
  return art[name] ? (
    <svg className="mv-art" viewBox="0 0 160 160" aria-hidden="true">
      <ellipse cx="80" cy="145" rx="47" ry="5" fill="#e9eeeb" />
      {art[name]}
    </svg>
  ) : null;
}
