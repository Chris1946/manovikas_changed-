import { useEffect, useState } from 'react';
import { chapter } from '../../learning-engine/curriculum/chapters';
import {
  prepareSpeech,
  speakPlayable,
  stopMalayalam,
} from '../../lib/malayalam';

export function ChapterReader({ id, guide }: { id: string; guide?: string[] }) {
  const [active, setActive] = useState('');
  const [status, notify] = useState('');
  useEffect(() => () => stopMalayalam(), []);
  function listen(key: string, lines: string[]) {
    stopMalayalam();
    notify('');
    if (key === active) return;
    prepareSpeech();
    const next = (i: number) => {
      setActive(key);
      speakPlayable(lines[i], 0.9, notify, (ok) => {
        if (ok && i + 1 < lines.length) next(i + 1);
        else setActive('');
      });
    };
    next(0);
  }
  return (
    <section className="chapter-reader" style={{ margin: '14px 0' }}>
      <div className="row wrap">
        <button
          type="button"
          className="btn btn-secondary"
          data-chapter={id}
          aria-pressed={active === 'chapter'}
          onClick={() => listen('chapter', [chapter(id)])}
        >
          {active === 'chapter'
            ? '■ നിർത്തുക'
            : '▶ പാഠം കേൾക്കാം · Listen to chapter'}
        </button>
        {guide && (
          <button
            type="button"
            className="btn btn-secondary"
            data-guide-audio={id}
            aria-pressed={active === 'guide'}
            onClick={() =>
              listen('guide', [chapter(id), ...guide.filter(Boolean)])
            }
          >
            {active === 'guide' ? '■ Stop guide' : '▶ Read full guide'}
          </button>
        )}
      </div>
      <small role="status">{status}</small>
      <details>
        <summary>Malayalam chapter text</summary>
        <p lang="ml">{chapter(id)}</p>
      </details>
    </section>
  );
}
