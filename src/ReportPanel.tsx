import {useId, useState} from 'react';
import {api} from './api';
import {
  makeReport,
  readReportTeam,
  reportFields,
} from './report';

type Person = {
  id: string;
  name: string;
  designation: string;
};

const blankPerson = (): Person => ({
  id: crypto.randomUUID(),
  name: '',
  designation: '',
});

export default function ReportPanel({
  project,
  onSave,
}: {
  project: any;
  onSave: (project: any) => void;
}) {
  const prefix = useId();

  const [details, setDetails] =
    useState<Record<string, string>>({
      ...project.reportDetails,
    });

  const [people, setPeople] = useState<Person[]>(() => {
    const saved = readReportTeam(
      project.reportDetails?.greenConsultants
    );

    return saved.length
      ? saved.map(person => ({
          ...person,
          id: crypto.randomUUID(),
        }))
      : [blankPerson()];
  });

  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const canDownload = project.result.finalReportAvailable;

  function edit(key: string, value: string) {
    setDetails(old => ({...old, [key]: value}));
    setMessage('');
  }

  function editPerson(
    id: string,
    field: 'name' | 'designation',
    value: string
  ) {
    setPeople(old =>
      old.map(person =>
        person.id === id
          ? {...person, [field]: value}
          : person
      )
    );

    setMessage('');
  }

  function fields(
    keys: (keyof typeof reportFields)[]
  ) {
    return keys.map(key => (
      <label
        className="report-field"
        key={key}
        htmlFor={prefix + key}
      >
        {reportFields[key]}

        <input
          id={prefix + key}
          value={details[key] || ''}
          maxLength={500}
          onChange={event =>
            edit(key, event.target.value)
          }
        />
      </label>
    ));
  }

  return (
    <section className="card report report-builder">
      <div className="report-top">
        <div>
          <p className="report-kicker">PROJECT REPORT</p>
          <h2>Prepare your report</h2>
          <p>
            Add project information, review the team
            and download your PDF.
          </p>
        </div>

        <div className="report-score">
          <strong>
            {project.result.total}
            {' '}
            <span>/ {project.result.maxPoints}</span>
          </strong>
          <small>Points contested</small>
        </div>
      </div>

      <form
        onSubmit={async event => {
          event.preventDefault();

          const saveOnly =
            (event.nativeEvent as SubmitEvent)
              .submitter?.getAttribute('value') === 'save';

          setError('');
          setMessage('');

          if (!saveOnly && !canDownload) {
            setError(
              'Save at least one assessment response before downloading.'
            );
            return;
          }

          try {
            const team = people
              .filter(person =>
                person.name.trim() ||
                person.designation.trim()
              )
              .map(person => ({
                name: person.name.trim(),
                designation: person.designation.trim(),
              }));

            if (
              team.some(person =>
                !person.name || !person.designation
              )
            ) {
              throw Error(
                'Enter both a name and designation for each team member.'
              );
            }

            const payload = {
              ...details,
              greenConsultants: JSON.stringify(team),
            };

            if (payload.greenConsultants.length > 10000) {
              throw Error(
                'The team details are too long. Shorten them before saving.'
              );
            }

            setProgress('Saving report details…');

            const updated = await api(
              '/projects/' + project.id + '/report-details',
              {details: payload}
            );

            onSave(updated);

            if (saveOnly) {
              setMessage('Report details saved.');
              return;
            }

            const pdf = await makeReport(
              updated,
              setProgress
            );

            const url = URL.createObjectURL(pdf);
            const link = document.createElement('a');

            link.href = url;
            link.download =
              updated.name.replace(/[^a-z0-9 -]/gi, '_') +
              '-GreenSL-report.pdf';

            document.body.append(link);
            link.click();
            link.remove();

            setTimeout(
              () => URL.revokeObjectURL(url),
              60_000
            );

            setMessage('Your report has been downloaded.');
          } catch (error) {
            setError((error as Error).message);
          } finally {
            setProgress('');
          }
        }}
      >
        <fieldset disabled={Boolean(progress)}>
          <section className="report-section">
            <h3>Report information</h3>

            <div className="report-grid">
              {fields([
                'companyName',
                'preparedBy',
                'reportYear',
                'reportDate',
              ])}
            </div>

            <label
              className="report-field report-introduction"
              htmlFor={prefix + 'introduction'}
            >
              Introduction

              <textarea
                aria-label="Introduction"
                id={prefix + 'introduction'}
                rows={9}
                maxLength={10000}
                placeholder="Describe the project, its purpose and the scope of this assessment."
                value={details.introduction || ''}
                onChange={event =>
                  edit('introduction', event.target.value)
                }
              />
            </label>

            <div className="report-count">
              {(details.introduction || '')
                .length.toLocaleString()}
              {' '}/ 10,000 characters
            </div>
          </section>

          <section className="report-section">
            <h3>Design and construction team</h3>

            <div className="report-grid">
              {fields([
                'client',
                'projectManager',
                'architect',
                'structuralEngineer',
                'mepEngineer',
                'quantitySurveyor',
              ])}
            </div>
          </section>

          <section className="report-section">
            <h3>Green consultation team</h3>

            <div className="report-grid">
              {fields(['teamLeader'])}
            </div>

            <div className="report-team-wrap">
              <table className="report-team-table">
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Designation</th>
                    <th scope="col">
                      <span className="points-limit-hidden">
                        Remove
                      </span>
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {people.map((person, index) => (
                    <tr key={person.id}>
                      <td>
                        <input
                          aria-label={
                            `Team member ${index + 1} name`
                          }
                          placeholder="Full name"
                          maxLength={120}
                          value={person.name}
                          onChange={event =>
                            editPerson(
                              person.id,
                              'name',
                              event.target.value
                            )
                          }
                        />
                      </td>

                      <td>
                        <input
                          aria-label={
                            `Team member ${index + 1} designation`
                          }
                          placeholder="Designation"
                          maxLength={120}
                          value={person.designation}
                          onChange={event =>
                            editPerson(
                              person.id,
                              'designation',
                              event.target.value
                            )
                          }
                        />
                      </td>

                      <td>
                        <button
                          type="button"
                          className="team-remove"
                          title="Remove team member"
                          aria-label={
                            `Remove team member ${index + 1}`
                          }
                          onClick={() => {
                            setPeople(old =>
                              old.length === 1
                                ? [blankPerson()]
                                : old.filter(
                                    p => p.id !== person.id
                                  )
                            );
                            setMessage('');
                          }}
                        >
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              className="secondary team-add"
              disabled={people.length >= 50}
              onClick={() => {
                setPeople(old => [...old, blankPerson()]);
                setMessage('');
              }}
            >
              + Add team member
            </button>
          </section>

          <section className="report-section">
            <h3>Key project figures</h3>

            <div className="report-grid">
              {fields([
                'developmentType',
                'siteArea',
                'footprint',
                'developedArea',
                'budget',
              ])}
            </div>
          </section>

          <div className="report-footer">
            <button
              type="submit"
              className="secondary"
              value="save"
            >
              Save report details
            </button>

            <button
              type="submit"
              className="primary"
              value="download"
              disabled={!canDownload}
            >
              Download report with annexures
            </button>
          </div>
        </fieldset>
      </form>

      <div
        className="report-feedback"
        aria-live="polite"
      >
        {error ? (
          <p role="alert" className="error">
            {error}
          </p>
        ) : (
          <p role="status">
            {progress ||
              message ||
              (
                !canDownload
                  ? 'Save an assessment response to enable the report download.'
                  : ''
              )}
          </p>
        )}
      </div>
    </section>
  );
}
