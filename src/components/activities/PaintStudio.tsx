import {
  forwardRef,
  useRef,
  useLayoutEffect,
  useState,
  useImperativeHandle,
  type PointerEvent,
} from 'react';
import type { ActivityResult } from './ActivityRenderer';
import type { Action } from '../../learning-engine/events/RunnerCapture';
import './paint.css';

const tools = [
  ['pen', '✎', 'Brush', 'ബ്രഷ്'],
  ['fill', '◩', 'Fill', 'നിറയ്ക്കാം'],
  ['rub', '▱', 'Eraser', 'റബർ'],
  ['line', '╱', 'Line', 'വര'],
  ['box', '□', 'Rectangle', 'ചതുരം'],
  ['oval', '○', 'Oval', 'വട്ടം'],
];
const colourNames = [
  'കറുപ്പ്',
  'വെള്ള',
  'ചുവപ്പ്',
  'ഓറഞ്ച്',
  'മഞ്ഞ',
  'പച്ച',
  'നീലപ്പച്ച',
  'നീല',
  'വയലറ്റ്',
  'പിങ്ക്',
  'തവിട്ട്',
  'ചാരനിറം',
];
const colours = [
  '#202c39',
  '#fdfdfd',
  '#cd324c',
  '#ff802e',
  '#ffcf30',
  '#288956',
  '#0a9ca5',
  '#2563cf',
  '#7746be',
  '#dc569c',
  '#885335',
  '#84959c',
];
const papers = [
  ['blank', 'Blank', 'ഒഴിഞ്ഞ താൾ'],
  ['heart', 'Heart', 'ഹൃദയം'],
  ['star', 'Star', 'നക്ഷത്രം'],
  ['circle', 'Circle', 'വട്ടം'],
  ['square', 'Square', 'ചതുരം'],
  ['house', 'House', 'വീട്'],
  ['flower', 'Flower', 'പൂവ്'],
];
const W = 960,
  H = 480;
type Point = { x: number; y: number };
type Snapshot = { image: ImageData; paper: string; changed: boolean };
export type Studio = { result: () => ActivityResult; reset: () => void };
type Options = {
  ml?: boolean;
  initial?: string;
  disabled?: boolean;
  notify?: (action: Action, colour?: string) => void;
  touch?: () => void;
  large?: boolean;
  standalone?: boolean;
  speak?: (line: string) => void;
};

export function fillRegion(
  image: ImageData,
  x: number,
  y: number,
  hex: string,
) {
  const pixels = new Uint32Array(
      image.data.buffer,
      image.data.byteOffset,
      image.width * image.height,
    ),
    w = image.width;
  const origin = y * w + x,
    old = pixels[origin];
  const rgb = hex
    .slice(1)
    .match(/../g)!
    .map((c) => parseInt(c, 16));
  const shade = new Uint32Array(Uint8Array.from([...rgb, 255]).buffer)[0];
  if (old === shade) return false;
  const stack = new Int32Array(pixels.length);
  let count = 0;
  function push(i: number) {
    if (pixels[i] === old) {
      pixels[i] = shade;
      stack[count++] = i;
    }
  }
  push(origin);
  while (count) {
    const i = stack[--count];
    if (i % w) push(i - 1);
    if (i % w < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < pixels.length - w) push(i + w);
  }
  return true;
}
export const PaintStudio = forwardRef<Studio, Options>(function PaintStudio(
  {
    ml = true,
    initial = 'blank',
    disabled,
    notify,
    touch,
    large,
    standalone,
    speak,
  },
  ref,
) {
  const canvas = useRef<HTMLCanvasElement>(null),
    current = useRef<{
      id: number;
      start: Point;
      last: Point;
      base: Snapshot;
    } | null>(null);
  const undo = useRef<Snapshot[]>([]),
    redo = useRef<Snapshot[]>([]),
    dirty = useRef(false);
  const [tool, select] = useState(initial === 'blank' ? 'pen' : 'fill'),
    [colour, ink] = useState('#2563cf'),
    [size, resize] = useState(large ? 22 : 12),
    [paper, choose] = useState(initial),
    [, bump] = useState(0);
  const refresh = () => bump((n) => n + 1);
  function ctx() {
    return canvas.current!.getContext('2d', { willReadFrequently: true })!;
  }
  function snapshot() {
    return {
      image: ctx().getImageData(0, 0, W, H),
      paper,
      changed: dirty.current,
    };
  }
  function remember(s: Snapshot) {
    undo.current.push(s);
    if (undo.current.length > 15) undo.current.shift();
    redo.current = [];
    refresh();
  }
  function travel(from: Snapshot[], to: Snapshot[]) {
    if (disabled || current.current || !from.length) return;
    to.push(snapshot());
    const s = from.pop()!;
    ctx().putImageData(s.image, 0, 0);
    dirty.current = s.changed;
    choose(s.paper);
    touch?.();
    refresh();
  }
  function template(name: string, reset = false) {
    if (current.current) return;
    if (!reset) {
      remember(snapshot());
      touch?.();
      notify?.('ROUND_RESET');
    }
    choose(name);
    dirty.current = false;
    const c = ctx();
    c.fillStyle = 'white';
    c.fillRect(0, 0, W, H);
    if (name === 'house' || name === 'flower') {
      c.lineWidth = 6;
      c.strokeStyle = '#253740';
      c.lineJoin = 'round';
      if (name === 'house') {
        c.stroke(
          new Path2D(
            'M290 205L480 46L670 205ZM318 205V422H642V205M449 422V298H520V422M352 247H412V307H352ZM548 247H608V307H548Z',
          ),
        );
        c.beginPath();
        c.arc(746, 106, 47, 0, Math.PI * 2);
        c.stroke();
      } else {
        c.stroke(
          new Path2D(
            'M480 274V440M480 399Q370 423 335 333Q460 318 480 399M480 375Q585 392 621 309Q516 297 480 375',
          ),
        );
        for (let i = 0; i < 6; i++) {
          c.save();
          c.translate(480, 179);
          c.rotate((Math.PI * i) / 3);
          c.beginPath();
          c.ellipse(0, -93, 43, 63, 0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          c.restore();
        }
        c.beginPath();
        c.arc(480, 179, 54, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }
    } else if (name !== 'blank') drawShape(c, W, H, 'white', name);
    select(name === 'blank' ? 'pen' : 'fill');
    refresh();
  }
  function reset() {
    current.current = null;
    undo.current = [];
    redo.current = [];
    template(initial, true);
  }
  useLayoutEffect(reset, [initial]);
  useImperativeHandle(ref, () => ({
    reset,
    result: () =>
      dirty.current
        ? {
            drawing_data_url: canvas.current!.toDataURL('image/png'),
            response_text: '[Drawing saved]',
            response_json: { shape: paper, tool, shapeColor: colour },
          }
        : {},
  }));
  const pos = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(
        0,
        Math.min(W - 1, Math.floor(((e.clientX - r.left) * W) / r.width)),
      ),
      y: Math.max(
        0,
        Math.min(H - 1, Math.floor(((e.clientY - r.top) * H) / r.height)),
      ),
    };
  };
  function down(e: PointerEvent<HTMLCanvasElement>) {
    if (disabled || current.current || e.button !== 0) return;
    const p = pos(e),
      base = snapshot(),
      c = ctx();
    if (tool === 'fill') {
      const img = c.getImageData(0, 0, W, H);
      if (!fillRegion(img, p.x, p.y, colour)) return;
      c.putImageData(img, 0, 0);
    } else {
      e.currentTarget.setPointerCapture(e.pointerId);
      current.current = { id: e.pointerId, start: p, last: p, base };
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = c.fillStyle = tool === 'rub' ? '#ffffff' : colour;
      c.lineWidth = size;
      c.beginPath();
      c.arc(p.x, p.y, size / 2, 0, Math.PI * 2);
      c.fill();
    }
    dirty.current = true;
    remember(base);
    touch?.();
    notify?.('CANVAS_STROKE_STARTED');
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const s = current.current;
    if (!s || s.id !== e.pointerId || disabled) return;
    const p = pos(e),
      c = ctx(),
      a = s.start;
    if (p.x === s.last.x && p.y === s.last.y) return;
    if (tool !== 'pen' && tool !== 'rub') c.putImageData(s.base.image, 0, 0);
    c.beginPath();
    if (tool === 'box') c.rect(a.x, a.y, p.x - a.x, p.y - a.y);
    else if (tool === 'oval')
      c.ellipse(
        (p.x + a.x) / 2,
        (p.y + a.y) / 2,
        Math.abs(p.x - a.x) / 2,
        Math.abs(p.y - a.y) / 2,
        0,
        0,
        Math.PI * 2,
      );
    else {
      const b = tool === 'line' ? a : s.last;
      c.moveTo(b.x, b.y);
      c.lineTo(p.x, p.y);
    }
    c.stroke();
    s.last = p;
  }
  function release(e: PointerEvent<HTMLCanvasElement>) {
    if (current.current?.id === e.pointerId) current.current = null;
  }
  function colourChange(hex: string) {
    ink(hex);
    if (tool === 'rub') select('pen');
    touch?.();
    notify?.('COLOUR_PICKED', hex);
  }
  return (
    <div
      className={'paint-studio' + (large ? ' spacious' : '')}
      lang={ml ? 'ml' : 'en'}
    >
      {speak && (
        <button
          data-paint-listen
          onClick={() =>
            speak(
              [
                'ഒരു ചിത്രം തിരഞ്ഞെടുക്കാം. നിറം കൊടുക്കാം.',
                ...tools.map((t) => t[3]),
                ...papers.map((t) => t[2]),
                ...colourNames,
                'മറ്റൊരു നിറം',
                'ബ്രഷിന്റെ വലിപ്പം',
                'തിരുത്താം',
                'വീണ്ടും വരയ്ക്കാം',
                'മായ്ക്കാം',
                'ചിത്രം സൂക്ഷിക്കാം',
              ].join('. '),
            )
          }
        >
          എല്ലാം കേൾക്കാം
        </button>
      )}
      <fieldset disabled={disabled}>
        <div>
          {tools.map(([key, icon, en, label]) => (
            <button
              key={key}
              data-tool={key}
              aria-pressed={tool === key}
              onClick={() => {
                select(key);
                speak?.(label);
              }}
            >
              <b>{icon}</b> {ml ? label : en}
            </button>
          ))}
          <select
            aria-label="Picture"
            value={paper}
            onChange={(e) => {
              template(e.target.value);
              speak?.(e.target.selectedOptions[0].text);
            }}
          >
            {papers.map(([key, en, label]) => (
              <option value={key} key={key}>
                {ml ? label : en}
              </option>
            ))}
          </select>
        </div>
        <div>
          {colours.map((hex, i) => (
            <button
              className="ink"
              key={hex}
              aria-label={hex}
              aria-pressed={colour === hex}
              style={{ background: hex }}
              onClick={() => {
                colourChange(hex);
                speak?.(colourNames[i]);
              }}
            >
              {colour === hex ? '✓' : ''}
            </button>
          ))}
          <input
            title="Custom colour"
            aria-label="Custom colour"
            type="color"
            value={colour}
            onChange={(e) => colourChange(e.target.value)}
          />
          <input
            type="range"
            aria-label="Brush size"
            min="2"
            max="65"
            value={size}
            onChange={(e) => resize(+e.target.value)}
          />
          <button
            disabled={!undo.current.length}
            aria-label="Undo"
            onClick={() => {
              travel(undo.current, redo.current);
              speak?.('തിരുത്താം');
            }}
          >
            ↶
          </button>
          <button
            disabled={!redo.current.length}
            aria-label="Redo"
            onClick={() => {
              travel(redo.current, undo.current);
              speak?.('വീണ്ടും വരയ്ക്കാം');
            }}
          >
            ↷
          </button>
          <button
            onClick={() => {
              template(paper);
              speak?.('മായ്ക്കാം');
            }}
          >
            {ml ? 'മായ്ക്കാം' : 'Clear'}
          </button>
          {standalone && (
            <button
              disabled={!dirty.current}
              onClick={() => {
                const a = document.createElement('a');
                a.href = canvas.current!.toDataURL('image/png');
                a.download = 'My-art.png';
                a.click();
                speak?.('ചിത്രം സൂക്ഷിക്കാം');
              }}
            >
              ↓ PNG
            </button>
          )}
        </div>
      </fieldset>
      <canvas
        width={W}
        height={H}
        aria-label="Painting canvas"
        ref={canvas}
        className="draw-canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={(e) => {
          move(e);
          release(e);
        }}
        onLostPointerCapture={release}
        onPointerCancel={release}
      />
    </div>
  );
});
function drawShape(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  color: string,
  shape: string,
) {
  const cx = w / 2,
    cy = h / 2,
    r = Math.min(w, h) * 0.3;
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = '#9FB3B0';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (shape === 'star') {
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.46;
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = cx + Math.cos(ang) * rad;
      const y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  } else if (shape === 'heart') {
    const top = cy - r * 0.72;
    ctx.moveTo(cx, cy + r * 0.85);
    ctx.bezierCurveTo(
      cx - r * 1.25,
      cy - r * 0.15,
      cx - r * 0.82,
      top - r * 0.5,
      cx,
      top,
    );
    ctx.bezierCurveTo(
      cx + r * 0.82,
      top - r * 0.5,
      cx + r * 1.25,
      cy - r * 0.15,
      cx,
      cy + r * 0.85,
    );
    ctx.closePath();
  } else if (shape === 'square') {
    ctx.rect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7);
  } else {
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
