import {PaintStudio,type Studio} from './PaintStudio';
import {evaluateActivityResponse} from '../../lib/activityValidation';
﻿import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { AssessmentQuestion } from '../../types';
import { audio } from '../../lib/audio';
import { colourHexFor, optionMeta } from '../../lib/colors';

export type ActivityResult = {
  response_text?: string;
  response_json?: any;
  drawing_data_url?: string;
  is_correct?: boolean;
};

export type ActivityRendererHandle = {
  getResult: () => ActivityResult;
  reset: () => void;
  isDone: () => boolean;
};

import type { Action } from '../../learning-engine/events/RunnerCapture';
import { applyAdaptations, type AccessFlags, type Adjustment, type AdjustmentPolicy } from '../../learning-engine/adaptations';
import './adjustments.css';
import {Picture} from '../../pages/student/Focus';
type Props = {
  focusLanguage?:'ml'|'en'|'both';
  muteEffects?: boolean;
  adjustments?: readonly Adjustment[];
  policy?: AdjustmentPolicy;
  replayDisabled?: boolean;
  onReplay?: (language?: 'ml') => void;
  timer?: React.ReactNode;
  onInteractionEvent?: (type: Action, colour?: string) => void;
  question: AssessmentQuestion;
  disabled?: boolean;
  onInteraction?: () => void;
  /** Called automatically as soon as the child finishes this level. */
  onRoundComplete?: (result: ActivityResult) => void;
};

const BIG_COLOURS = [
  { name: 'Red', value: '#E86C6C', ml: 'ചുവപ്പ്' },
  { name: 'Blue', value: '#5B8DEF', ml: 'നീല' },
  { name: 'Green', value: '#6CCB8A', ml: 'പച്ച' },
  { name: 'Yellow', value: '#F2D266', ml: 'മഞ്ഞ' },
  { name: 'Orange', value: '#F2A65A', ml: 'ഓറഞ്ച്' },
  { name: 'Purple', value: '#8E7CC3', ml: 'പർപ്പിൾ' },
  { name: 'Pink', value: '#F49AC1', ml: 'പിങ്ക്' },
  { name: 'Brown', value: '#A97C50', ml: 'തവിട്ട്' },
  { name: 'Black', value: '#3B3B3B', ml: 'കറുപ്പ്' },
  { name: 'White', value: '#FFFFFF', ml: 'വെളുപ്പ്' },
];

function useConfig(question: AssessmentQuestion) {
  return question.config || {};
}

const OriginalActivity = forwardRef<ActivityRendererHandle, Props & { supports?: AccessFlags }>(function OriginalActivity({ question, focusLanguage, muteEffects, disabled, onInteraction, onInteractionEvent, onRoundComplete, supports }, ref) {
  const sound: typeof audio.sfx = (name) => { if (!supports?.muted && !muteEffects) audio.sfx(name); };
  const cfg = useConfig(question);
  const mode = cfg.mode || inferMode(question.activity_category, question.activity_title);

  const ml = focusLanguage === 'ml';
  // Common state
  const [selected, setSelected] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [clicks, setClicks] = useState(0);
  const [matched, setMatched] = useState<Array<{ left: string; right: string }>>([]);
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [ordered, setOrdered] = useState<string[]>([]);
  const [pool, setPool] = useState<string[]>([]);
  const [multiSelected, setMultiSelected] = useState<string[]>([]);
  const [rightClicked, setRightClicked] = useState(false);
  const [doubleClicked, setDoubleClicked] = useState(false);
  
  const studio=useRef<Studio>(null);
  // auto-complete guard (each level completes exactly once)
  const finishedRef = useRef(false);
  const [submitted, setSubmitted] = useState(false);
  const finishTimer = useRef<number | null>(null);

  const clearFinish = () => {
    finishedRef.current = false;
    setSubmitted(false);
    if (finishTimer.current) {
      window.clearTimeout(finishTimer.current);
      finishTimer.current = null;
    }
  };

  const emitComplete = (result: ActivityResult, delay = 750) => {
    if (finishedRef.current || disabled) return;
    finishedRef.current = true;
    setSubmitted(true);
    if (finishTimer.current) window.clearTimeout(finishTimer.current);
    if (delay <= 0) onRoundComplete?.(result);
    else finishTimer.current = window.setTimeout(() => onRoundComplete?.(result), delay);
  };

  const reset = () => {
    clearFinish();
    setSelected(null);
    setText(cfg.startText || '');
    setClicks(0);
    setMatched([]);
    setSelectedLeft(null);
    setOrdered([]);
    setPool([...(cfg.items || cfg.options || [])].map(String));
    setMultiSelected([]);
    setRightClicked(false);
    setDoubleClicked(false);
    
    studio.current?.reset();
  };

  useEffect(() => { reset(); /* eslint-disable-next-line */ }, [question.id]);
  useEffect(() => () => { if (finishTimer.current) window.clearTimeout(finishTimer.current); }, []);

  const compare = (a: any, b: any) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();
  const answerMatches = (value: any) => (cfg.answer === undefined || cfg.answer === null || cfg.answer === '' ? undefined : compare(value, cfg.answer));

  const matchPairs = (cfg.pairs || []) as Array<any>;
  const matchIsCorrect = (list: Array<{ left: string; right: string }>) => {
    if (matchPairs.length === 0) return undefined;
    if (list.length !== matchPairs.length) return false;
    return list.every((m) => matchPairs.some((p) => compare(p.left, m.left) && compare(p.right, m.right)));
  };
  const orderIsCorrect = (list: string[]) => {
    const answer = Array.isArray(cfg.answer) ? cfg.answer : null;
    if (!answer || answer.length === 0) return undefined;
    return answer.length === list.length && list.every((v, i) => compare(v, answer[i]));
  };
  const groupIsCorrect = (keys: string[], allTargets: Array<{ label: string }>, label: string) => {
    if (!label) return undefined;
    const labels = keys.map((k) => allTargets[Number(k.slice(k.lastIndexOf('-') + 1))]?.label);
    return labels.length > 0 && labels.length === allTargets.filter(t => compare(t.label,label)).length && labels.every((l) => compare(l, label));
  };

  function buildResult(): ActivityResult {
    if (mode === 'free-text' || mode === 'type-target' || mode === 'enter-key' || mode === 'backspace-fix') {
      return { response_text: text, response_json: { text }, is_correct: cfg.targetText ? compare(text, cfg.targetText) : undefined };
    }
    if (mode === 'single-click' || mode === 'double-click' || mode === 'right-click') {
      return { response_json: { clicks, doubleClicked, rightClicked }, response_text: `clicks=${clicks}, doubleClicked=${doubleClicked}, rightClicked=${rightClicked}` };
    }
    if (mode === 'group-select') {
      return { response_json: { selected: multiSelected }, response_text: multiSelected.join(', '), is_correct: groupIsCorrect(multiSelected, (cfg.targets || cfg.items || []).map((t: any) => optionMeta(t)), String(cfg.selectLabel || cfg.target || '')) };
    }
    if (mode === 'match') {
      return { response_json: { matched }, response_text: matched.map(m => `${m.left} -> ${m.right}`).join('; '), is_correct: matchIsCorrect(matched) };
    }
    if (mode === 'order') {
      return { response_json: { ordered }, response_text: ordered.join(', '), is_correct: orderIsCorrect(ordered) };
    }
    if (mode === 'identify-color' || mode === 'identify-picture' || mode === 'identify-number' || mode === 'identify-letter' || mode === 'identify') {
      return { response_json: { selected }, response_text: selected || '', is_correct: answerMatches(selected) };
    }
    if (mode === 'counting') {
      return { response_json: { selected, count: cfg.count }, response_text: selected || '', is_correct: answerMatches(selected) };
    }
    if(mode==='free-draw'||mode==='color-shape')return studio.current?.result()??{};
    return { response_text: text || selected || '', response_json: { text, selected, matched, ordered } };
  }

  useImperativeHandle(ref, () => ({
    getResult: buildResult,
    reset,
    isDone: () => finishedRef.current,
  }));

  const commonClick = (type: Action = 'OPTION_SELECTED', colour?: string) => {
    onInteractionEvent?.(type, colour);
    onInteraction?.();
    sound('click');
  };

  // --- Renderers ---
  if (supports?.tapPractice) {
    return <button className="big-target" disabled={disabled || clicks > 0} onClick={() => {
      commonClick();
      setClicks(1);
      emitComplete({response_json:{clicks:1,doubleClicked:false,rightClicked:false,alternative:'single-tap'},response_text:'Single tap practice'},800);
    }}>{clicks ? '✓' : 'ഒരിക്കൽ തൊടുക'}</button>;
  }

  if (mode === 'single-click') {
    return (
      <div style={{ textAlign: 'center' }}>
        <button
          className={`big-target ${clicks > 0 ? 'done' : ''}`}
          disabled={disabled || submitted}
          onClick={() => {
            commonClick();
            const next = clicks + 1;
            setClicks(next);
            if (next === 1) {

              emitComplete({ ...buildResult(), response_json: { clicks: next }, response_text: `clicks=${next}` }, 800);
            }
          }}
        >
          {clicks > 0 ? '✓' : (ml ? 'തൊടൂ' : cfg.targetLabel || 'Click me')}
        </button>
      </div>
    );
  }

  if (mode === 'double-click') {
    return (
      <div style={{ textAlign: 'center' }}>
        <button
          className={`big-target ${doubleClicked ? 'done' : ''}`}
          disabled={disabled || submitted}
          onDoubleClick={() => {
            commonClick();
            setDoubleClicked(true);
            const next = clicks + 1;
            setClicks(next);

            emitComplete({ response_json: { clicks: next, doubleClicked: true, rightClicked: false }, response_text: `clicks=${next}, doubleClicked=true` }, 800);
          }}
          onClick={() => { commonClick(); setClicks(c => c + 1); }}
        >
          {doubleClicked ? '✓' : (ml ? 'രണ്ടു തവണ ക്ലിക്ക് ചെയ്യൂ' : cfg.targetLabel || 'Double click me')}
        </button>
      </div>
    );
  }

  if (mode === 'right-click') {
    return (
      <div style={{ textAlign: 'center' }}>
        <button
          className={`big-target ${rightClicked ? 'done' : ''}`}
          disabled={disabled || submitted}
          onContextMenu={(e) => {
            e.preventDefault();
            commonClick();
            setRightClicked(true);
            const next = clicks + 1;
            setClicks(next);

            emitComplete({ response_json: { clicks: next, doubleClicked: false, rightClicked: true }, response_text: `clicks=${next}, rightClicked=true` }, 800);
          }}
          onClick={() => { commonClick(); setClicks(c => c + 1); }}
        >
          {rightClicked ? '✓' : (ml ? 'റൈറ്റ് ക്ലിക്ക് ചെയ്യൂ' : cfg.targetLabel || 'Right click me')}
        </button>
      </div>
    );
  }

  if (mode === 'group-select') {
    const rawTargets: any[] = cfg.targets || cfg.items || ['Star', 'Star', 'Star', 'Circle'];
    const targets = rawTargets.map((t) => ({ ...optionMeta(t), key: '' }));
    const selectLabel = String(cfg.selectLabel || cfg.target || '');
    const needed = targets.filter(t => compare(t.label, selectLabel)).length || targets.length;
    return (
      <div>
        <div className="choice-grid" style={{ maxWidth: 1000, margin: '0 auto' }}>
          {targets.map((t, i) => {
            const key = `${t.label}-${i}`;
            const isSel = multiSelected.includes(key);
            return (
              <button
                key={key}
                aria-pressed={isSel}
                className={`choice-btn colour-choice ${isSel ? 'selected' : ''}`}
                disabled={disabled || submitted}
                onClick={() => {
                  commonClick();
                  const next = isSel ? multiSelected.filter(x => x !== key) : [...multiSelected, key];
                  setMultiSelected(next);
                  const count = next.filter((k) => {
                    const idx = Number(k.slice(k.lastIndexOf('-') + 1));
                    return compare(targets[idx]?.label, selectLabel);
                  }).length;
                  if (count >= needed) {

                    emitComplete({ response_json: { selected: next }, response_text: next.map(k => k.slice(0, k.lastIndexOf('-'))).join(', '), is_correct: groupIsCorrect(next, targets, selectLabel) }, 1000);
                  }
                }}
              >
                {t.hex ? (
                  <span className="choice-swatch" style={{ background: t.hex, borderColor: t.label.toLowerCase() === 'white' ? '#D8DEDC' : undefined }} />
                ) : (
                  <span style={{ fontSize: 44, display: 'block', marginBottom: 8 }}>{t.emoji || iconFor(t.label)}</span>
                )}
                {(!ml || !t.ml) && t.label}
                {focusLanguage!=='en' && t.ml && <span className="choice-ml">{t.ml}</span>}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (mode === 'type-target' || mode === 'free-text' || mode === 'enter-key' || mode === 'backspace-fix') {
    const target = cfg.targetText as string | undefined;
    const placeholder = ml ? 'ഇവിടെ എഴുതൂ' : cfg.placeholder || (target ? `Type: ${target}` : 'Type here...');
    
    return (
      <div className="type-area">
        {mode === 'backspace-fix' && <div className="type-hint" style={{ marginBottom: 12 }}>{ml ? 'വാക്ക് തിരുത്തൂ' : 'Fix the word'}</div>}
        <input
          className="type-input"
          value={text}
          disabled={disabled || submitted}
          placeholder={placeholder}
          onChange={e => {
            if (e.target.value) onInteractionEvent?.('TEXT_ENTERED');
            onInteraction?.();
            sound('click');
            const value = e.target.value;
            setText(value);
            if (mode !== 'enter-key' && target && compare(value, target) && value.length > 0) {


              emitComplete({ response_text: value, response_json: { text: value }, is_correct: true }, 1000);
            }
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              

              if (text.trim() && (mode === 'free-text' || mode === 'enter-key')) {

                emitComplete({ ...buildResult(), response_json: { text, enterPressed: true } }, 400);
              }
            }
          }}
          autoFocus
        />
        {target && <div className="type-hint">{ml ? '' : 'Target '}<strong style={{ color: '#2F6F6A' }}>{target}</strong></div>}
        {mode === 'enter-key' && <div className="type-hint">{ml ? 'Enter അമർത്തൂ' : 'Press Enter'}</div>}
      </div>
    );
  }

  if (mode === 'match') {
    const allPairs = (cfg.pairs || []) as Array<any>;
    const size = supports?.chunkSize;
    const offset = size ? Math.floor(matched.length / size) * size : 0;
    const pairs = size ? allPairs.slice(offset, offset + size) : allPairs;
    const lefts = pairs.map(p => p.left);
    const rights = shuffleOnce(pairs.map(p => p.right), question.id);
    const isLeftMatched = (l: string) => matched.some(m => m.left === l);
    const isRightMatched = (r: string) => matched.some(m => m.right === r);
    return (
      <div style={{ width: '100%' }}>
        <div className="match-grid">
          <div className="match-col">
            {lefts.map((l: string, i: number) => {
              const pair = pairs[i] || {};
              const hex = pair.leftColor || colourHexFor(l);
              return (
                <button
                  key={i}
                  className={`match-item ${selectedLeft === l ? 'selected' : ''} ${isLeftMatched(l) ? 'matched' : ''}`}
                  disabled={disabled || submitted || isLeftMatched(l)}
                  onClick={() => { commonClick(); setSelectedLeft(l); }}
                >
                  {hex && <span className="match-swatch" style={{ background: hex, borderColor: compare(l, 'white') ? '#D8DEDC' : undefined }} />}
                  <span>{pair.leftEmoji ? `${pair.leftEmoji} ` : ''}{l}</span>
                </button>
              );
            })}
          </div>
          <div className="match-col">
            {rights.map((r: string, i: number) => {
              const pair = pairs.find(p => p.right === r) || {};
              const hex = pair.rightColor || colourHexFor(r);
              return (
                <button
                  key={i}
                  className={`match-item ${isRightMatched(r) ? 'matched' : ''}`}
                  disabled={disabled || submitted || isRightMatched(r) || !selectedLeft}
                  onClick={() => {
                    commonClick('PAIR_SELECTED');
                    if (!selectedLeft) return;
                    const next = [...matched.filter(m => m.left !== selectedLeft && m.right !== r), { left: selectedLeft, right: r }];
                    setMatched(next);
                    setSelectedLeft(null);
                    if (next.length === allPairs.length) {

                      emitComplete({ response_json: { matched: next }, response_text: next.map(m => `${m.left} -> ${m.right}`).join('; '), is_correct: matchIsCorrect(next) }, 1000);
                    }
                  }}
                >
                  {hex && <span className="match-swatch" style={{ background: hex, borderColor: compare(r, 'white') ? '#D8DEDC' : undefined }} />}
                  <span>{r}</span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="match-links">{matched.length} / {allPairs.length} · {selectedLeft ? (ml ? 'വലതുവശത്ത് തൊടൂ' : 'Choose on the right') : (ml ? 'ഇടതുവശത്ത് തൊടൂ' : 'Choose on the left')}</div>
      </div>
    );
  }

  if (mode === 'order') {
    const items: string[] = (cfg.items || []).map(String);
    const answer: string[] = Array.isArray(cfg.answer) ? cfg.answer.map(String) : [];
    const needed = answer.length || items.length;
    return (
      <div style={{ width: '100%' }}>
        <div className="type-hint" style={{ marginBottom: 10 }}>{ml ? 'ക്രമത്തിൽ തൊടൂ' : 'Tap in order'}</div>
        <div className="order-row">
          {pool.map((item: string, idx: number) => {
            const hex = colourHexFor(item);
            return (
              <button
                key={`${item}-${idx}`}
                className={`order-chip ${hex ? 'has-colour' : ''}`}
                disabled={disabled || submitted}
                onClick={() => {
                  commonClick('ITEM_PLACED');
                  const next = [...ordered, item];
                  setOrdered(next);
                  setPool(p => p.filter((_, i) => i !== idx));
                  if (next.length >= needed) {

                    emitComplete({ response_json: { ordered: next }, response_text: next.join(', '), is_correct: orderIsCorrect(next) }, 1000);
                  }
                }}
              >
                {hex && <span className="order-swatch" style={{ background: hex, borderColor: compare(item, 'white') ? '#D8DEDC' : undefined }} />}
                {item}
              </button>
            );
          })}
        </div>
        <div className="order-answer">
          {ordered.length === 0 ? <span className="muted">{ml ? 'ക്രമം' : 'Your order'}</span> : ordered.map((item: string, idx: number) => {
            const hex = colourHexFor(item);
            return (
              <button
                key={`${item}-${idx}`}
                className="order-chip selected"
                disabled={disabled || submitted}
                onClick={() => { commonClick('ITEM_PLACED'); setPool(p => [...p, item]); setOrdered(o => o.filter((_, i) => i !== idx)); }}
              >
                {hex && <span className="order-swatch" style={{ background: hex }} />}
                {item}
              </button>
            );
          })}
        </div>
        <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
          <button className="btn btn-secondary" disabled={disabled || submitted} onClick={() => { onInteractionEvent?.('ROUND_RESET'); setOrdered([]); setPool([...items]); }}>{ml ? 'മായ്ക്കൂ' : 'Clear order'}</button>
        </div>
      </div>
    );
  }

  if (mode === 'identify-color') {
    const options = (cfg.options || BIG_COLOURS).map((o: any) => {
      const meta = optionMeta(o);
      return { label: meta.label || o.name, hex: meta.hex || o.value || colourHexFor(o.name), ml: meta.ml || o.name_ml, key: meta.label };
    });
    return (
      <div style={{ width: '100%' }}>
        {(cfg.prompt || cfg.prompt_ml) && (
          <div className="round-question">
            {cfg.prompt_ml && <div className="round-question-ml">{cfg.prompt_ml}</div>}
            {cfg.prompt && <div className="round-question-en">{cfg.prompt}</div>}
          </div>
        )}
        <div className="choice-grid colour-grid" style={{ maxWidth: 980, margin: '0 auto' }}>
          {options.map((o: any) => (
            <button
              key={o.key}
              className={`choice-btn colour-choice ${selected === o.label ? 'selected' : ''}`}
              disabled={disabled || submitted}
              onClick={() => {
                commonClick('COLOUR_PICKED', o.hex);
                setSelected(o.label);
                const correct = answerMatches(o.label);

                emitComplete({ response_json: { selected: o.label }, response_text: o.label, is_correct: correct }, 1100);
              }}
            >
              <span className="choice-swatch big" style={{ background: o.hex || '#EEE', borderColor: compare(o.label, 'white') ? '#D8DEDC' : undefined }} />
              {(!focusLanguage||focusLanguage!=='ml'||!o.ml)&&o.label}
              {focusLanguage!=='en'&&o.ml && <span className="choice-ml">{o.ml}</span>}
            </button>
          ))}
        </div>
        {!focusLanguage && selected && <div className="type-hint">Selected: <strong>{selected}</strong></div>}
      </div>
    );
  }

  if (mode === 'identify-picture') {
    const options = cfg.options || [];
    return (
      <div style={{ width: '100%' }}>
        {(cfg.prompt || cfg.prompt_ml) && (
          <div className="round-question">
            {cfg.prompt_ml && <div className="round-question-ml">{cfg.prompt_ml}</div>}
            {cfg.prompt && <div className="round-question-en">{cfg.prompt}</div>}
          </div>
        )}
        <div className="choice-grid" style={{ maxWidth: 980, margin: '0 auto' }}>
          {options.map((o: any) => {
            const hex = o.color || o.value || colourHexFor(o.label);
            return (
              <button
                key={o.label}
                className={`choice-btn ${selected === o.label ? 'selected' : ''}`}
                disabled={disabled || submitted}
                onClick={() => {
                  commonClick();
                  setSelected(o.label);
                  const correct = answerMatches(o.label);

                  emitComplete({ response_json: { selected: o.label }, response_text: o.label, is_correct: correct }, 1100);
                }}
              >
                {focusLanguage&&question.activity_id==='builtin-pic-identify'&&['Apple','Ball','Car','Fish'].includes(o.label)?
                  <><Picture name={o.label}/><span className="mv-sr">{focusLanguage==='en'?o.label:({Apple:'ആപ്പിൾ',Ball:'പന്ത്',Car:'കാർ',Fish:'മീൻ'} as Record<string,string>)[o.label]}</span></>
                  :<>{typeof o.image==='string'&&o.image.startsWith('data:image/jpeg;base64,')?<img src={o.image} alt="" style={{width:110,maxWidth:'100%',borderRadius:12}}/>:<span style={{fontSize:56}}>{o.emoji||'▧'}</span>}{o.label}</>}
                {hex && <span className="choice-swatch tiny" style={{ background: hex }} />}
              </button>
            );
          })}
        </div>
        {!focusLanguage && selected && <div className="type-hint">Selected: <strong>{selected}</strong></div>}
      </div>
    );
  }

  if ((cfg.multiSelect || cfg.multiple) && Array.isArray(cfg.options)) {
    const values:string[]=cfg.options.map((v:unknown)=>typeof v==='object'&&v!==null&&'label' in v?String(v.label):String(v));
    return <div><div className="choice-grid">
      {values.map((label,i)=><button key={i} className={'choice-btn '+(multiSelected.includes(label)?'selected':'')}
        aria-pressed={multiSelected.includes(label)} disabled={disabled||submitted} onClick={()=>{
          commonClick();
          setMultiSelected(old=>old.includes(label)?old.filter(v=>v!==label):[...old,label]);
        }}>{label}</button>)}
      </div>
      <button className="btn btn-primary" disabled={!multiSelected.length||disabled||submitted} onClick={()=>{
        const response={selected:multiSelected};
        const evaluation=evaluateActivityResponse(question,{response_json:response});
        emitComplete({response_text:multiSelected.join(', '),response_json:{...response,answer_status:evaluation.status},is_correct:evaluation.isCorrect??undefined},0);
      }}>{ml?'ശരി':'Submit'}</button></div>
  }

  if (mode === 'identify' || mode === 'identify-number' || mode === 'identify-letter') {
    const options = (cfg.options || cfg.items || []).map((x: any) => typeof x === 'string' ? { label: x } : x);
    return (
      <div style={{ width: '100%' }}>
        {(cfg.prompt || cfg.prompt_ml) && (
          <div className="round-question">
            {cfg.prompt_ml && <div className="round-question-ml">{cfg.prompt_ml}</div>}
            {cfg.prompt && <div className="round-question-en">{cfg.prompt}</div>}
          </div>
        )}
        <div className="choice-grid" style={{ maxWidth: 980, margin: '0 auto' }}>
          {options.map((o: any, idx: number) => {
            const meta = optionMeta(o);
            const label = meta.label;
            const hex = meta.hex;
            return (
              <button
                key={idx}
                className={`choice-btn ${selected === label ? 'selected' : ''} ${mode === 'identify-letter' || mode === 'identify-number' ? 'letter-choice' : ''}`}
                disabled={disabled || submitted}
                onClick={() => {
                  commonClick();
                  setSelected(label);
                  const correct = answerMatches(label);

                  emitComplete({ response_json: { selected: label }, response_text: label, is_correct: correct }, 1100);
                }}
              >
                {meta.emoji && <span style={{ fontSize: 44, display: 'block', marginBottom: 6 }}>{meta.emoji}</span>}
                {o.image && !meta.emoji && <span style={{ fontSize: 44, display: 'block', marginBottom: 6 }}>{iconFor(o.image)}</span>}
                {hex && <span className="choice-swatch" style={{ background: hex }} />}
                {label}
                {meta.ml && <span className="choice-ml">{meta.ml}</span>}
              </button>
            );
          })}
        </div>
        {!focusLanguage && selected && <div className="type-hint">Selected: <strong>{selected}</strong></div>}
      </div>
    );
  }

  if (mode === 'counting') {
    const options = (cfg.options || []).map(String);
    const count = Number(cfg.count || 0);
    const symbol = cfg.symbol || '⭐';
    return (
      <div style={{ width: '100%', textAlign: 'center' }}>
        <div className="count-stage">
          {Array.from({ length: count }).map((_, i) => <span key={i} style={{ margin: '0 6px' }}>{symbol}</span>)}
        </div>
        <div className="round-question">{cfg.prompt_ml ? <div className="round-question-ml">{cfg.prompt_ml}</div> : null}<div className="round-question-en">{cfg.prompt || 'How many?'}</div></div>
        <div className="choice-grid" style={{ maxWidth: 700, margin: '0 auto' }}>
          {options.map((o: string) => (
            <button
              key={o}
              className={`choice-btn ${selected === o ? 'selected' : ''}`}
              disabled={disabled || submitted}
              onClick={() => {
                commonClick();
                setSelected(o);
                const correct = answerMatches(o);

                emitComplete({ response_json: { selected: o, count }, response_text: o, is_correct: correct }, 1100);
              }}
            >
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if(mode==='free-draw'||mode==='color-shape')return <PaintStudio key={question.id} ref={studio} ml={ml} initial={mode==='free-draw'?'blank':cfg.shape||'circle'} disabled={disabled||submitted} touch={onInteraction} notify={onInteractionEvent} large={!!supports?.size}/>;
  // Fallback: simple text input
  return (
    <div className="type-area">
      <input
        className="type-input"
        value={text}
        disabled={disabled || submitted}
        placeholder="Type here..."
        onChange={e => {
          if (e.target.value) onInteractionEvent?.('TEXT_ENTERED');
          setText(e.target.value);
          if (cfg.answer && compare(e.target.value, cfg.answer)) {
            emitComplete({ response_text: e.target.value, is_correct: true }, 800);
          }
        }}
      />
    </div>
  );
});

// The caller supplies a reviewed plan before a trial starts. No plan keeps
// the original component tree, results, controls and completion timers.
const ActivityRenderer = forwardRef<ActivityRendererHandle, Props>(function ActivityRenderer(props, ref) {
  const {question:q, adjustments, policy, onReplay, timer} = props;
  const plan = adjustments?.length ? applyAdaptations(q.config || {}, adjustments, policy) : undefined;
  const quiet = plan?.flags.music === false || plan?.flags.muted;
  useEffect(() => { if (quiet) audio.stopMusic(); }, [quiet]);
  if (!plan) return <OriginalActivity {...props} ref={ref} />;
  const {config,flags,diff}=plan;
  if (!diff.length) return <OriginalActivity {...props} ref={ref} />;
  const ml = flags.shortInstruction || q.activity_instructions_ml;
  return <div className="access-trial" data-size={flags.size} data-calm={flags.calm} data-muted={flags.muted}>
    {!flags.hideTimer && timer}
    {!props.focusLanguage && flags.language && ml && <p lang="ml">{ml}</p>}
    {!props.focusLanguage && flags.replay && <button type="button" className="btn btn-secondary" disabled={props.disabled || props.replayDisabled || flags.muted} onClick={()=>{
      if (onReplay) onReplay(flags.language);
      else void audio.narrate({ml:ml || '',en:q.activity_instructions || ''}, flags.language || 'both');
    }}>വീണ്ടും കേൾക്കുക</button>}
    {flags.demonstration && <div className="access-example" lang="ml">ഉദാഹരണം <span aria-hidden="true">☝ ▢</span> ഒരു ചിത്രം തൊടുക</div>}
    {flags.guided && <p lang="ml">ആദ്യം നോക്കുക. പിന്നെ ഒരു ഉത്തരം തിരഞ്ഞെടുക്കുക.</p>}
    {flags.guided && !flags.hideHint && typeof config.hintMl === 'string' && <p lang="ml">{config.hintMl}</p>}
    <OriginalActivity key={JSON.stringify([q.id,adjustments,flags])} {...props} ref={ref} supports={flags} question={{...q,config}} />
  </div>;
});

export default ActivityRenderer;

function inferMode(category: string, title: string): string {
  const t = (title || '').toLowerCase();
  if (category === 'Mouse Operations') {
    if (t.includes('double')) return 'double-click';
    if (t.includes('right')) return 'right-click';
    if (t.includes('group') || t.includes('select multiple')) return 'group-select';
    return 'single-click';
  }
  if (category === 'Keyboard Operations') {
    if (t.includes('enter')) return 'enter-key';
    if (t.includes('backspace')) return 'backspace-fix';
    if (t.includes('name') || t.includes('free')) return 'free-text';
    return 'type-target';
  }
  if (category === 'Colour Activities') {
    if (t.includes('match')) return 'match';
    if (t.includes('tap') || t.includes('find')) return 'group-select';
    return 'identify-color';
  }
  if (category === 'Drawing & Colouring') return t.includes('colour') || t.includes('color') ? 'color-shape' : 'free-draw';
  return 'free-text';
}

function iconFor(name: string) {
  const n = String(name || '').toLowerCase();
  if (n.includes('monitor')) return '🖥️';
  if (n.includes('keyboard')) return '⌨️';
  if (n.includes('mouse')) return '🖱️';
  if (n.includes('cpu')) return '🗄️';
  if (n.includes('star')) return '⭐';
  if (n.includes('circle')) return '⚪';
  if (n.includes('square')) return '🟦';
  if (n.includes('triangle')) return '🔺';
  return '🧩';
}

function shuffleOnce<T>(arr: T[], seedKey: string): T[] {
  const a = [...arr];
  let seed = 0;
  for (let i = 0; i < seedKey.length; i++) seed += seedKey.charCodeAt(i);
  for (let i = a.length - 1; i > 0; i--) {
    seed = (seed * 9301 + 49297) % 233280;
    const j = seed % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

