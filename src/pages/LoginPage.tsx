import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../state/AppContext';
import './login.css';

export default function LoginPage() {
  const { setTeacher } = useApp();
  const nav = useNavigate();
  const [username, setUsername] = useState('teacher');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [setup, step] =
    useState<Awaited<ReturnType<typeof window.manovikas.auth.state>>>();
  const [admin, secure] = useState('');
  const [previous, legacy] = useState('');
  React.useEffect(() => {
    window.manovikas.auth
      .state()
      .then(step)
      .catch(() => setError('Could not load accounts.'));
  }, []);
  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (setup?.required) {
        await window.manovikas.auth.setup({
          teacherPassword: password,
          adminPassword: admin,
          previous,
        });
        step(await window.manovikas.auth.state());
        setUsername('admin');
        setPassword('');
        secure('');
        legacy('');
        return;
      }
      const t = await window.manovikas.login(username.trim(), password);
      if (!t) {
        setError('Incorrect username or password. Please try again.');
        return;
      }
      setTeacher(t);
      nav(t.role === 'admin' ? '/admin' : '/');
    } catch (err: any) {
      setError(err?.message || 'Could not log in.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="login-decor login-decor-a" />
      <div className="login-decor login-decor-b" />
      <div className="login-decor login-decor-c" />

      <div className="login-shell">
        <div className="login-hero">
          <div className="login-badge">Manovikas Special School</div>
          <h1 className="login-title">A friendly place to learn and grow.</h1>
          <p className="login-subtitle">
            A simple computer-based learning and assessment space for teachers
            and children. One student at a time, at a comfortable pace.
          </p>
          <div className="login-illustration" aria-hidden="true">
            <div className="illo-sun" />
            <div className="illo-cloud illo-cloud-1" />
            <div className="illo-cloud illo-cloud-2" />
            <div className="illo-ground">
              <div className="illo-plant illo-plant-1" />
              <div className="illo-plant illo-plant-2" />
              <div className="illo-friend">
                <div className="friend-face">
                  <span className="friend-eye" />
                  <span className="friend-eye" />
                  <span className="friend-smile" />
                </div>
                <div className="friend-body" />
              </div>
              <div className="illo-blocks">
                <span className="illo-block b1">A</span>
                <span className="illo-block b2">1</span>
                <span className="illo-block b3">★</span>
              </div>
            </div>
          </div>
          <p className="login-hero-note">Teacher-guided • Offline learning</p>
        </div>

        <div className="login-card card">
          <div className="login-card-inner">
            <div className="login-card-top">
              <div className="login-card-icon">👩‍🏫</div>
              <h2>
                {setup?.required ? 'Set up this device' : 'Staff sign in'}
              </h2>
              <p>
                <span>
                  {setup?.required
                    ? 'Set distinct passwords of 12–128 characters. Store both safely.'
                    : 'Use your teacher or admin account.'}
                </span>
              </p>
            </div>

            <form onSubmit={onSubmit} className="login-form">
              {setup?.required ? (
                <>
                  <p>Teacher account · {setup.username}</p>
                  {setup.previous && (
                    <label>
                      Existing teacher password
                      <input
                        required
                        type="password"
                        className="input"
                        value={previous}
                        onChange={(e) => legacy(e.target.value)}
                      />
                    </label>
                  )}
                  <label>
                    New teacher password
                    <input
                      required
                      type="password"
                      className="input"
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </label>
                  <label>
                    New admin password
                    <input
                      required
                      type="password"
                      className="input"
                      minLength={12}
                      maxLength={128}
                      autoComplete="new-password"
                      value={admin}
                      onChange={(e) => secure(e.target.value)}
                    />
                  </label>
                </>
              ) : (
                <>
                  <div className="field">
                    <label htmlFor="username">Username</label>
                    <input
                      id="username"
                      className="input input-lg"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      autoComplete="username"
                      placeholder="Enter username"
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="password">Password</label>
                    <input
                      id="password"
                      type="password"
                      className="input input-lg"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete="current-password"
                      placeholder="Enter password"
                    />
                  </div>
                </>
              )}
              {error && (
                <div className="notice notice-danger" role="alert">
                  {error}
                </div>
              )}
              <button
                type="submit"
                className="btn btn-primary btn-xl login-submit"
                disabled={!setup || loading}
              >
                {loading
                  ? 'Please wait…'
                  : setup?.required
                    ? 'Create accounts'
                    : 'Sign in'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
