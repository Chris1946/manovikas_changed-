import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import type { Student } from '../../types';

export default function StudentsPage() {
  const nav = useNavigate();
  const [students, setStudents] = useState<Student[]>([]);
  const [search, setSearch] = useState('');
  const [section, setSection] = useState('');
  const [grade, setGrade] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', section: '', grade: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    const list = await window.manovikas.students.list({ search, section: section || undefined, grade: grade || undefined });
    setStudents(list);
  };
  useEffect(() => { load(); }, []); // initial
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [search, section, grade]);

  const sections = useMemo(() => Array.from(new Set(students.map(s => s.section).filter(Boolean))) as string[], [students]);
  const grades = useMemo(() => Array.from(new Set(students.map(s => s.grade).filter(Boolean))) as string[], [students]);

  const onCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('Please enter the student name.'); return; }
    setSaving(true); setError('');
    try {
      const created = await window.manovikas.students.create({
        name: form.name.trim(),
        section: form.section.trim(),
        grade: form.grade.trim(),
        notes: form.notes.trim(),
      });
      setShowAdd(false);
      setForm({ name: '', section: '', grade: '', notes: '' });
      await load();
      nav(`/students/${created.id}`);
    } catch (err: any) {
      setError(err?.message || 'Could not save student.');
    } finally { setSaving(false); }
  };

  return (
    <div>
      <PageHeader
        title="Students"
        subtitle="Add a new student or open an existing profile. Each student keeps one permanent record."
        action={<button className="btn btn-primary btn-lg" onClick={() => setShowAdd(true)}>+ Add Student</button>}
      />

      <div className="card card-pad" style={{ marginBottom: 20 }}>
        <div className="grid-3">
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Search by name</label>
            <input className="input" placeholder="Type a student name..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Section</label>
            <select className="select" value={section} onChange={e => setSection(e.target.value)}>
              <option value="">All sections</option>
              {sections.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="field" style={{ marginBottom: 0 }}>
            <label>Grade / Class</label>
            <select className="select" value={grade} onChange={e => setGrade(e.target.value)}>
              <option value="">All grades</option>
              {grades.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
        </div>
      </div>

      {students.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🧒</div>
          <h3>No students found</h3>
          <p>Add a student to create their permanent profile and assessment folder.</p>
          <button className="btn btn-primary" onClick={() => setShowAdd(true)}>Add Student</button>
        </div>
      ) : (
        <div className="grid-3">
          {students.map(s => (
            <button key={s.id} className="card student-card" onClick={() => nav(`/students/${s.id}`)}>
              <div className="student-avatar">{(s.name || '?').charAt(0).toUpperCase()}</div>
              <div className="student-card-body">
                <div className="student-name">{s.name}</div>
                <div className="student-meta">{s.section || 'Section not set'}{s.grade ? ` • Grade ${s.grade}` : ''}</div>
                <div className="student-id">ID: {s.id}</div>
              </div>
              <div className="student-card-arrow">Open →</div>
            </button>
          ))}
        </div>
      )}

      {showAdd && (
        <Modal title="Add New Student" onClose={() => setShowAdd(false)} footer={<>
          <button className="btn btn-ghost" onClick={() => setShowAdd(false)}>Cancel</button>
          <button className="btn btn-primary" onClick={onCreate as any} disabled={saving}>{saving ? 'Saving...' : 'Save Student'}</button>
        </>}>
          <form onSubmit={onCreate}>
            <div className="field">
              <label>Student name *</label>
              <input className="input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Aaron" autoFocus />
            </div>
            <div className="form-row">
              <div className="field">
                <label>Section</label>
                <input className="input" value={form.section} onChange={e => setForm({ ...form, section: e.target.value })} placeholder="e.g. Primary" />
              </div>
              <div className="field">
                <label>Class / Grade</label>
                <input className="input" value={form.grade} onChange={e => setForm({ ...form, grade: e.target.value })} placeholder="e.g. 1" />
              </div>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label>Notes (optional)</label>
              <textarea className="textarea" value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Any helpful note for teachers (optional)" />
            </div>
            {error && <div className="notice notice-danger" style={{ marginTop: 12 }}>{error}</div>}
          </form>
        </Modal>
      )}

      <style>{`
        .student-card { padding: 18px; display:flex; align-items:center; gap: 14px; text-align:left; border:1px solid var(--border); cursor:pointer; background:white; }
        .student-card:hover { transform: translateY(-2px); box-shadow: var(--shadow); border-color: #D7E8E4; }
        .student-avatar { width: 54px; height: 54px; border-radius: 18px; background: #EAF4F1; color: #3F7D75; display:flex; align-items:center; justify-content:center; font-size: 24px; font-weight: 800; flex-shrink:0; }
        .student-card-body { min-width:0; flex:1; }
        .student-name { font-size: 20px; font-weight: 800; color: #2F5654; margin-bottom: 4px; }
        .student-meta { color: #6A7A79; font-size: 14px; }
        .student-id { color: #8A9897; font-size: 12px; margin-top: 6px; font-weight: 700; }
        .student-card-arrow { color: #5E9A93; font-weight: 800; font-size: 14px; }
      `}</style>
    </div>
  );
}
