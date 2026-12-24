import { useState } from 'react';
import { handbookDraft } from '../../learning-engine/curriculum/handbook';
const book = handbookDraft();
const modes = [
  ['identify-picture', 'Picture choice'],
  ['order', 'Put in order'],
  ['free-draw', 'Free painting'],
  ['color-shape', 'Colour a picture'],
  ['free-text', 'Write freely'],
];
export default function Creator({ save }: { save: (config: string) => void }) {
  const [mode, change] = useState('identify-picture'),
    [goal, link] = useState(''),
    [labels, set] = useState(['', '', '']),
    [correct, mark] = useState(0),
    [imgs, add] = useState<string[]>([]),
    [err, warn] = useState(''),
    [busy, wait] = useState(false),
    [paper, pick] = useState('house');
  async function image(i: number, file?: File) {
    if (!file) return;
    wait(true);
    warn('');
    try {
      if (
        !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
        file.size > 4000000
      )
        throw Error();
      const img = await createImageBitmap(file);
      const c = document.createElement('canvas');
      c.width = c.height = 280;
      const d = c.getContext('2d')!,
        scale = 280 / Math.max(img.width, img.height);
      d.fillStyle = '#fff';
      d.fillRect(0, 0, 280, 280);
      d.drawImage(
        img,
        (280 - img.width * scale) / 2,
        (280 - img.height * scale) / 2,
        img.width * scale,
        img.height * scale,
      );
      img.close();
      const copy = [...imgs];
      copy[i] = c.toDataURL('image/jpeg', 0.82);
      add(copy);
    } catch {
      warn('Choose a PNG, JPG or WebP under 4 MB.');
    } finally {
      wait(false);
    }
  }
  function create() {
    const values = labels.map((l) => l.trim());
    if (
      (mode === 'order' || mode === 'identify-picture') &&
      (values.some((v) => !v) ||
        new Set(values.map((v) => v.toLowerCase())).size !== 3)
    ) {
      warn('Give each of the three choices a different name.');
      return;
    }
    save(
      JSON.stringify(
        {
          mode,
          objectiveId: goal || undefined,
          ...(mode === 'order'
            ? { items: [values[1], values[2], values[0]], answer: values }
            : mode === 'identify-picture'
              ? {
                  options: values.map((label, i) => ({
                    label,
                    image: imgs[i],
                  })),
                  answer: values[correct],
                }
              : mode === 'color-shape'
                ? { shape: paper }
                : {}),
        },
        null,
        2,
      ),
    );
  }
  return (
    <section className="card card-pad">
      <h3>Build without code</h3>
      <label>
        Interaction
        <select
          className="select"
          value={mode}
          onChange={(e) => change(e.target.value)}
        >
          {modes.map(([v, l]) => (
            <option value={v} key={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label>
        Practice objective (optional)
        <select
          className="select"
          value={goal}
          onChange={(e) => link(e.target.value)}
        >
          <option value="">Unlinked</option>
          {book.objectives.map((o) => (
            <option value={o.id} key={o.id}>
              {o.id} · {o.titleMl}
            </option>
          ))}
        </select>
      </label>
      {mode === 'color-shape' && (
        <select
          aria-label="Drawing"
          className="select"
          value={paper}
          onChange={(e) => pick(e.target.value)}
        >
          {['house', 'flower', 'circle', 'square', 'heart', 'star'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      )}
      {(mode === 'order' || mode === 'identify-picture') && (
        <>
          <p>
            {mode === 'order'
              ? 'Enter the correct order.'
              : 'Select the correct answer. Use approved object pictures without identifiable people.'}
          </p>
          {labels.map((v, i) => (
            <div key={i} className="row wrap" style={{ marginBottom: 10 }}>
              {mode === 'identify-picture' && (
                <input
                  type="radio"
                  aria-label={'Answer ' + (i + 1)}
                  checked={correct === i}
                  onChange={() => mark(i)}
                />
              )}
              <input
                className="input"
                style={{ maxWidth: 230 }}
                aria-label={'Choice ' + (i + 1)}
                placeholder={'Choice ' + (i + 1)}
                value={v}
                onChange={(e) =>
                  set(labels.map((l, j) => (j === i ? e.target.value : l)))
                }
              />
              {mode === 'identify-picture' && (
                <>
                  <input
                    type="file"
                    aria-label={'Picture ' + (i + 1)}
                    disabled={busy}
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => image(i, e.target.files?.[0])}
                  />
                  {imgs[i] && <img alt="" width={48} src={imgs[i]} />}
                </>
              )}
            </div>
          ))}
        </>
      )}
      <p role="alert">{err}</p>
      <button className="btn btn-primary" disabled={busy} onClick={create}>
        Save activity
      </button>
    </section>
  );
}
