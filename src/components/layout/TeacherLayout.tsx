import React from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../../state/AppContext';
import { audio } from '../../lib/audio';
import './layout.css';

const groups = [
  [['/', 'Home', '🏠']],
  [['/students', 'Students', '👥']],
  [
    ['/learn', 'Learn', '📗'],
    ['/curriculum', 'Curriculum'],
    ['/activities', 'Activity Library'],
    ['/materials', 'Learning Materials'],
    ['/smart-search', 'Smart Search'],
  ],
  [
    ['/assessment-setup', 'Assess', '🧩'],
    ['/question-sets', 'Question Sets'],
  ],
  [
    ['/analytics', 'Progress', '📊'],
    ['/history', 'Assessment History'],
    ['/reports', 'Reports'],
  ],
  [['/settings', 'Settings', '⚙️']],
];
export default function TeacherLayout() {
  const { teacher, setTeacher, settings } = useApp();
  const nav = useNavigate();
  const loc = useLocation();
  const group =
    groups.find((g) =>
      g.some(
        ([path]) =>
          loc.pathname === path || loc.pathname.startsWith(path + '/'),
      ),
    ) ?? groups[0];

  // The teacher area stays calm – stop the assessment music when we come back here.
  React.useEffect(() => {
    audio.stopMusic();
    audio.cancelSpeech();
  }, []);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand" onClick={() => nav('/')}>
          <div className="brand-mark">M</div>
          <div>
            <div className="brand-name">Manovikas</div>
            <div className="brand-tag">Learning & Assessment</div>
          </div>
        </div>

        <nav className="side-nav">
          {groups.map((g) => (
            <NavLink
              key={g[0][0]}
              to={g[0][0]}
              aria-label={g[0][1]}
              className={'side-nav-item' + (group === g ? ' active' : '')}
            >
              <span aria-hidden="true" className="side-nav-icon">
                {g[0][2]}
              </span>
              <span className="side-nav-label">{g[0][1]}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="teacher-pill">
            <div className="teacher-avatar">👩‍🏫</div>
            <div className="teacher-meta">
              <div className="teacher-name">
                {teacher?.display_name || settings.teacherName || 'Teacher'}
              </div>
              <div className="teacher-role">Teacher area</div>
            </div>
          </div>
          <button
            className="btn btn-ghost sidebar-logout"
            onClick={async () => {
              await window.manovikas.auth.logout();
              setTeacher(null);
              nav('/login');
            }}
          >
            Log out
          </button>
        </div>
      </aside>

      <div className="main-content">
        <div className="topbar">
          <div className="topbar-left">
            <span className="topbar-school">
              Manovikas Special School, Sasthamcotta
            </span>
          </div>
          <div className="topbar-right">
            <span className="topbar-note">
              Offline-first • One student at a time
            </span>
          </div>
        </div>
        <main className="page">
          {group.length > 1 && (
            <nav className="section-tabs">
              {group.map(([path, label]) => (
                <NavLink key={path} to={path}>
                  {path === '/learn'
                    ? 'Start Learning'
                    : path === '/analytics'
                      ? 'Learning Insights'
                      : path === '/assessment-setup'
                        ? 'Start Assessment'
                        : label}
                </NavLink>
              ))}
            </nav>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
