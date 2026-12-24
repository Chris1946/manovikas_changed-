import { useRef, useEffect, useState } from "react";
import { useApp } from "../../state/AppContext";
import { audio } from "../../lib/audio";
import {
  analyse,
  type Results,
} from "../../learning-engine/audio-analysis/AudioAnalysisService";
import {
  registry,
  voices,
} from "../../learning-engine/audio-analysis/AudioAssetRegistry";
import { AUDIO_ANALYSIS_VERSION } from "../../learning-engine/audio-analysis/AudioAnalysisConfig";
import { clear } from "../../learning-engine/audio-analysis/AudioFeatureCache";
import type { Student, ConsentRecordRow } from "../../types";
import "./audioPanel.css";

function AudioConsent() {
  const { teacher } = useApp();
  const [students, setStudents] = useState<Student[]>([]),
    [id, select] = useState(""),
    [state, status] = useState(""),
    [checked, check] = useState(false);
  const api = window.manovikas.adaptive;
  useEffect(() => {
    window.manovikas.students
      .list({})
      .then(setStudents)
      .catch(() => status("Unable to load students"));
  }, []);
  useEffect(() => {
    let valid = true;
    check(false);
    status("");
    if (id)
      api
        .listConsentRecords(id)
        .then((rows) => {
          const row = rows.find(
            (r: ConsentRecordRow) => r.consentType === "AUDIO_RESPONSE",
          );
          if (valid)
            status(
              row?.granted &&
                !row.withdrawnAt &&
                (!row.expiresAt || Date.parse(row.expiresAt) > Date.now())
                ? "Enabled"
                : "Off",
            );
        })
        .catch(() => {
          if (valid) status("Unavailable");
        });
    return () => {
      valid = false;
    };
  }, [id]);
  async function save(grant: boolean) {
    if (!teacher || !id || (!checked && grant)) return;
    status("Saving");
    try {
      await api.saveConsentRecord({
        studentId: id,
        consentType: "AUDIO_RESPONSE",
        granted: grant,
        grantedBy: teacher.id,
        withdrawnAt: grant ? null : new Date().toISOString(),
      });
      status(grant ? "Enabled" : "Off");
      check(false);
    } catch {
      status("Could not save");
    }
  }
  return (
    <details>
      <summary>Optional student playback history</summary>
      <p>
        Save clip timing and link it to responses on this device. No microphone.
        Withdrawal stops new records.
      </p>
      <select
        aria-label="Playback history student"
        disabled={state === "Saving"}
        value={id}
        onChange={(e) => select(e.target.value)}
      >
        <option value="">Choose student</option>
        {students.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name} · {s.id}
          </option>
        ))}
      </select>
      {id && (
        <div key={id}>
          <p role="status">{state}</p>
          {state === "Off" && (
            <label>
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => check(e.target.checked)}
              />{" "}
              I have documented permission for this student.
            </label>
          )}
          <div className="voice-actions">
            {state === "Enabled" ? (
              <button className="btn btn-ghost" onClick={() => save(false)}>
                Withdraw permission
              </button>
            ) : (
              <button
                className="btn btn-secondary"
                disabled={!checked || state !== "Off"}
                onClick={() => save(true)}
              >
                Enable history
              </button>
            )}
            <button
              className="btn btn-ghost"
              disabled={state === "Saving"}
              onClick={async () => {
                if (confirm("Delete saved playback history for this student?"))
                  try {
                    await api.deleteClipEvents(id);
                    alert("Playback history deleted");
                  } catch {
                    alert("Could not delete history");
                  }
              }}
            >
              Delete history
            </button>
          </div>
        </div>
      )}
    </details>
  );
}
export default function AudioPanel() {
  const { settings } = useApp();
  const [profiles, set] = useState<Results>({}),
    [errors, fail] = useState<Record<string, string>>({});
  const [busy, working] = useState(false),
    [message, say] = useState(""),
    [key, choose] = useState(registry[0].key);
  const job = useRef<AbortController | null>(null),
    api = window.manovikas.adaptive;
  useEffect(() => {
    let valid = true;
    api
      .listAudioProfiles()
      .then((rows) => {
        if (valid && !job.current)
          set(
            Object.fromEntries(
              rows
                .filter((r) => r.profile.version === AUDIO_ANALYSIS_VERSION)
                .map((r) => [r.assetId, r.profile]),
            ),
          );
      })
      .catch(() => say("Could not load saved measurements."));
    return () => {
      valid = false;
      job.current?.abort();
      audio.cancelSpeech();
    };
  }, []);
  useEffect(() => {
    if (!settings.voiceNarration) audio.cancelSpeech();
  }, [settings.voiceNarration]);
  async function start(only?: string[]) {
    if (job.current) return;
    const ctrl = new AbortController();
    job.current = ctrl;
    working(true);
    say("Checking recordings…");
    try {
      await analyse(
        ctrl.signal,
        (data, issues, n) => {
          set(data);
          fail(issues);
          say("Checked " + n + " of " + (only?.length ?? registry.length));
        },
        only,
      );
      if (ctrl.signal.aborted) say("Cancelled");
    } catch {
      say("Could not save results. Check local storage and retry.");
    } finally {
      job.current = null;
      working(false);
    }
  }
  const done = Object.keys(profiles).length,
    bad = Object.keys(errors).length;
  return (
    <details
      className="card voice-lab"
      onToggle={(e) => {
        if (!e.currentTarget.open) audio.cancelSpeech();
      }}
    >
      <summary>Audio and Voice Analysis</summary>
      <p>
        Compare the same Malayalam instruction in both voices. Analysis stays on
        this device.
      </p>
      <strong data-testid="audio-count">
        {done} of {registry.length} analysed · {registry.length - done - bad}{" "}
        pending · {bad} failed
      </strong>
      <div className="voice-actions">
        {busy ? (
          <button
            className="btn btn-secondary"
            onClick={() => job.current?.abort()}
          >
            Cancel
          </button>
        ) : (
          <>
            <button className="btn btn-primary" onClick={() => start()}>
              Analyse recordings
            </button>
            {!!bad && (
              <button
                className="btn btn-secondary"
                onClick={() => start(Object.keys(errors))}
              >
                Retry failed
              </button>
            )}
            {!!done && (
              <button
                className="btn btn-ghost"
                onClick={async () => {
                  try {
                    await api.clearAudioProfiles();
                    clear();
                    set({});
                    fail({});
                    say("Cleared measurements");
                  } catch {
                    say("Could not clear measurements");
                  }
                }}
              >
                Clear measurements
              </button>
            )}
          </>
        )}
        <span role="status">{message}</span>
      </div>
      {!!bad && (
        <details>
          <summary>Failed clips</summary>
          {Object.entries(errors).map(([k, v]) => (
            <p key={k}>
              {k} · {v}
            </p>
          ))}
        </details>
      )}
      <label>
        Instruction
        <select
          value={key}
          onChange={(e) => {
            audio.cancelSpeech();
            choose(e.target.value);
          }}
        >
          {registry
            .filter((a) => a.voice === "meera")
            .map((a) => (
              <option value={a.key} key={a.key}>
                {a.transcript}
              </option>
            ))}
        </select>
      </label>
      <div className="voice-pair">
        {voices.map((v) => {
          const a = registry.find((a) => a.voice === v && a.key === key)!;
          const p = profiles[a.id],
            name = v === "meera" ? "Meera" : "Arjun";
          const fmt = (x: number | null, u: string) =>
            x === null ? "Unavailable" : x.toFixed(1) + " " + u;
          return (
            <section key={v}>
              <button
                className="btn btn-secondary"
                disabled={!settings.voiceNarration}
                onClick={() => {
                  audio.cancelSpeech();
                  void audio.playClip(a.url);
                }}
              >
                ▶ {name}
              </button>
              {p && (
                <>
                  <p>
                    {fmt(p.durationMs / 1000, "s")} · {fmt(p.rmsDbFS, "dBFS")}
                  </p>
                  <details>
                    <summary>Measurements</summary>
                    <p>{p.status}</p>
                    <p>Median pitch · {fmt(p.pitchHz, "Hz")}</p>
                    <p>Pauses · {p.pauseCount}</p>
                    <p>Estimated pace · {fmt(p.estimatedWpm, "words/min")}</p>
                    <p>Quiet · {fmt(p.silencePct, "%")}</p>
                    <p>Centroid · {fmt(p.centroidHz, "Hz")}</p>
                    <p>Peak · {fmt(p.peakDbFS, "dBFS")}</p>
                  </details>
                </>
              )}
            </section>
          );
        })}
      </div>
      <button className="btn btn-ghost" onClick={() => audio.cancelSpeech()}>
        Stop preview
      </button>
      <AudioConsent />
    </details>
  );
}
