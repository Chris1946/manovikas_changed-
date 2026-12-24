import React, { useEffect, useState } from 'react';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import { fmtDate } from '../../lib/format';

type Material = { id: string; title: string; subject?: string; topic?: string; type?: string; file_name?: string; stored_path?: string; created_at: string };

export default function MaterialsPage() {
  const [items, setItems] = useState<Material[]>([]);
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ title: '', subject: '', topic: '', type: 'PDF', source_path: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => setItems(await window.manovikas.materials.list());
  useEffect(() => { load(); }, []);

  const pickFile = async () => {
    const p = await window.manovikas.selectFile({
      title: 'Select learning material',
      properties: ['openFile'],
      filters: [{ name: 'Learning Materials', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'mp3', 'wav', 'mp4', 'docx', 'pptx'] }]
    });
    if (p) setForm(f => ({ ...f, source_path: p, title: f.title || p.split(/[/\\]/).pop() || '' }));
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { setError('Please enter a title.'); return; }
    if (!form.source_path) { setError('Please choose a file to import.'); return; }
    setSaving(true); setError('');
    try {
      await window.manovikas.materials.add({ ...form, title: form.title.trim() });
      setShow(false);
      setForm({ title: '', subject: '', topic: '', type: 'PDF', source_path: '' });
      load();
    } catch (err: any) { setError(err?.message || 'Could not add material.'); }
    finally { setSaving(false); }
  };

  const remove = async (id: string) => {
    if (!confirm('Remove this material from the list? The original copied file may remain in the folder.')) return;
    await window.manovikas.materials.delete(id);
    load();
  };

  return (
    <div>
      <PageHeader title="Learning Materials" subtitle="Import and organise PDFs, pictures, audio and videos. Teachers can update materials without changing the app." action={<button className="btn btn-primary btn-lg" onClick={() => setShow(true)}>+ Add Material</button>} />

      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <div className="notice">Tip: Organise materials by subject and topic. These files are copied into the app's local Learning Materials folder so they work offline.</div>
      </div>

      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📚</div>
          <h3>No learning materials yet</h3>
          <p>Add PDFs, images, audio or videos that teachers want to use.</p>
          <button className="btn btn-primary" onClick={() => setShow(true)}>Add Material</button>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Title</th><th>Subject</th><th>Topic</th><th>Type</th><th>Added</th><th>Actions</th></tr></thead>
            <tbody>
              {items.map(m => (
                <tr key={m.id}>
                  <td style={{ fontWeight: 700, color: '#355251' }}>{m.title}<div className="muted" style={{ fontSize: 12 }}>{m.file_name}</div></td>
                  <td>{m.subject || '-'}</td>
                  <td>{m.topic || '-'}</td>
                  <td><span className="badge">{m.type || 'File'}</span></td>
                  <td>{fmtDate(m.created_at)}</td>
                  <td>
                    <div className="row wrap">
                      <button className="btn btn-secondary" style={{ padding: '8px 12px' }} onClick={() => window.manovikas.openPath(m.stored_path!)}>Open</button>
                      <button className="btn btn-ghost" style={{ padding: '8px 12px' }} onClick={() => remove(m.id)}>Remove</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {show && (
        <Modal title="Add Learning Material" onClose={() => setShow(false)} footer={<>
          <button className="btn btn-ghost" onClick={() => setShow(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={save as any} disabled={saving}>{saving ? 'Saving...' : 'Add Material'}</button>
        </>}>
          <form onSubmit={save}>
            <div className="field">
              <label>File *</label>
              <div className="row">
                <input className="input" value={form.source_path} placeholder="Choose a file..." readOnly />
                <button type="button" className="btn btn-secondary" onClick={pickFile}>Choose file</button>
              </div>
            </div>
            <div className="field">
              <label>Title *</label>
              <input className="input" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} placeholder="e.g. Colours worksheet" />
            </div>
            <div className="form-row">
              <div className="field"><label>Subject</label><input className="input" value={form.subject} onChange={e => setForm({ ...form, subject: e.target.value })} placeholder="e.g. Basic Computer" /></div>
              <div className="field"><label>Topic</label><input className="input" value={form.topic} onChange={e => setForm({ ...form, topic: e.target.value })} placeholder="e.g. Mouse" /></div>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>Type</label>
              <select className="select" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                <option>PDF</option><option>Image</option><option>Audio</option><option>Video</option><option>Document</option><option>Other</option>
              </select>
            </div>
            {error && <div className="notice notice-danger" style={{ marginTop: 12 }}>{error}</div>}
          </form>
        </Modal>
      )}
    </div>
  );
}
