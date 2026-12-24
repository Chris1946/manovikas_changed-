import { ChapterReader } from './ChapterReader';
import {
  stopMalayalam,
  speakPlayable,
  prepareSpeech,
} from '../../lib/malayalam';
import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  handbookDraft,
  handbookReviewNotes,
} from '../../learning-engine/curriculum/handbook';
import { getObjectiveClassification } from '../../learning-engine/curriculum/objectiveClassifications';
import PageHeader from '../../components/ui/PageHeader';

const book = handbookDraft();
const notes = handbookReviewNotes();
const routes = {
  MATCH: 'Matching',
  CHOICE: 'Choice',
  ORDER: 'Sequencing',
  TEACHER: 'Teacher observation',
  NEW_TOOL: 'New tool needed',
};

export default function CurriculumPage() {
  const [reading, read] = useState(''),
    [speechInfo, info] = useState('');
  function cancel() {
    stopMalayalam();
    read('');
    info('');
  }
  function listen(key: string, text: string) {
    if (key === reading) {
      cancel();
      return;
    }
    stopMalayalam();
    prepareSpeech();
    read(key);
    info('');
    speakPlayable(text, 0.9, info, () => read(''));
  }
  function control(key: string, text: string, label: string) {
    return (
      <button
        type="button"
        className="btn btn-secondary"
        data-narrate={key}
        aria-pressed={key === reading}
        onClick={() => listen(key, text)}
      >
        {key === reading ? '■ നിർത്തുക' : '▶ ' + label}
      </button>
    );
  }
  const [params, change] = useSearchParams();
  const [search, setSearch] = useState('');
  const module =
    book.modules.find((m) => String(m.moduleId) === params.get('module')) ||
    book.modules[0];
  const term = search.trim().toLowerCase();
  const results = book.activities.filter((a) =>
    term
      ? [
          a.titleEn,
          a.titleMl,
          a.curriculumActivityId,
          ...book.objectives
            .filter((o) => a.learningObjectiveIds.includes(o.id))
            .flatMap((o) => [o.id, o.titleMl, o.titleEn]),
        ]
          .join(' ')
          .toLowerCase()
          .includes(term)
      : a.moduleId === module.moduleId,
  );
  const item =
    results.find((a) => a.curriculumActivityId === params.get('activity')) ||
    results[0];
  const guide = notes.find((n) => n.activityId === item?.curriculumActivityId);
  const goals = book.objectives.filter((o) =>
    item?.learningObjectiveIds.includes(o.id),
  );
  React.useEffect(() => {
    cancel();
    return stopMalayalam;
  }, [item?.curriculumActivityId]);
  return (
    <div className="book">
      <PageHeader
        title="Curriculum"
        subtitle={
          book.modules.length +
          ' modules · ' +
          book.activities.length +
          ' activities · ' +
          book.objectives.length +
          ' proposed objectives'
        }
        action={
          <Link className="btn btn-secondary" to="/activities">
            Activity library →
          </Link>
        }
      />
      <div className="book-filters">
        <select
          className="select"
          aria-label="Module"
          value={term ? '' : module.moduleId}
          onChange={(e) => {
            setSearch('');
            change({ module: e.target.value });
          }}
        >
          {term && <option value="">All modules</option>}
          {book.modules.map((m) => (
            <option key={m.moduleId} value={m.moduleId}>
              {m.moduleId}. {m.nameEn}
            </option>
          ))}
        </select>
        <input
          className="input"
          type="search"
          aria-label="Search curriculum"
          value={search}
          placeholder="Find an activity or objective"
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {item && guide ? (
        <div className="book-body">
          <nav aria-label="Handbook activities">
            <h2>
              {term ? (
                results.length + ' results'
              ) : (
                <span lang="ml">{module.nameMl}</span>
              )}
            </h2>
            {results.map((a) => (
              <button
                key={a.curriculumActivityId}
                aria-current={item === a}
                onClick={() =>
                  change({
                    module: String(a.moduleId),
                    activity: a.curriculumActivityId,
                  })
                }
              >
                <small>{a.curriculumActivityId}</small>
                {a.titleEn}
              </button>
            ))}
          </nav>
          <article className="card card-pad" key={item.curriculumActivityId}>
            <div className="row-between">
              <span className="badge">Draft · Teacher review</span>
              <small>
                Pages {guide.objectivePage}–{guide.followUpPage}
              </small>
            </div>
            <h2 lang="ml">{item.titleMl}</h2>
            <p>{item.titleEn}</p>
            <ChapterReader
              id={item.curriculumActivityId}
              guide={[
                'പഠന ലക്ഷ്യങ്ങൾ.',
                ...goals.map((o) => o.titleMl),
                'ആവശ്യമായ സാധനങ്ങൾ. '+item.requiredMaterials.join(', '),
                'പ്രവർത്തനങ്ങൾ.',
                ...item.teachingSteps,
                'തുടർ പ്രവർത്തനം.',
                guide.followUpMl,
                'കുടുംബത്തോടൊപ്പം.',
                guide.familyMl,
              ]}
            />
            <Link
              className="btn btn-primary"
              to={'/learn?activity=' + item.curriculumActivityId}
            >
              Open lesson →
            </Link>
            <div lang="ml" className="row wrap" style={{ marginTop: 14 }}>
              {control(
                'intro',
                [item.titleMl, ...goals.map((o) => o.titleMl)].join('. '),
                'ലക്ഷ്യങ്ങൾ കേൾക്കാം',
              )}
              {control(
                'steps',
                item.teachingSteps.join('. '),
                'പ്രവർത്തനം കേൾക്കാം',
              )}
            </div>
            <small role="status">{speechInfo}</small>
            <h3>Learning objectives ({goals.length})</h3>
            {goals.map((o) => {
              const route = getObjectiveClassification(o.id)?.route;
              return (
                <details key={o.id}>
                  <summary>{o.titleEn}</summary>
                  <p lang="ml">{o.titleMl}</p>
                  {control(o.id, o.titleMl, 'കേൾക്കാം')}
                  <small>
                    {o.id} · {route && routes[route]}
                  </small>
                  <p>
                    <b>Look for</b> · {o.observableCriteria.join(' ')}
                  </p>
                  <p>
                    <b>In daily life</b> · {o.realWorldApplication}
                  </p>
                </details>
              );
            })}
            <h3>Teaching guide</h3>
            <details>
              <summary>Materials and steps</summary>
              <p lang="ml">{item.requiredMaterials.join(' · ')}</p>
              <ol lang="ml">
                {item.teachingSteps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </details>
            <details>
              <summary>Follow-up activity</summary>
              <p lang="ml">{guide.followUpMl}</p>
              {control('follow', guide.followUpMl, 'കേൾക്കാം')}
            </details>
            <details>
              <summary>Family practice</summary>
              <p lang="ml">{guide.familyMl}</p>
              {control('family', guide.familyMl, 'കേൾക്കാം')}
            </details>
            <p className="muted">
              For lesson planning. Draft objectives are excluded from student
              scores.
            </p>
          </article>
        </div>
      ) : (
        <div className="card card-pad">
          No matching activities.{' '}
          <button className="btn btn-secondary" onClick={() => setSearch('')}>
            Clear search
          </button>
        </div>
      )}
    </div>
  );
}
