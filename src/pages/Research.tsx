import { useRef, useState, useEffect } from 'react';
import { useApp } from '../state/AppContext';
const db = () => window.manovikas.adaptive;
export default function Research({ id }: { id: string }) {
  const { teacher } = useApp();
  const [active, grant] = useState<boolean | null>(null),
    [checked, check] = useState(false),
    [password, entry] = useState(''),
    [busy, wait] = useState(false),
    [message, notify] = useState(''),
    [expires, expiry] = useState('');
  const live = useRef(true);
  useEffect(() => {
    check(false);
    entry('');
  }, [active]);
  async function read() {
    const ok = await db().hasResearchConsent(id);
    if (live.current) grant(ok);
  }
  useEffect(() => {
    live.current = true;
    const update = () =>
      read().catch(() => {
        if (live.current) {
          grant(null);
          notify('Permission could not be verified.');
        }
      });
    void update();
    const timer = setInterval(update, 15000);
    return () => {
      live.current = false;
      clearInterval(timer);
    };
  }, [id]);
  async function permission(allow: boolean) {
    if (!teacher || busy || (allow && !checked)) return;
    const end = allow && expires ? new Date(expires + 'T23:59:59.999') : null;
    if (end && !(end.getTime() > Date.now())) {
      notify('Choose today or a future date.');
      return;
    }
    wait(true);
    notify('');
    check(false);
    entry('');
    try {
      await db().saveConsentRecord({
        studentId: id,
        consentType: 'RESEARCH_EXPORT',
        granted: allow,
        grantedBy: teacher.id,
        withdrawnAt: allow ? null : new Date().toISOString(),
        expiresAt: end?.toISOString() ?? null,
      });
      const ok = await db().hasResearchConsent(id);
      if (ok !== allow) throw Error();
      grant(ok);
      notify(
        ok
          ? 'Research permission recorded.'
          : 'Permission withdrawn. Existing downloaded files must be managed separately.',
      );
    } catch {
      grant(null);
      notify('Permission update could not be confirmed. Reopen this panel.');
    } finally {
      wait(false);
    }
  }
  async function download(format: 'json' | 'csv') {
    if (busy || !teacher || !active || !checked || !password) return;
    wait(true);
    notify('');
    entry('');
    check(false);
    try {
      const options = {
        authorizedBy: teacher.id,
        username: teacher.username,
        password,
        consentConfirmed: true,
        studentIds: [id],
        requireConsentRecords: true,
      };
      const data = await (format === 'json'
        ? db().exportResearchJson(options)
        : db().exportResearchCsv(options));
      if (
        !live.current ||
        !(await db().hasResearchConsent(id)) ||
        !live.current
      )
        throw Error();
      const url = URL.createObjectURL(
        new Blob([data], {
          type:
            format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
        }),
      );
      const link = document.createElement('a');
      link.href = url;
      link.download =
        'practice-research-' + crypto.randomUUID().slice(0, 8) + '.' + format;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      notify(
        'Local ' +
          format.toUpperCase() +
          ' download requested. Store the file securely.',
      );
    } catch {
      notify(
        'Export blocked. Check admin credentials, permission and available records.',
      );
      await read().catch(() => grant(null));
    } finally {
      wait(false);
    }
  }
  return (
    <div className="ins-grid">
      <section>
        <h2>Research permission</h2>
        <p>For this student only. Camera and audio permissions are separate.</p>
        <b role="status">
          {active === null
            ? 'Checking permission…'
            : active
              ? 'Active permission'
              : 'No active permission'}
        </b>
        {active === true ? (
          <p>
            <button
              disabled={busy}
              className="btn btn-secondary"
              onClick={() => permission(false)}
            >
              Withdraw permission
            </button>
          </p>
        ) : active === false ? (
          <>
            <label>
              <input
                type="checkbox"
                disabled={busy}
                checked={checked}
                onChange={(e) => check(e.target.checked)}
              />{' '}
              I have verified documented permission from the student or guardian
              and approval from the school for this research use.
            </label>
            <label>
              Valid through (optional)
              <input
                className="input"
                type="date"
                value={expires}
                onChange={(e) => expiry(e.target.value)}
              />
            </label>
            <button
              disabled={busy || !checked}
              className="btn btn-secondary"
              onClick={() => permission(true)}
            >
              Record permission
            </button>
          </>
        ) : null}
        <p role="alert">{message}</p>
      </section>
      <section>
        <h2>Local research download</h2>
        <p>
          All available adaptive records for the selected student, across all
          dates and modules. Dashboard filters do not limit this file.
        </p>
        <p>
          Includes sessions, trials, interaction and stimulus categories,
          performance, decisions, outcomes and baselines. Each download uses a
          fresh participant code.
        </p>
        <p>
          Excludes names, original IDs, dates, free text, media, audio profiles
          and camera measurements. Treat the file as sensitive. No automatic
          uploads.
        </p>
        {active === true && (
          <>
            <label>
              <input
                type="checkbox"
                checked={checked}
                disabled={busy}
                onChange={(e) => check(e.target.checked)}
              />{' '}
              I confirm that this full export is authorised for the approved
              research purpose.
            </label>
            <label>
              Admin password
              <input
                type="password"
                className="input"
                autoComplete="off"
                value={password}
                onChange={(e) => entry(e.target.value)}
              />
            </label>
            <div className="ins-tools">
              {(['json', 'csv'] as const).map((f) => (
                <button
                  key={f}
                  disabled={busy || !checked || !password}
                  className="btn btn-primary"
                  onClick={() => download(f)}
                >
                  Download {f.toUpperCase()}
                </button>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
