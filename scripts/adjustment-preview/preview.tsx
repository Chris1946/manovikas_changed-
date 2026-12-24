import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles/global.css';
import '../../src/pages/student/student.css';
import ActivityRenderer from '../../src/components/activities/ActivityRenderer';
import { audio } from '../../src/lib/audio';
import {
  applyAdaptations,
  type Adjustment,
} from '../../src/learning-engine/adaptations';
import './preview.css';
audio.allowMusic(false);
const examples = [
  {
    name: 'Choose a number',
    text: 'മൂന്ന് തിരഞ്ഞെടുക്കുക',
    config: {
      mode: 'identify-number',
      objectiveId: 'example-number',
      options: ['1', '2', '3', '4'],
      answer: '3',
      prompt_ml: 'മൂന്ന് തിരഞ്ഞെടുക്കുക',
      scaffolds: [
        {
          id: 'two',
          indices: [1, 2],
          objectiveId: 'example-number',
          preservesObjective: true,
        },
      ],
    },
  },
  {
    name: 'Match four pairs',
    text: 'ഒരേ രൂപങ്ങൾ ചേർക്കുക',
    config: {
      mode: 'match',
      pairs: ['●', '▲', '■', '★'].map((left) => ({ left, right: left })),
    },
  },
  {
    name: 'Practise a double-click',
    text: 'രണ്ടുതവണ ക്ലിക്ക് ചെയ്യുക',
    config: { mode: 'double-click' },
  },
  {
    name: 'Practise a right-click',
    text: 'വലത് ബട്ടൺ അമർത്തുക',
    config: { mode: 'right-click' },
  },
];
const supports: [string, Adjustment][] = [
  ['Larger targets', { type: 'INCREASE_TARGET_SIZE', size: 'EXTRA_LARGE' }],
  ['Malayalam replay', { type: 'REPEAT_INSTRUCTION' }],
  ['Reduce motion and music', { type: 'REDUCE_DISTRACTIONS' }],
  ['Mute all audio', { type: 'MUTE_AUDIO' }],
  ['Hide timer', { type: 'PROVIDE_EXTRA_TIME_OR_NO_TIMER' }],
];
function App() {
  const [index, setIndex] = useState(0),
    [chosen, choose] = useState<string[]>([]),
    [approve, confirm] = useState(false),
    [round, reset] = useState(0),
    [feedback, show] = useState('');
  const example = examples[index];
  const variant: [string, Adjustment] =
    index === 0
      ? ['Two choices', { type: 'REDUCE_OPTIONS', variant: 'two' }]
      : index === 1
        ? ['Two pairs per round', { type: 'CHUNK_TASK', size: 2 }]
        : ['Single tap practice', { type: 'SIMPLIFY_GESTURE' }];
  const reviewed: [string, Adjustment][] = [variant];
  if (!index)
    reviewed.push(['Show a demonstration', { type: 'VISUAL_DEMONSTRATION' }]);
  const actions = [...supports, ...reviewed]
    .filter(([title]) => chosen.includes(title))
    .map(([, a]) => a);
  const policy = {
    mode: 'PRACTICE' as const,
    enabled: supports.map(([, a]) => a.type),
    approved: approve ? actions : [],
  };
  const plan = applyAdaptations(example.config, actions, policy);
  const question = {
    id: 'demo-' + index,
    config: example.config,
    question_number: 1,
    activity_instructions_ml: example.text,
    activity_instructions: example.name,
    activity_category: '',
    activity_title: example.name,
    activity_id: 'sample',
    assessment_id: 'sample',
    total_active_ms: 0,
    folder_path: '',
    status: 'pending',
  };
  function restart() {
    reset(round + 1);
    show('');
    audio.cancelSpeech();
  }
  function item([title, a]: [string, Adjustment]) {
    return (
      <label key={title}>
        <input
          type="checkbox"
          checked={chosen.includes(title)}
          onChange={() => {
            restart();
            confirm(false);
            choose(
              chosen.includes(title)
                ? chosen.filter((c) => c !== title)
                : [...chosen, title],
            );
          }}
        />
        {title}
      </label>
    );
  }
  return (
    <>
      <header>
        <b>MANOVIKAS</b>　/　Activity preview{' '}
        <span>Offline · Synthetic data</span>
      </header>
      <main>
        <aside>
          <h2>Activity</h2>
          <select
            aria-label="Activity"
            value={index}
            onChange={(e) => {
              setIndex(Number(e.target.value));
              choose([]);
              confirm(false);
              restart();
            }}
          >
            {examples.map((ex, i) => (
              <option key={i} value={i}>
                {ex.name}
              </option>
            ))}
          </select>
          <h2>Access supports</h2>
          {supports.map(item)}
          <h2>Needs review</h2>
          {reviewed.map(item)}
          <label className="approve">
            <input
              type="checkbox"
              checked={approve}
              disabled={!reviewed.some(([title]) => chosen.includes(title))}
              onChange={(e) => {
                restart();
                confirm(e.target.checked);
              }}
            />
            Simulate teacher approval
          </label>
        </aside>
        <section>
          <div className="status">
            <b>
              {plan.diff.length ? 'Adjusted practice' : 'Original activity'}
            </b>
            <button className="btn btn-secondary" onClick={restart}>
              Try again
            </button>
          </div>
          {plan.recommendations.length > 0 && (
            <p className="review">
              Changes awaiting teacher approval stay off.
            </p>
          )}
          <div className="stage">
            <h1 lang="ml">
              {plan.flags.tapPractice ? 'ഒരിക്കൽ തൊടുക' : example.text}
            </h1>
            {!plan.flags.hideTimer && <small>Sample timer · 00:12</small>}
            <ActivityRenderer
              key={round}
              question={question}
              adjustments={actions}
              policy={policy}
              disabled={!!feedback}
              onReplay={() => {
                void audio.narrate(
                  {
                    ml: plan.flags.tapPractice ? 'ഒരിക്കൽ തൊടുക' : example.text,
                    en: '',
                  },
                  'ml',
                );
              }}
              onRoundComplete={(r) =>
                show(
                  r.is_correct === undefined
                    ? 'Practice complete · Ungraded'
                    : r.is_correct
                      ? 'Correct'
                      : 'Try another round',
                )
              }
            />
            <h2 role="status">{feedback}</h2>
          </div>
          <footer>
            Try a support, then compare the result. Each change restarts the
            example. Approval applies only to this preview. No student records
            are opened or saved.
          </footer>
        </section>
      </main>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
