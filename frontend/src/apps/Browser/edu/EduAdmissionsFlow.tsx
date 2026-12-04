import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, CheckCircle2, Mail, MessageSquare, ShieldAlert } from 'lucide-react';
import {
  getPrimaryInstitution,
  type AcademicInstitution,
} from '../../../gameplay/Academics';
import {
  CANONICAL_COLLEGES,
  ENTRANCE_EXAMS,
  HOUSING_OPTIONS,
  REGENT_PATHWAYS,
  TUITION_OPTIONS,
} from '../../../gameplay/EnrollmentCatalog';
import type { EduLocation } from './eduRouter';
import type { useEduContext } from './EduSiteShared';

interface EduAdmissionsFlowProps {
  school: AcademicInstitution;
  ctx: ReturnType<typeof useEduContext>;
  go: (section: EduLocation['section'], detailId?: string) => void;
  openLms: (courseId?: string) => void;
  openMail: () => void;
  openComms: () => void;
}

export default function EduAdmissionsFlow({
  school,
  ctx,
  go,
  openLms,
  openMail,
  openComms,
}: EduAdmissionsFlowProps) {
  const colleges = CANONICAL_COLLEGES[school.id];
  const primaryInstitution = getPrimaryInstitution(ctx.academics, ctx.self);
  const existingAdmission = ctx.admission;
  const status = existingAdmission?.status;

  const [selectedCollegeId, setSelectedCollegeId] = useState(existingAdmission?.collegeId || colleges[0].id);
  const activeCollege = colleges.find(c => c.id === selectedCollegeId) || colleges[0];
  const [selectedSchool, setSelectedSchool] = useState(existingAdmission?.schoolName || activeCollege.schools[0]);
  const [selectedPathwayId, setSelectedPathwayId] = useState(existingAdmission?.pathwayId || REGENT_PATHWAYS[5].id);
  const [selectedProgram, setSelectedProgram] = useState(existingAdmission?.declaredProgramId || school.degrees[0]?.id || '');
  const [comingOfAgeVerified, setComingOfAgeVerified] = useState(true);
  const [roleplayOverride, setRoleplayOverride] = useState(false);
  const [statement, setStatement] = useState(existingAdmission?.statement || '');

  const examQuestions = ENTRANCE_EXAMS[school.id] || [];
  const [examAnswers, setExamAnswers] = useState<number[]>(() => examQuestions.map(() => -1));

  const tuitionOpts = TUITION_OPTIONS[school.id];
  const housingOpts = HOUSING_OPTIONS[school.id];
  const [selectedTuitionId, setSelectedTuitionId] = useState(existingAdmission?.tuitionOptionId || tuitionOpts[0].id);
  const [selectedHousingId, setSelectedHousingId] = useState(existingAdmission?.housingOptionId || housingOpts[0].id);

  useEffect(() => {
    if (!activeCollege.schools.includes(selectedSchool)) {
      setSelectedSchool(activeCollege.schools[0]);
    }
  }, [activeCollege, selectedSchool]);

  const currentStage =
    status === 'admitted'
      ? 4
      : status === 'offer_extended'
        ? 3
        : status === 'exam_pending' || status === 'waitlisted'
          ? 2
          : 1;

  const chosenCollegeObj = colleges.find(c => c.id === existingAdmission?.collegeId) || activeCollege;
  const chosenTuitionObj = tuitionOpts.find(t => t.id === existingAdmission?.tuitionOptionId);
  const chosenHousingObj = housingOpts.find(h => h.id === existingAdmission?.housingOptionId);
  const chosenPathwayObj = REGENT_PATHWAYS.find(p => p.id === (existingAdmission?.pathwayId || selectedPathwayId));

  return (
    <>
      {/* Stage Stepper */}
      <div
        className="edu-card"
        style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}
        aria-label="Admissions progress"
      >
        {[
          { n: 1, label: '1. Apply & Select College' },
          { n: 2, label: examQuestions.length > 0 ? '2. Entrance Assessment' : '2. Open Merit Review' },
          { n: 3, label: '3. Offer, Aid & Housing' },
          { n: 4, label: '4. Matriculated' },
        ].map(step => (
          <span
            key={step.n}
            style={{
              fontSize: 12,
              fontWeight: currentStage === step.n ? 700 : 500,
              opacity: currentStage >= step.n ? 1 : 0.5,
              padding: '4px 10px',
              borderRadius: 999,
              border: '1px solid currentColor',
            }}
          >
            {currentStage > step.n ? '✓ ' : ''}
            {step.label}
          </span>
        ))}
      </div>

      {/* STAGE 4: MATRICULATED */}
      {status === 'admitted' && existingAdmission && (
        <div className="edu-admitted-card">
          <div className="edu-admitted-badge">
            <CheckCircle2 size={18} />
            <span>
              Matriculated Scholar ·{' '}
              {existingAdmission.enrollmentRole === 'visiting' ? 'Visiting / Cross-Enrolled' : 'Primary Home Institution'}
            </span>
          </div>
          <div className="edu-id-grid">
            <div>
              <span className="edu-meta-label">Institution</span>
              <strong>{school.name}</strong>
            </div>
            <div>
              <span className="edu-meta-label">Official Student ID</span>
              <strong className="edu-mono">{existingAdmission.studentId}</strong>
            </div>
            <div>
              <span className="edu-meta-label">College &amp; School</span>
              <strong>
                {chosenCollegeObj.name}
                {existingAdmission.schoolName ? ` · ${existingAdmission.schoolName}` : ''}
              </strong>
            </div>
            <div>
              <span className="edu-meta-label">Campus Channel</span>
              <strong className="edu-mono">#{school.commsChannelId}</strong>
            </div>
            {chosenTuitionObj && (
              <div>
                <span className="edu-meta-label">Tuition &amp; Aid Plan</span>
                <strong>
                  {chosenTuitionObj.label} ({chosenTuitionObj.netCostCredits} ₡)
                </strong>
              </div>
            )}
            {chosenHousingObj && (
              <div>
                <span className="edu-meta-label">Housing Assignment</span>
                <strong>{chosenHousingObj.label}</strong>
              </div>
            )}
          </div>

          <div className="edu-program-switcher">
            <label>
              <span>Update Declared Degree / Certificate Program</span>
              <select
                value={existingAdmission.declaredProgramId || school.degrees[0]?.id}
                disabled={ctx.busy}
                onChange={e => void ctx.run({ type: 'declare-program', institution: school.id, programId: e.target.value })}
              >
                {school.degrees.map(deg => (
                  <option key={deg.id} value={deg.id}>
                    {deg.title} ({deg.requiredCredits} credits)
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="edu-btn-row">
            <button className="edu-btn-primary" onClick={() => go('courses')}>
              Build Schedule &amp; Register <ArrowRight size={14} />
            </button>
            <button className="edu-btn-secondary" onClick={() => openLms()}>
              Open AureLearn LMS <ArrowUpRight size={14} />
            </button>
            <button className="edu-btn-secondary" onClick={openMail}>
              <Mail size={14} /> View Matriculation Letter
            </button>
            <button className="edu-btn-secondary" onClick={openComms}>
              <MessageSquare size={14} /> Open #{school.commsChannelId}
            </button>
          </div>
        </div>
      )}

      {/* STAGE 3: OFFER EXTENDED -> ACCEPT (TUITION + HOUSING) OR DECLINE */}
      {status === 'offer_extended' && existingAdmission && (
        <div className="edu-two-col">
          <form
            className="edu-card edu-form"
            onSubmit={e => {
              e.preventDefault();
              void ctx.run({
                type: 'accept-offer',
                institution: school.id,
                tuitionOptionId: selectedTuitionId,
                housingOptionId: selectedHousingId,
                enrollmentRole: primaryInstitution && primaryInstitution !== school.id ? 'visiting' : 'primary',
              });
            }}
          >
            <span className="edu-eyebrow">Formal Offer of Admission · Action Required</span>
            <h3>Accept Your Offer to {school.name}</h3>
            <p>
              Provisional Student ID <strong className="edu-mono">{existingAdmission.studentId}</strong> ·{' '}
              <strong>{chosenCollegeObj.name}</strong> ({existingAdmission.schoolName}). Your offer letter has been delivered to AureMail.
            </p>

            <label>
              <span>Tuition &amp; Financial Aid Plan (Credits ₡)</span>
              <select value={selectedTuitionId} onChange={e => setSelectedTuitionId(e.target.value)}>
                {tuitionOpts.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.label} — {t.netCostCredits} ₡
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Campus Residence / Commuter Housing</span>
              <select value={selectedHousingId} onChange={e => setSelectedHousingId(e.target.value)}>
                {housingOpts.map(h => (
                  <option key={h.id} value={h.id}>
                    {h.label} ({h.district})
                  </option>
                ))}
              </select>
            </label>

            <div className="edu-btn-row" style={{ marginTop: 12 }}>
              <button type="submit" className="edu-btn-primary" disabled={ctx.busy}>
                {ctx.busy ? 'Matriculating…' : 'Accept Offer & Matriculate'} <ArrowRight size={14} />
              </button>
              <button
                type="button"
                className="edu-btn-secondary"
                disabled={ctx.busy}
                onClick={() => void ctx.run({ type: 'decline-offer', institution: school.id })}
              >
                Decline Offer
              </button>
              <button type="button" className="edu-btn-secondary" onClick={openMail}>
                <Mail size={14} /> Read Offer in AureMail
              </button>
            </div>
          </form>

          <aside className="edu-card">
            <span className="edu-eyebrow">Selected Package</span>
            <h4>{tuitionOpts.find(t => t.id === selectedTuitionId)?.label}</h4>
            <p>{tuitionOpts.find(t => t.id === selectedTuitionId)?.summary}</p>
            <h4>{housingOpts.find(h => h.id === selectedHousingId)?.label}</h4>
            <p>{housingOpts.find(h => h.id === selectedHousingId)?.summary}</p>
          </aside>
        </div>
      )}

      {/* STAGE 2: ENTRANCE / PLACEMENT ASSESSMENT (CYBERIUM & REGENT HALL) */}
      {(status === 'exam_pending' || status === 'waitlisted') && existingAdmission && (
        <form
          className="edu-card edu-form"
          onSubmit={e => {
            e.preventDefault();
            void ctx.run({ type: 'submit-entrance-exam', institution: school.id, answers: examAnswers });
          }}
        >
          <span className="edu-eyebrow">
            {status === 'waitlisted' ? 'Conditional Waitlist · Retake Available' : 'Entrance & Placement Assessment'}
          </span>
          <h3>{school.name} Entrance Assessment</h3>
          <p>
            Answer all {examQuestions.length} questions (pass threshold: 67%).{' '}
            {existingAdmission.reviewNote && <strong>{existingAdmission.reviewNote}</strong>}
          </p>

          {examQuestions.map((q, qIdx) => (
            <fieldset key={q.id} style={{ border: '1px solid rgba(128,128,128,0.25)', borderRadius: 8, padding: 12, marginBottom: 12 }}>
              <legend style={{ fontWeight: 600, fontSize: 13 }}>
                Q{qIdx + 1}. {q.prompt}
              </legend>
              {q.options.map((opt, optIdx) => (
                <label key={optIdx} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6, cursor: 'pointer' }}>
                  <input
                    type="radio"
                    name={q.id}
                    checked={examAnswers[qIdx] === optIdx}
                    onChange={() => {
                      const next = [...examAnswers];
                      next[qIdx] = optIdx;
                      setExamAnswers(next);
                    }}
                  />
                  <span>{opt}</span>
                </label>
              ))}
            </fieldset>
          ))}

          <div className="edu-btn-row">
            <button
              type="submit"
              className="edu-btn-primary"
              disabled={ctx.busy || examAnswers.some(a => a < 0)}
            >
              {ctx.busy ? 'Grading…' : status === 'waitlisted' ? 'Retake & Submit Assessment' : 'Submit Entrance Assessment'}
            </button>
          </div>
        </form>
      )}

      {/* STAGE 1: APPLICATION FORM */}
      {(!existingAdmission || status === 'declined') && (
        <div className="edu-two-col">
          <form
            className="edu-card edu-form"
            onSubmit={e => {
              e.preventDefault();
              void ctx.run({
                type: 'apply',
                institution: school.id,
                collegeId: selectedCollegeId,
                schoolName: selectedSchool,
                pathwayId: school.id === 'regent' ? selectedPathwayId : undefined,
                programId: selectedProgram,
                enrollmentRole: primaryInstitution && primaryInstitution !== school.id ? 'visiting' : 'primary',
                comingOfAgeVerified: school.id === 'regent' ? comingOfAgeVerified : undefined,
                roleplayOverride,
                statement,
              });
            }}
          >
            <span className="edu-eyebrow">
              Application Form ·{' '}
              {primaryInstitution && primaryInstitution !== school.id
                ? 'Visiting / Cross-Enrollment'
                : 'Primary Home Institution'}
            </span>
            <h3>Apply to {school.name}</h3>
            <p>
              {school.id === 'dawn'
                ? 'Open collegiate merit admission across Dawn University’s four locked colleges. Approved offers are delivered to AureMail.'
                : school.id === 'cyberium'
                  ? 'Select your college and specialized school, then complete a short 3-question Cyberium placement assessment.'
                  : 'Select your Regent Hall college, school, and role-based pathway, confirm Coming of Age eligibility, and complete the entrance exam.'}
            </p>

            <label>
              <span>College ({colleges.length} Locked Canon Colleges)</span>
              <select value={selectedCollegeId} onChange={e => setSelectedCollegeId(e.target.value)}>
                {colleges.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Constituent School</span>
              <select value={selectedSchool} onChange={e => setSelectedSchool(e.target.value)}>
                {activeCollege.schools.map(s => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>

            {school.id === 'regent' && (
              <>
                <label>
                  <span>Role-Based Pathway &amp; Credential</span>
                  <select value={selectedPathwayId} onChange={e => setSelectedPathwayId(e.target.value)}>
                    {REGENT_PATHWAYS.map(p => (
                      <option key={p.id} value={p.id}>
                        {p.title} → {p.degree} ({p.laureate})
                      </option>
                    ))}
                  </select>
                </label>
                {chosenPathwayObj?.note && (
                  <div className="edu-banner edu-banner-info" style={{ fontSize: 12 }}>
                    <ShieldAlert size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                    {chosenPathwayObj.note}
                  </div>
                )}
                <label style={{ display: 'flex', flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                  <input
                    type="checkbox"
                    checked={comingOfAgeVerified}
                    onChange={e => setComingOfAgeVerified(e.target.checked)}
                  />
                  <span>I confirm age 18+ and completion of a recognized Coming of Age Ceremony.</span>
                </label>
                <label style={{ display: 'flex', flexDirection: 'row', gap: 8, alignItems: 'center', fontSize: 12 }}>
                  <input
                    type="checkbox"
                    checked={roleplayOverride}
                    onChange={e => setRoleplayOverride(e.target.checked)}
                  />
                  <span>Solo Roleplay / Registrar Override (bypass strict canon pathway guards)</span>
                </label>
              </>
            )}

            <label>
              <span>Playable Degree / Certificate Track</span>
              <select value={selectedProgram} onChange={e => setSelectedProgram(e.target.value)}>
                {school.degrees.map(deg => (
                  <option key={deg.id} value={deg.id}>
                    {deg.title} ({deg.requiredCredits} credits · {deg.level})
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>Statement of Academic Purpose (optional)</span>
              <textarea
                rows={3}
                value={statement}
                onChange={e => setStatement(e.target.value)}
                placeholder={`Tell ${school.name} Admissions what you hope to study or contribute...`}
              />
            </label>

            <button
              type="submit"
              className="edu-btn-primary"
              disabled={ctx.busy || !ctx.state.isLoggedIn || !ctx.self}
            >
              {ctx.busy ? 'Submitting Application…' : `Submit Application to ${school.name}`}
            </button>
          </form>

          <aside className="edu-card">
            <span className="edu-eyebrow">{activeCollege.motto}</span>
            <h3>{activeCollege.name}</h3>
            <p>{activeCollege.focus}</p>
            <ul className="edu-checklist">
              <li>Formal Offer of Admission delivered to AureMail</li>
              <li>Choice of tuition/scholarship waiver &amp; campus housing</li>
              <li>Official Student ID recorded in CAMPUS &amp; Living World</li>
              <li>Up to 18 credits/term across Primary + Visiting schools</li>
              <li>Access to <span className="edu-mono">#{school.commsChannelId}</span> upon matriculation</li>
            </ul>
          </aside>
        </div>
      )}
    </>
  );
}
