import React, { useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Brand, Progress, Icon } from '../../src/pages/student/Focus';
import Activity from '../../src/components/activities/ActivityRenderer';
import { audio } from '../../src/lib/audio';
import { COLOURS } from '../../src/lib/colors';
import './demo.css';
declare const clips: Record<string, string>;
const lessons = [
  [
    'builtin-pic-identify',
    'ആപ്പിൾ എവിടെ?',
    {
      mode: 'identify-picture',
      options: ['Apple', 'Ball', 'Car', 'Fish'].map((label) => ({ label })),
      answer: 'Apple',
    },
  ],
  [
    'builtin-color-identify',
    'ചുവപ്പ് നിറത്തിൽ തൊടൂ',
    {
      mode: 'identify-color',
      options: COLOURS.slice(0, 8).map((c) => ({
        label: c.en,
        ml: c.ml,
        hex: c.hex,
      })),
      answer: 'Red',
    },
  ],
  [
    'builtin-num-recognize',
    'മൂന്നിൽ തൊടൂ',
    {
      mode: 'identify-number',
      options: ['1', '2', '3', '4', '5'],
      answer: '3',
    },
  ],
] as const;
audio.configure({ music: false, effects: false });
function Demo() {
  const [i, level] = useState(0),
    [voice, setVoice] = useState('meera'),
    [speed, setSpeed] = useState(1),
    [mute, setMute] = useState(false),
    [paused, pause] = useState(false),
    [answer, set] = useState<boolean | null>(null),
    [turn, restart] = useState(0),
    [busy, lock] = useState(false),
    [playing, play] = useState(false);
  const panel = useRef<HTMLDialogElement>(null),
    player = useRef<HTMLAudioElement | null>(null);
  const [id, title, config] = lessons[i];
  function stop() {
    player.current?.pause();
    player.current = null;
    play(false);
  }
  function speak(key = id as string, v = voice, rate = speed) {
    stop();
    if (mute) return;
    const el = new Audio(clips[v + '/' + key]);
    player.current = el;
    el.playbackRate = rate;
    play(true);
    el.onended = () => play(false);
    el.play().catch(() => play(false));
  }
  function go(n: number) {
    stop();
    level(n);
    set(null);
    restart(turn + 1);
    lock(false);
    pause(false);
    speak(lessons[n][0]);
  }
  return (
    <div className="mv">
      <header className="mv-bar">
        <Brand />
        <Progress i={i} n={3} />
        <div className="mv-tools">
          <button
            className="mv-btn icon"
            aria-label={mute ? 'Unmute' : 'Mute'}
            onClick={() => {
              stop();
              setMute(!mute);
            }}
          >
            <Icon name={mute ? 'mute' : 'sound'} />
          </button>
          <button
            className="mv-btn icon"
            aria-label="Voice settings"
            title="Voice settings"
            onClick={() => {
              stop();
              panel.current?.showModal();
            }}
          >
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
              fill="white"
            >
              <path d="M2 7H22M2 17H22" />
              <circle cx="8" cy="7" r="3" />
              <circle cx="16" cy="17" r="3" />
            </svg>
          </button>
        </div>
      </header>
      <main className="mv-stage" lang="ml">
        <h1 className="mv-prompt" aria-live="polite">
          {paused
            ? 'ഇടവേള'
            : answer === null
              ? title
              : answer
                ? i === 2
                  ? 'എല്ലാം പൂർത്തിയായി!'
                  : 'വളരെ നന്നായി!'
                : 'വീണ്ടും ശ്രമിക്കാം'}
        </h1>
        {answer === null && !paused && (
          <div className="play-workspace">
            <Activity
              key={turn}
              question={{ id, activity_id: id, config } as any}
              focusLanguage="ml"
              onInteraction={() => {
                stop();
                lock(true);
              }}
              onRoundComplete={(r) => {
                lock(false);
                set(!!r.is_correct);
                speak(
                  r.is_correct
                    ? i === 2
                      ? 'phrase-4'
                      : 'phrase-1'
                    : 'phrase-5',
                );
              }}
            />
          </div>
        )}
        <div className="mv-actions">
          {answer === null ? (
            <>
              {!paused && (
                <button
                  className="mv-btn primary"
                  disabled={mute || busy}
                  onClick={() => (playing ? stop() : speak())}
                >
                  <Icon name={playing ? 'pause' : 'sound'} />
                  {playing ? 'നിർത്തുക' : 'വീണ്ടും കേൾക്കാം'}
                </button>
              )}
              <button
                className="mv-btn"
                disabled={busy}
                onClick={() => {
                  stop();
                  pause(!paused);
                }}
              >
                <Icon name={paused ? 'play' : 'pause'} />
                {paused ? 'തുടരാം' : 'ഇടവേള'}
              </button>
            </>
          ) : (
            <button
              className="mv-btn primary"
              onClick={() => go(answer ? (i + 1) % 3 : i)}
            >
              <Icon name={!answer || i === 2 ? 'again' : 'play'} />
              {!answer ? 'വീണ്ടും' : i === 2 ? 'ആദ്യം മുതൽ' : 'അടുത്തത്'}
            </button>
          )}
        </div>
      </main>
      <dialog ref={panel} onClose={stop}>
        <h2>Malayalam voice</h2>
        <p>
          {mute
            ? 'Unmute to hear a sample.'
            : 'Choose a voice to hear this instruction.'}
        </p>
        <div className="mv-actions">
          {['meera', 'arjun'].map((v) => (
            <button
              key={v}
              className={'mv-btn ' + (v === voice ? 'primary' : '')}
              onClick={() => {
                setVoice(v);
                speak(id, v);
              }}
            >
              <Icon name="sound" />
              {v === 'meera' ? 'Meera' : 'Arjun'}
            </button>
          ))}
        </div>
        <label>
          Speed · {speed}×
          <input
            type="range"
            min=".85"
            max="1.1"
            step=".05"
            value={speed}
            onChange={(e) => {
              setSpeed(+e.target.value);
              if (player.current) player.current.playbackRate = +e.target.value;
            }}
          />
        </label>
        <button className="mv-btn" onClick={() => panel.current?.close()}>
          Done
        </button>
      </dialog>
    </div>
  );
}
createRoot(document.getElementById('root')!).render(<Demo />);
