import Creator from './Creator';
import React, { useEffect, useState } from 'react';
import PracticePreview from './PracticePreview';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import type { Activity } from '../../types';

const CATEGORIES = [
  'Computer Awareness',
  'Mouse Operations',
  'Keyboard Operations',
  'Colour Activities',
  'Picture Matching & Identification',
  'Number Activities',
  'English Letters & Words',
  'Drawing & Colouring',
];

export default function ActivityLibraryPage() {
  const [preview, setPreview] = useState<Activity>();
  const [items, setItems] = useState<Activity[]>([]);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [show, setShow] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [form, setForm] = useState({
    category: CATEGORIES[0],
    title: '',
    instructions: '',
    instructions_ml: '',
    configText: '{\n  "mode": "free-text"\n}',
  });
  const [error, setError] = useState('');

  const load = async () => {
    await window.manovikas.activities.seedDefaults();
    const list = await window.manovikas.activities.list({
      category: category || undefined,
      search: search || undefined,
    });
    setItems(list);
  };
  useEffect(() => {
    load();
  }, [category, search]);

  const openNew = () => {
    setEditing(null);
    setForm({
      category: CATEGORIES[0],
      title: '',
      instructions: '',
      instructions_ml: '',
      configText: '{\n  "mode": "free-text"\n}',
    });
    setError('');
    setShow(true);
  };
  const openEdit = (a: Activity) => {
    setEditing(a);
    setForm({
      category: a.category,
      title: a.title,
      instructions: a.instructions || '',
      instructions_ml: a.instructions_ml || '',
      configText: JSON.stringify(a.config || {}, null, 2),
    });
    setError('');
    setShow(true);
  };
  const save = async (value = form.configText) => {
    if (!form.title.trim()) {
      setError('Title is required.');
      return;
    }
    let config: any = {};
    try {
      config = JSON.parse(value || '{}');
    } catch {
      setError('Config must be valid JSON.');
      return;
    }
    const payload = {
      ...editing,
      category: form.category,
      title: form.title.trim(),
      instructions: form.instructions,
      instructions_ml: form.instructions_ml,
      config,
    };
    if (editing) await window.manovikas.activities.update(payload);
    else await window.manovikas.activities.create(payload);
    setShow(false);
    load();
  };
  const remove = async (a: Activity) => {
    if (a.is_builtin) {
      alert(
        'Built-in activities cannot be deleted, but you can create your own copy.',
      );
      return;
    }
    if (!confirm('Delete this activity?')) return;
    await window.manovikas.activities.delete(a.id);
    load();
  };

  return (
    <div>
      <PageHeader
        title="Activity Library"
        subtitle="Preview an activity before adding it to a question set."
        action={
          <button className="btn btn-primary btn-lg" onClick={openNew}>
            + New Activity
          </button>
        }
      />

      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <div className="grid-2">
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Category</label>
            <select
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Search</label>
            <input
              className="input"
              placeholder="Search activities..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="grid-3">
        {items.map((a) => (
          <div
            key={a.id}
            className="card card-pad"
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div className="row-between">
              <span className="badge">{a.category}</span>
              {a.is_builtin ? (
                <span
                  className="muted"
                  style={{ fontSize: 12, fontWeight: 700 }}
                >
                  Built-in
                </span>
              ) : (
                <span className="muted" style={{ fontSize: 12 }}>
                  Custom
                </span>
              )}
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: '#2F5654' }}>
              {a.title}
            </div>
            <div
              className="muted"
              style={{ fontSize: 14, lineHeight: 1.6, minHeight: 44 }}
            >
              {a.instructions || 'No instructions'}
            </div>
            <div className="row wrap" style={{ marginTop: 'auto' }}>
              <button className="btn btn-primary" onClick={() => setPreview(a)}>
                Preview
              </button>
              <button
                className="btn btn-secondary"
                style={{ padding: '8px 12px' }}
                onClick={() => openEdit(a)}
              >
                {a.is_builtin ? 'Details' : 'Edit'}
              </button>
              {!a.is_builtin && (
                <button
                  className="btn btn-ghost"
                  style={{ padding: '8px 12px' }}
                  onClick={() => remove(a)}
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {preview && (
        <PracticePreview
          activity={preview}
          close={() => setPreview(undefined)}
        />
      )}
      {show && (
        <Modal
          title={
            editing
              ? editing.is_builtin
                ? 'Activity Details (built-in)'
                : 'Edit Activity'
              : 'New Activity'
          }
          onClose={() => setShow(false)}
          wide
          footer={
            <>
              <button className="btn btn-ghost" onClick={() => setShow(false)}>
                Close
              </button>
              {editing && !editing.is_builtin && (
                <button className="btn btn-primary" onClick={() => save()}>
                  Save Activity
                </button>
              )}
              {editing?.is_builtin && (
                <button
                  className="btn btn-primary"
                  onClick={async () => {
                    // save as copy
                    let config: any = {};
                    try {
                      config = JSON.parse(form.configText || '{}');
                    } catch {
                      setError('Config must be valid JSON.');
                      return;
                    }
                    await window.manovikas.activities.create({
                      category: form.category,
                      title: `${form.title} (Copy)`,
                      instructions: form.instructions,
                      instructions_ml: form.instructions_ml,
                      config,
                      is_builtin: 0,
                    });
                    setShow(false);
                    load();
                  }}
                >
                  Save as Copy
                </button>
              )}
            </>
          }
        >
          <div className="grid-2">
            <div className="field">
              <label>Category</label>
              <select
                className="select"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                disabled={!!editing?.is_builtin}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Title *</label>
              <input
                className="input"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                disabled={!!editing?.is_builtin}
              />
            </div>
          </div>
          <div className="field">
            <label>Instructions (English)</label>
            <textarea
              className="textarea"
              value={form.instructions}
              onChange={(e) =>
                setForm({ ...form, instructions: e.target.value })
              }
              disabled={!!editing?.is_builtin}
            />
          </div>
          <div className="field">
            <label>Instructions (Malayalam, optional)</label>
            <textarea
              className="textarea"
              value={form.instructions_ml}
              onChange={(e) =>
                setForm({ ...form, instructions_ml: e.target.value })
              }
              disabled={!!editing?.is_builtin}
            />
          </div>
          {!editing ? (
            <Creator save={(v) => void save(v)} />
          ) : (
            <div className="field" style={{ marginBottom: 0 }}>
              <label>Activity Config (JSON)</label>
              <textarea
                className="textarea"
                style={{
                  minHeight: 220,
                  fontFamily: 'monospace',
                  fontSize: 13,
                }}
                value={form.configText}
                onChange={(e) =>
                  setForm({ ...form, configText: e.target.value })
                }
                disabled={!!editing?.is_builtin}
              />
              <div className="helper">
                This controls the activity behaviour (options, target text,
                colours, items). Built-in activities can be saved as a copy to
                customise.
              </div>
            </div>
          )}
          {error && (
            <div className="notice notice-danger" style={{ marginTop: 12 }}>
              {error}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
