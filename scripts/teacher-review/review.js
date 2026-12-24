import {
  readFeedback,
  verdicts,
} from '../../src/learning-engine/curriculum/teacherReview';
const $ = (id) => document.getElementById(id);
const put = (id, text) => ($(id).textContent = text);
const keys = ['wording', 'method', 'evidence'];
const labels = [
  'Pending / ബാക്കി',
  'Suitable / യോജിക്കുന്നു',
  'Revise / തിരുത്തണം',
  'Discuss / ചർച്ച ചെയ്യണം',
];
for (const key of keys)
  verdicts.forEach((v, i) => $(key).add(new Option(labels[i], v)));
let responses = rows.map(({ id }) => ({
  id,
  wording: 'PENDING',
  method: 'PENDING',
  evidence: 'PENDING',
  notes: '',
}));
let dirty = false,
  index = 0,
  group = [];
const done = (r) => keys.every((k) => r[k] !== 'PENDING');
function progress() {
  const n = responses.filter(done).length;
  put('count', n + ' of ' + rows.length + ' reviewed across all modules');
  $('meter').max = rows.length;
  $('meter').value = n;
}
$('module').add(new Option('All modules', ''));
for (const [id, name] of new Map(rows.map((r) => [r.module, r.moduleMl])))
  $('module').add(new Option(id + ' · ' + name, id));
function filter() {
  group = rows
    .map((_, i) => i)
    .filter(
      (i) => !$('module').value || rows[i].module === Number($('module').value),
    );
  $('jump').replaceChildren();
  for (const i of group)
    $('jump').add(new Option(rows[i].id + ' · ' + rows[i].en, i));
  show(group[0]);
}
function show(i) {
  index = i;
  const r = rows[i],
    pos = group.indexOf(i);
  $('jump').value = i;
  put('pos', pos + 1 + ' / ' + group.length);
  $('prev').disabled = pos === 0;
  $('next').disabled = pos === group.length - 1;
  for (const k of [
    'ml',
    'en',
    'activity',
    'criterion',
    'reason',
    'transfer',
    'follow',
    'family',
  ])
    put(k, r[k]);
  put(
    'ref',
    r.id + '   ·   Handbook p. ' + r.page + '   /   Bullet ' + r.bullet,
  );
  put(
    'route',
    {
      MATCH: 'Match pairs',
      ORDER: 'Put in order',
      CHOICE: 'Choose an option',
      TEACHER: 'Teacher observation',
      NEW_TOOL: 'New tool required',
    }[r.route],
  );
  put(
    'scope',
    r.scope === 'SKILL_PRACTICE'
      ? 'Practice only. Check the full skill separately.'
      : r.scope
        ? 'Candidate for assessment after review and testing.'
        : r.route === 'TEACHER'
          ? 'Observe the action directly. A tap alone is insufficient.'
          : 'Digital delivery is unavailable. Discuss a supervised alternative.',
  );
  put('materials', r.materials.join(' · '));
  $('steps').replaceChildren(
    ...r.steps.map((s) => {
      const li = document.createElement('li');
      li.textContent = s;
      return li;
    }),
  );
  document.querySelector('details').open = false;
  for (const k of [...keys, 'notes']) $(k).value = responses[i][k];
  progress();
}
for (const k of [...keys, 'notes'])
  $(k).oninput = () => {
    responses[index][k] = $(k).value;
    dirty = true;
    put('status', 'Unsaved changes');
    progress();
  };
$('module').onchange = filter;
$('jump').onchange = () => show(Number($('jump').value));
function move(i) {
  show(i);
  window.scrollTo(0, 0);
}
$('next').onclick = () => move(group[group.indexOf(index) + 1]);
$('prev').onclick = () => move(group[group.indexOf(index) - 1]);
$('open').onclick = () => {
  const p = group.indexOf(index) + 1;
  const i = [...group.slice(p), ...group.slice(0, p)].find(
    (n) => !done(responses[n]),
  );
  if (i !== undefined) move(i);
  else alert('All items in this selection have feedback.');
};
$('save').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ version, responses }, null, 2)], {
      type: 'application/json',
    }),
  );
  a.download = 'Manovikas-feedback-' + Date.now() + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  dirty = false;
  put('status', 'Download requested. Check your Downloads folder.');
};
$('load').onclick = () => $('file').click();
$('file').onchange = async () => {
  const f = $('file').files[0];
  $('file').value = '';
  if (!f) return;
  try {
    if (f.size > 2000000) throw Error();
    const data = readFeedback(JSON.parse(await f.text()), version, rows);
    if (dirty && !confirm('Replace unsaved feedback with this file?')) return;
    responses = data;
    dirty = false;
    $('module').value = '';
    filter();
    show(
      Math.max(
        0,
        responses.findIndex((r) => !done(r)),
      ),
    );
    put('status', 'Feedback loaded');
  } catch {
    put('status', 'Could not load this file. Check the version and format.');
  }
};
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
filter();
