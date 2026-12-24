import { list, choices, label } from '../../lib/lessonSpeech';
import { scheduleCue } from '../../lib/malayalam';
import { stopMalayalam } from '../../lib/malayalam';
import { useState, useEffect, useRef } from 'react';
import {
  activities,
  allowed,
  complete,
  weight,
  type Activity,
} from '../../learning-engine/play/activities';
import './play.css';

type Props = {
  id: string;
  paused: boolean;
  adaptive: boolean;
  simple: boolean;
  voice: boolean;
  replay: (text: string) => void;
  say: (text: string, speed?: number, extra?: string) => void;
  readChapter: () => void;
  onMove: (action: string, value: string, n: number) => void;
  finish: (result: string, items: string[], help: boolean) => void;
};
const colors = ['#8a460a', '#1856a2', '#673e9c', '#a62950'];
const corners = [
  [50, 16],
  [19, 80],
  [81, 80],
];
function Picture({
  a,
  h,
  subject,
}: {
  a: Activity;
  h: string[];
  subject: string;
}) {
  const n = h.length,
    kind = a.kind;
  if (kind === 'balance') {
    const grams = weight(h),
      tilt = (grams - 1000) / 100;
    return (
      <div className="p-scale">
        <svg viewBox="0 0 400 150" aria-hidden>
          <path fill="#1c645c" d="M200 63L170 145H230Z" />
          <g
            transform={'rotate(' + tilt + ' 200 73)'}
            stroke="#174941"
            strokeWidth="5"
            strokeLinecap="round"
          >
            <path d="M70 73H330M16 70H124M276 70H384" />
            <rect x="32" y="18" width="76" height="49" rx="10" fill="#f6c373" />
            <rect
              x="292"
              y={67 - grams * 0.049}
              width="76"
              height={grams * 0.049}
              rx="5"
              fill="#6ecac4"
            />
            <circle cx="200" cy="73" r="9" fill="white" />
          </g>
        </svg>
        <b>1 kg</b>
        <b>{grams} g</b>
      </div>
    );
  }
  if (kind === 'packet' && subject !== '✓')
    return (
      <div className="p-pack">
        <strong>{subject}</strong>
        <div>ഉപയോഗിക്കേണ്ട അവസാന തീയതി</div>
        <b>{a.rounds[n].target}</b>
      </div>
    );
  if (kind === 'shape') return null;
  if (kind === 'groups')
    return (
      <div>
        {a.rounds[0].items.map((row, i) => (
          <div key={row} className="p-eggs">
            {i + 1} ·{' '}
            {[0, 1, 2, 3, 4].map((j) => (
              <span key={j}>
                {h.filter((x) => x === row).length > j ? '🥚' : '○'}
              </span>
            ))}
          </div>
        ))}
        <b>{n} / 10</b>
      </div>
    );
  if (kind === 'leaf')
    return (
      <div className="p-leaf">
        {h.map((x) => (
          <span key={x}>{x.split(' ')[0]}</span>
        ))}
      </div>
    );
  if (kind === 'turtle')
    return (
      <svg viewBox="0 0 360 180" aria-label="ആമ">
        <g stroke="#164d47" strokeWidth="3" fill="#81c8a7">
          {n >= 3 &&
            [110, 222].flatMap((x) =>
              [38, 145].map((y) => (
                <ellipse key={x + y} cx={x} cy={y} rx="21" ry="24" />
              )),
            )}
          {n >= 4 && <path d="M80 75L31 94L80 107Z" />}
          {n >= 2 && (
            <>
              <circle cx="279" cy="90" r="36" />
              <circle cx="288" cy="81" r="4" fill="#17372c" />
              <path d="M288 102Q297 110 306 100" fill="none" />
            </>
          )}
          <ellipse
            cx="160"
            cy="90"
            rx="100"
            ry="70"
            strokeDasharray={n ? undefined : '8 6'}
            fill={n ? '#369780' : 'none'}
          />
          {n > 0 && (
            <path d="M115 90L140 52H186L210 90L186 129H140Z" fill="#f8d278" />
          )}
        </g>
      </svg>
    );
  if (kind === 'beads')
    return (
      <svg viewBox="0 0 400 200">
        <g fill="none" stroke="#886245" strokeWidth="5">
          {a.rounds.length === 6 ? (
            <>
              <circle cx="200" cy="100" r="79" />
              <path d="M200 21L268 139H132ZM200 179L268 61H132Z" />
            </>
          ) : (
            <>
              <circle cx="63" cy="100" r="37" />
              <path d="M100 100H365" />
            </>
          )}
        </g>
        {a.rounds.map((r, i) => {
          const x =
              a.rounds.length === 6
                ? 200 + 79 * Math.sin((i * Math.PI) / 3)
                : 137 + i * 65,
            y =
              a.rounds.length === 6
                ? 100 - 79 * Math.cos((i * Math.PI) / 3)
                : 100;
          return (
            <g key={i}>
              <circle
                cx={x}
                cy={y}
                r="20"
                fill={h[i] ? colors[r.items.indexOf(h[i])] : 'white'}
                stroke="#735540"
                strokeWidth="2"
              />
              <text
                x={x}
                y={y + 8}
                fontSize="25"
                textAnchor="middle"
                fill="white"
              >
                {h[i]}
              </text>
            </g>
          );
        })}
      </svg>
    );
  if (kind === 'journey')
    return (
      <div className="p-world">
        <svg viewBox="0 0 600 180" preserveAspectRatio="none">
          <rect width="600" height="180" fill="#d9eff9" />
          <circle cx="490" cy="43" r="24" fill="#f6bc51" />
          <path d="M0 87Q130 0 305 92T600 56V180H0Z" fill="#96ceaa" />
          <path
            d="M0 130Q200 50 380 110T600 95V180H0Z"
            fill={a.rounds.length === 3 ? '#7dcadf' : '#69b58a'}
          />
          <path
            d="M0 155Q140 103 300 139T610 129"
            fill="none"
            stroke={a.rounds.length === 3 ? '#d5f7ff' : '#ffdea0'}
            strokeWidth="18"
          />
        </svg>
        <span style={{ left: 12 + (n / a.rounds.length) * 66 + '%' }}>
          {a.rounds.length === 3 ? '🛶' : '🐈'}
        </span>
        <span style={{ right: '4%' }}>{h.at(-1)?.split(' ')[0] || '🌳'}</span>
      </div>
    );
  if (kind === 'relay')
    return (
      <div className="p-relay">
        <div>
          {['🧒', '👧', '👦'].map((v, i) => (
            <span key={v}>
              {i === h.filter((s) => s === 'കൈമാറുക').length ? '🏳️' : ''}
              {v}
            </span>
          ))}
        </div>
        <b>{subject}</b>
      </div>
    );
  if (kind === 'birds')
    return (
      <div className="p-birds">
        {subject}
        <div>╲________╱</div>
      </div>
    );
  return <strong className="p-subject">{subject || '✦'}</strong>;
}
export default function Play({
  id,
  paused,
  adaptive,
  simple,
  voice,
  say,
  readChapter,
  replay,
  finish,
  onMove,
}: Props) {
  const a = activities[id],
    k = a.kind;
  const [h, put] = useState<string[]>([]),
    [miss, wrong] = useState<string[]>([]),
    [help, used] = useState(false),
    [open, show] = useState(false);
  const [pattern] = useState(() =>
    a.rounds.map((r) => {
      const start = Math.floor(Math.random() * r.items.length);
      return [...r.items.slice(start), ...r.items.slice(0, start)];
    }),
  );
  const done = complete(a, h),
    n = h.length,
    index = k === 'balance' ? 0 : n,
    r = a.rounds[index],
    qr = k === 'code';
  const [example, demonstrate] = useState(false);
  const model = example || (adaptive && miss.length >= 2);
  const feedback = miss.length
    ? k === 'balance'
      ? 'ഭാരം കൂടും. ചെറിയ തൂക്കം ചേർക്കൂ.'
      : k === 'groups'
        ? 'ഈ നിര നിറഞ്ഞു. മറ്റേ നിര നോക്കൂ.'
        : 'വീണ്ടും ശ്രമിക്കാം.'
    : '';
  const cue = done ? a.closing : qr && open ? r.subject + ' — ആരാണ്?' : r.cue;
  const line = feedback || cue;
  const screen = useRef<HTMLElement>(null);
  const speaker = useRef(say);
  speaker.current = say;
  const notes = useRef<AudioContext | null>(null);
  const closeSound = () => {
    if (notes.current) void notes.current.close().catch(() => {});
    notes.current = null;
  };
  useEffect(() => {
    if (paused || !voice) {
      closeSound();
      return;
    }
    const job = scheduleCue(() => {
      speaker.current(line, undefined, list(description));
    }, 320);
    return () => {
      clearTimeout(job);
      stopMalayalam();
    };
  }, [line, n, miss, paused, voice]);
  useEffect(() => closeSound, []);
  function music(values: string[]) {
    if (!voice || !window.AudioContext) return;
    try {
      closeSound();
      const ctx = new AudioContext();
      notes.current = ctx;
      values.forEach((item, i) => {
        const t = ctx.currentTime + i * 0.42,
          o = ctx.createOscillator(),
          g = ctx.createGain();
        o.frequency.value = [294, 370, 440][a.rounds[0].items.indexOf(item)];
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.055, t + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.34);
      });
    } catch {
      closeSound();
    }
  }
  function tap(v: string) {
    if (paused || done) return;
    demonstrate(false);
    if (!allowed(a, h, v)) {
      onMove('retry', v, n);
      wrong([...miss.slice(-2), v]);
      if (
        adaptive &&
        (miss.length >= 1 ||
          (!simple &&
            k !== 'shape' &&
            k !== 'beads' &&
            !!r.target &&
            options.length > 2))
      )
        used(true);
      return;
    }
    onMove(
      r.target || k === 'balance' || k === 'groups' ? 'placed' : 'created',
      v,
      n,
    );
    if (k === 'rhythm') music([v]);
    put([...h, v]);
    wrong([]);
    show(false);
  }
  function undo() {
    demonstrate(false);
    closeSound();
    put(h.slice(0, -1));
    wrong([]);
    show(false);
    onMove('undo', '', n);
  }
  const order = k === 'timeline' || k === 'leaf' || k === 'turtle';
  const options = done
    ? []
    : pattern[index].filter((x) => !order || !h.includes(x));
  const narrow =
    !done &&
    r.target &&
    k !== 'shape' &&
    k !== 'beads' &&
    (simple || (adaptive && miss.length > 0));
  const visible =
    narrow && options.length > 2
      ? options.filter(
          (x) =>
            x === r.target ||
            x ===
              (options.find((o) => o !== r.target && !miss.includes(o)) ??
                options.find((o) => o !== r.target)),
        )
      : options;
  const subject = done
    ? '✓'
    : qr && !open
      ? ''
      : k === 'timeline'
        ? String(n + 1) + ' / ' + a.rounds.length
        : r.subject;
  const description = done
    ? 'അടുത്തത്.'
    : qr && !open
      ? 'തുറക്കാം.'
      : list(
          k === 'balance'
            ? 'ഒരു കിലോഗ്രാം. ഇപ്പോൾ ' + weight(h) + ' g'
            : k === 'groups'
              ? list(
                  ...a.rounds[0].items.map(
                    (x) => x + ' ' + h.filter((y) => y === x).length,
                  ),
                )
              : k === 'packet'
                ? list(subject, 'ഉപയോഗിക്കേണ്ട അവസാന തീയതി', r.target)
                : k === 'timeline'
                  ? 'ഘട്ടം ' + (n + 1)
                  : qr
                    ? ''
                    : subject,
          choices(k === 'shape' ? ['1', '2', '3'] : visible),
          model && r.target ? list('അടയാളം നോക്കൂ', r.target) : '',
        );
  const repeat = () =>
    replay(list(cue, feedback, description));
  return (
    <section
      ref={screen}
      className="play-board"
      data-game={k}
      hidden={paused}
      lang="ml"
    >
      <h1 aria-live="polite">{cue}</h1>
      <div className={'p-stage p-' + k}>
        {k === 'beads' && a.rounds[0].subject && (
          <div className="p-model" aria-label="മാതൃക">
            {a.rounds[0].subject.split(' ').map((v, i) => (
              <b
                key={i}
                style={{ color: colors[a.rounds[0].items.indexOf(v)] }}
              >
                {v}
              </b>
            ))}
          </div>
        )}
        {qr && !open && !done ? (
          <button
            data-reveal
            onClick={() => {
              show(true);
              onMove('reveal', String(n + 1), n);
            }}
          >
            <img
              width="138"
              height="138"
              src={'./play/code' + n + '.svg'}
              alt="ക്യൂ ആർ കോഡ്"
            />
            <br />
            തുറക്കാം
          </button>
        ) : (
          <Picture a={a} h={h} subject={subject} />
        )}
        {k === 'shape' && (
          <div className="p-triangle">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none">
              <polyline
                fill={done ? '#f7d589' : 'none'}
                points={h
                  .map((x) => corners[Number(x) - 1].join(','))
                  .join(' ')}
                stroke="#146960"
                strokeWidth="2"
              />
            </svg>
            {corners.map(([x, y], i) => (
              <button
                key={i}
                disabled={done}
                data-play={i}
                data-guide={model && r?.target === String(i + 1)}
                style={{ left: x + '%', top: y + '%' }}
                onClick={() => tap(String(i + 1))}
              >
                {i + 1}
              </button>
            ))}
          </div>
        )}
      </div>
      {h.length > 0 && (
        <div className="p-track" aria-live="polite">
          {h.map((v, i) => (
            <span key={i}>
              {k === 'pair' || k === 'code' ? a.rounds[i].subject + ' → ' : ''}
              {v}
            </span>
          ))}
        </div>
      )}
      {feedback && <p role="status">{feedback}</p>}
      {!done && (!qr || open) && k !== 'shape' && (
        <div className="p-pieces">
          {visible.map((v) => {
            const i = r.items.indexOf(v),
              guide = model && allowed(a, h, v);
            return (
              <button
                data-play={i}
                data-spoken={label(v)}
                data-guide={guide}
                key={v}
                onClick={() => tap(v)}
              >
                {guide ? '→ ' : ''}
                {k === 'beads' ? <b style={{ color: colors[i] }}>{v}</b> : v}
              </button>
            );
          })}
        </div>
      )}
      <div className="p-actions">
        {!done &&
          (!qr || open) &&
          !model &&
          (r.target || k === 'groups' || k === 'balance') && (
            <button
              onClick={() => {
                demonstrate(true);
                used(true);
                onMove('help', '', n);
                say(list('അടയാളം നോക്കൂ', r.target));
              }}
            >
              സഹായം
            </button>
          )}
        {voice && (
          <>
            <button
              onClick={repeat}
              title="Replay the cue and choices for the student"
            >
              ↺ വീണ്ടും കേൾക്കാം
            </button>
            <button
              data-listen-all
              onClick={() => say(list(line, description, ...h))}
            >
              എല്ലാം കേൾക്കാം
            </button>
            <button data-story-replay={id} onClick={readChapter}>
              ▶ പാഠം കേൾക്കാം
            </button>
          </>
        )}
        {n > 0 && (
          <button data-undo onClick={undo}>
            ↶ തിരുത്താം
          </button>
        )}
        {k === 'rhythm' && n > 0 && voice && (
          <button onClick={() => music(h)}>♫ കേൾക്കാം</button>
        )}
        {!done ? (
          <button data-skip onClick={() => finish('Skipped', h, help)}>
            ഒഴിവാക്കാം
          </button>
        ) : (
          <button
            className="primary"
            data-play-finish
            onClick={() => finish('Practised', h, help)}
          >
            അടുത്തത് →
          </button>
        )}
      </div>
    </section>
  );
}
