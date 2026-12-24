import { list, choices, controls } from '../../lib/lessonSpeech';
import { scheduleCue } from '../../lib/malayalam';
import { useState, useEffect, useRef } from 'react';
import {
  speakPlayable,
  stopMalayalam,
  prepareSpeech,
} from '../../lib/malayalam';
import { useApp } from '../../state/AppContext';
const lessons = [
  {
    title: '🛒 കടയിൽ',
    english: 'Shopping',
    steps: [
      ['അഞ്ചു രൂപയുടെ പഴം എടുക്കൂ', ['🥛 ₹10', '🍌 ₹5', '🍚 ₹20'], 1],
      ['അഞ്ചു രൂപ കൊടുക്കൂ', ['₹5', '₹2', '₹10'], 0],
      ['സാധനം കിട്ടി. എന്തു പറയാം?', ['വേണ്ട', 'നന്ദി'], 1],
    ],
  },
  {
    title: '🫧 കൈ കഴുകാം',
    english: 'Handwashing',
    steps: [
      ['ആദ്യം കൈ നനയ്ക്കാം', ['🧻 തുടയ്ക്കാം', '🚰 നനയ്ക്കാം'], 1],
      ['സോപ്പ് എടുക്കൂ', ['🧼 സോപ്പ്', '🥛 പാൽ'], 0],
      ['കൈകൾ നന്നായി ഉരയ്ക്കാം', ['👐 ഉരയ്ക്കാം', '👕 വസ്ത്രം ധരിക്കാം'], 0],
      ['സോപ്പ് കഴുകിക്കളയാം', ['🧻 തുടയ്ക്കാം', '🚰 കഴുകാം'], 1],
      ['കൈ ഉണക്കാം', ['🧻 തുടയ്ക്കാം', '🧼 സോപ്പ്'], 0],
    ],
  },
  {
    title: '🎒 സ്കൂളിലേക്ക്',
    english: 'Getting ready',
    steps: [
      ['ഷർട്ട് എടുക്കൂ', ['👕 ഷർട്ട്', '🧢 തൊപ്പി'], 0],
      ['കാലിൽ ഇടാൻ ഷൂസ് എടുക്കൂ', ['🎒 ബാഗ്', '👟 ഷൂസ്'], 1],
      ['പുസ്തകം ബാഗിൽ വയ്ക്കാം', ['🎒 ബാഗ്', '🛏️ കിടക്ക'], 0],
    ],
  },
] as const;
export default function Everyday() {
  const box = useRef<HTMLDialogElement>(null);
  const [index, pick] = useState(-1),
    [step, advance] = useState(0),
    [answer, set] = useState(''),
    [hint, help] = useState(false),
    [quiet, mute] = useState(false),
    [paused, pause] = useState(false);
  const row = lessons[index]?.steps[step];
  const { settings } = useApp();
  const voice = settings.voiceNarration && !quiet;
  const prompt = paused
    ? 'ഇടവേള'
    : answer || (row ? (hint ? row[1][row[2]] : row[0]) : 'നന്നായി ചെയ്തു!');
  const [status, notify] = useState('');
  const good = answer === 'ശരി!';
  const line =
    index < 0
      ? ''
      : list(
          answer,
          good
            ? 'അടുത്തത്'
            : row
              ? list(
                  row[0],
                  choices(row[1]),
                  hint && 'സൂചന',
                  hint && row[1][row[2]],
                )
              : list(prompt, 'വീണ്ടും കളിക്കാം'),
        );
  useEffect(() => {
    if (!voice || paused || index < 0) return;
    const timer = scheduleCue(
      () =>
        speakPlayable(
          list(lessons[index].title, line, controls(box.current)),
          0.9,
          notify,
        ),
      220,
    );
    return () => {
      clearTimeout(timer);
      stopMalayalam();
    };
  }, [index, step, line, voice, paused, hint]);
  function reset() {
    set('');
    help(false);
    pause(false);
  }
  function choose(i: number) {
    reset();
    advance(0);
    pick(i);
    if (voice) prepareSpeech();
    box.current?.showModal();
  }
  return (
    <details style={{ marginBottom: 20 }}>
      <summary>Everyday practice · 3 short games</summary>
      <p>
        Unscored practice without a camera or saved history. Demonstrate the
        real task separately.
      </p>
      <div className="row wrap">
        {lessons.map((x, i) => (
          <button
            className="btn btn-secondary"
            key={x.english}
            onClick={() => choose(i)}
          >
            {x.title} · {x.english}
          </button>
        ))}
      </div>
      <dialog
        className="everyday"
        ref={box}
        onClose={() => {
          stopMalayalam();
          pick(-1);
        }}
        lang="ml"
      >
        <header>
          <button onClick={() => box.current?.close()}>← മടങ്ങാം</button>
          <button onClick={() => pause(!paused)}>
            {paused ? 'തുടരാം' : 'ഇടവേള'}
          </button>
        </header>
        {index >= 0 && !paused && (
          <>
            <h2>{lessons[index].title}</h2>
            <h1>{row?.[0] || prompt}</h1>
            {row && (
              <div className="row wrap">
                {row[1].map((v, i) => (
                  <button
                    data-every-option
                    key={v}
                    disabled={good}
                    className={hint && i === row[2] ? 'show-answer' : ''}
                    onClick={() => {
                      if (i === row[2]) set('ശരി!');
                      else {
                        if (answer) {
                          if (hint && voice) speakPlayable(line, 0.9, notify);
                          help(true);
                        }
                        set('വീണ്ടും ശ്രമിക്കാം');
                      }
                    }}
                  >
                    {v}
                  </button>
                ))}
              </div>
            )}
            <p role="status">{answer}</p>
            {good && (
              <button
                onClick={() => {
                  reset();
                  advance(step + 1);
                }}
              >
                അടുത്തത് →
              </button>
            )}
            {!row && (
              <button onClick={() => choose(index)}>വീണ്ടും കളിക്കാം</button>
            )}
            <small role="status">{status}</small>
            <footer>
              {voice && (
                <button
                  onClick={() =>
                    speakPlayable(
                      list(lessons[index].title, line, controls(box.current)),
                      0.9,
                      notify,
                    )
                  }
                >
                  ↺ കേൾക്കാം
                </button>
              )}
              {row && !good && (
                <button onClick={() => help(true)}>സഹായം</button>
              )}
              {settings.voiceNarration && (
                <button onClick={() => mute(!quiet)}>
                  {quiet ? 'ശബ്ദം ഓൺ' : 'ശബ്ദം ഓഫ്'}
                </button>
              )}
            </footer>
          </>
        )}
      </dialog>
    </details>
  );
}
