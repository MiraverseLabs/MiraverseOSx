import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Sparkles, Key, User, ShieldCheck, LogIn, ArrowRight, UserPlus, Home, Wallet, Briefcase, Compass, Award,
} from 'lucide-react';
import Button from './button';
import Input from './input';
import { useOSStore } from '../../store/useOSStore';
import {
  AFFILIATION_OPTIONS,
  CAREER_AMBITION_OPTIONS,
  COLOR_HOUSE_OPTIONS,
  CREATION_LINEAGE_BY_CLASSIFICATION,
  CREATION_LINEAGE_RECORDS,
  CURRENT_JOB_OPTIONS,
  GENDER_OPTIONS,
  HOMELAND_REALM_OPTIONS,
  INHERITANCE_EXPRESSION_OPTIONS,
  LINEAGE_CLASSIFICATION_OPTIONS,
  STARTER_BACKGROUNDS,
  STARTER_RESIDENCES,
  isProvisionalSpecies,
  type InheritanceExpression,
  type LineageClassification,
} from '../../gameplay/FreshPlayerSave';

import videoGlitter from '../../assets/videos/mixkit-glitter-stars-and-snowflakes-19007-hd-ready.mp4';

interface IssuedCardPreview {
  name: string;
  maid: string;
  homeland: string;
  residenceName: string;
  residenceAddress: string;
  primaryColorHouse: string;
  secondaryColorHouse: string;
  speciesLabel: string;
  currentJob: string;
  careerAmbition: string;
}

export default function LoginScreen({ onLoginSuccess, initialMode = 'login', onBackToLanding }) {
  const savedPlayerName = useOSStore(s => s.gameplay?.player?.name || '');
  const savedMaid = useOSStore(
    s => s.gameplay?.identity?.maid || (s.gameplay?.identity?.citizenId?.startsWith('MAID-') ? s.gameplay?.identity?.citizenId : ''),
  );
  const canResume = Boolean(savedPlayerName && savedMaid && savedPlayerName !== 'ADMINISTRATOR');

  const [mode, setMode] = useState(initialMode); // 'login' | 'register'
  const [maidOrName, setMaidOrName] = useState(savedMaid || '');
  const [password, setPassword] = useState('••••••••');
  const [statusMsg, setStatusMsg] = useState('');
  const [isBooting, setIsBooting] = useState(false);
  const [issuedCard, setIssuedCard] = useState<IssuedCardPreview | null>(null);

  // Guided Fresh Character Onboarding state (NO preselected starter residence!)
  const [newName, setNewName] = useState('');
  const [newAlias, setNewAlias] = useState('');
  const [newGender, setNewGender] = useState('');
  const [newPronouns, setNewPronouns] = useState('');
  const [newRealm, setNewRealm] = useState('Orynvell');
  const [newSettlement, setNewSettlement] = useState('Aureline');
  const [newLineageClass, setNewLineageClass] = useState<LineageClassification>('elemental_human');
  const [newSpeciesId, setNewSpeciesId] = useState('MR-211');
  const [newAncestryNote, setNewAncestryNote] = useState('');
  const [newExpression, setNewExpression] = useState<InheritanceExpression>('unassessed');
  const [newPersonalTraits, setNewPersonalTraits] = useState('');
  const [newCurrentJob, setNewCurrentJob] = useState<string>(CURRENT_JOB_OPTIONS[0]);
  const [newCareerAmbition, setNewCareerAmbition] = useState<string>(CAREER_AMBITION_OPTIONS[0]);
  const [newAffiliation, setNewAffiliation] = useState<string>(AFFILIATION_OPTIONS[0]);
  const [newPrimaryHouse, setNewPrimaryHouse] = useState('');
  const [newSecondaryHouse, setNewSecondaryHouse] = useState('');
  const [newResidenceId, setNewResidenceId] = useState('');
  const [newBackgroundId, setNewBackgroundId] = useState(STARTER_BACKGROUNDS[0].id);

  const selectedHomeland = HOMELAND_REALM_OPTIONS.find(h => h.realm === newRealm) || HOMELAND_REALM_OPTIONS[0];
  const filteredLineageRecords = CREATION_LINEAGE_BY_CLASSIFICATION[newLineageClass] || CREATION_LINEAGE_RECORDS;
  const selectedSpecies = CREATION_LINEAGE_RECORDS.find(sp => sp.id === newSpeciesId);
  const selectedResidence = STARTER_RESIDENCES.find(r => r.id === newResidenceId);

  const handleCreateFreshCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newResidenceId || isBooting) return;
    setIsBooting(true);
    setStatusMsg('Archiving prior session & issuing your official AURA Citizen Card…');
    try {
      const result = await useOSStore.getState().startFreshPlayerSave({
        displayName: newName.trim(),
        alias: newAlias.trim() || undefined,
        gender: newGender || undefined,
        pronouns: newPronouns.trim() || undefined,
        homeRealm: newRealm,
        homelandSettlement: newSettlement || undefined,
        lineageClassification: newLineageClass,
        speciesId: newSpeciesId || undefined,
        subspeciesId: newLineageClass === 'regional_subspecies' ? newSpeciesId : undefined,
        hybridAncestryId: newLineageClass === 'hybrid_ancestry' ? newSpeciesId : undefined,
        ancestry: newAncestryNote.trim() || undefined,
        inheritanceExpression: newExpression,
        personalTraits: newPersonalTraits.trim() || undefined,
        currentJob: newCurrentJob,
        careerAmbition: newCareerAmbition,
        affiliations: newAffiliation ? [newAffiliation] : [],
        primaryColorHouse: newPrimaryHouse || undefined,
        secondaryColorHouse: newSecondaryHouse || undefined,
        residenceId: newResidenceId,
        backgroundId: newBackgroundId,
      });
      setStatusMsg('');
      setIssuedCard({
        name: newName.trim(),
        maid: result.maid,
        homeland: `${newSettlement}, ${newRealm}`,
        residenceName: selectedResidence?.name || newResidenceId,
        residenceAddress: selectedResidence?.formattedAddress || '',
        primaryColorHouse: newPrimaryHouse || 'Unrecorded',
        secondaryColorHouse: newSecondaryHouse || 'None',
        speciesLabel: selectedSpecies
          ? `${selectedSpecies.id} · ${selectedSpecies.name}${isProvisionalSpecies(selectedSpecies) ? ' [Provisional lore]' : ''}`
          : 'Unrecorded',
        currentJob: newCurrentJob,
        careerAmbition: newCareerAmbition,
      });
      setIsBooting(false);
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not initialize fresh character save.');
      setIsBooting(false);
    }
  };

  const handleResumeSavedCitizen = () => {
    if (!canResume || isBooting) return;
    setIsBooting(true);
    setStatusMsg(`Resuming ${savedPlayerName} (${savedMaid})…`);
    setTimeout(() => {
      onLoginSuccess?.({
        name: savedPlayerName,
        isAdmin: false,
        maid: savedMaid,
      });
    }, 350);
  };

  const handleStandardLogin = (e: React.FormEvent) => {
    e?.preventDefault();
    if (!maidOrName.trim() || isBooting) return;
    setIsBooting(true);
    const cleaned = maidOrName.trim();
    const isAdminUser = ['admin', 'administrator', 'root'].includes(cleaned.toLowerCase());
    const matchedSaved =
      canResume && (cleaned.toUpperCase() === savedMaid.toUpperCase() || cleaned.toLowerCase() === savedPlayerName.toLowerCase());

    setStatusMsg(
      isAdminUser
        ? 'Authenticating local root session…'
        : matchedSaved
          ? `Verifying ${savedMaid} — Resuming as ${savedPlayerName}…`
          : `Verifying MAID credentials for ${cleaned}…`,
    );

    setTimeout(() => {
      onLoginSuccess({
        name: isAdminUser ? 'ADMINISTRATOR' : matchedSaved ? savedPlayerName : cleaned,
        isAdmin: isAdminUser,
        maid: matchedSaved ? savedMaid : cleaned.startsWith('MAID-') ? cleaned : undefined,
        clearance: isAdminUser ? 5 : 1,
        credits: isAdminUser ? 99999 : 500,
        bits: isAdminUser ? 9999 : 25,
        level: isAdminUser ? 99 : 1,
      });
    }, 650);
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-[#070514] overflow-hidden select-none font-sans p-4">
      {/* Background Ambient Feed */}
      <div className="absolute inset-0 z-0 overflow-hidden">
        <video
          autoPlay
          loop
          muted
          playsInline
          className="h-full w-full object-cover opacity-30 scale-105 blur-[1px]"
        >
          <source src={videoGlitter} type="video/mp4" />
        </video>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(49,93,158,0.35)_0%,rgba(12,20,46,0.92)_85%)]" />
        <div className="absolute inset-0 pointer-events-none opacity-20 holo-grid" />
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className={`relative z-20 w-full ${mode === 'register' && !issuedCard ? 'max-w-2xl' : 'max-w-lg'} rounded-3xl bg-[#13264d]/94 backdrop-blur-2xl p-6 sm:p-7 shadow-[0_24px_80px_rgba(8,16,38,0.8),0_0_35px_rgba(229,195,112,0.2)] text-white border border-white/25 font-ui`}
      >
        {/* Header Branding */}
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#274c85]/70 border border-[#E5C370]/50 text-[#E5C370]">
              <Sparkles size={20} />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-wide text-white">MiraverseOSx</h1>
              <p className="text-[10px] tracking-[0.22em] text-[#FBE6AB] uppercase font-bold">
                AURA CITIZEN ACCESS • MERIDION
              </p>
            </div>
          </div>
          {onBackToLanding && !issuedCard && (
            <button
              type="button"
              onClick={onBackToLanding}
              className="text-xs text-[#D5E2F5]/80 hover:text-white underline underline-offset-4"
            >
              Back
            </button>
          )}
        </div>

        {/* FIRST BOOT: ISSUED AURA CITIZEN CARD */}
        {issuedCard ? (
          <div className="space-y-5">
            <div className="rounded-2xl border border-[#E5C370]/60 bg-gradient-to-br from-[#1b3569] via-[#12244a] to-[#0b1630] p-5 shadow-[0_14px_40px_rgba(0,0,0,0.45)] space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-white/15 pb-3">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-[#FBE6AB]">
                    MERIDION CIVIC REGISTRY · OFFICIAL AURA CITIZEN CARD
                  </span>
                  <h2 className="text-2xl font-bold text-white mt-1">{issuedCard.name}</h2>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/50 px-2.5 py-1 text-[10px] font-mono font-bold text-emerald-200">
                  <ShieldCheck size={12} /> ISSUED
                </span>
              </div>

              <div className="rounded-xl bg-black/30 border border-[#E5C370]/35 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-[#D5E2F5]/80">Meridion AURA ID (MAID)</span>
                <span className="font-mono text-sm font-bold text-[#FBE6AB] tracking-wider">{issuedCard.maid}</span>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-white/5 p-2.5">
                  <dt className="text-[10px] uppercase text-[#D5E2F5]/70">Homeland</dt>
                  <dd className="font-semibold text-white mt-0.5">{issuedCard.homeland}</dd>
                </div>
                <div className="rounded-lg bg-white/5 p-2.5">
                  <dt className="text-[10px] uppercase text-[#D5E2F5]/70">Registered Residence</dt>
                  <dd className="font-semibold text-white mt-0.5">{issuedCard.residenceName}</dd>
                </div>
                <div className="rounded-lg bg-white/5 p-2.5">
                  <dt className="text-[10px] uppercase text-[#D5E2F5]/70">Species / Ancestry</dt>
                  <dd className="font-semibold text-white mt-0.5">{issuedCard.speciesLabel}</dd>
                </div>
                <div className="rounded-lg bg-white/5 p-2.5">
                  <dt className="text-[10px] uppercase text-[#D5E2F5]/70">Color Houses</dt>
                  <dd className="font-semibold text-white mt-0.5">
                    Primary: {issuedCard.primaryColorHouse} · Secondary: {issuedCard.secondaryColorHouse}
                  </dd>
                </div>
                <div className="rounded-lg bg-white/5 p-2.5 sm:col-span-2">
                  <dt className="text-[10px] uppercase text-[#D5E2F5]/70">Current Role &amp; Career Ambition</dt>
                  <dd className="font-semibold text-white mt-0.5">
                    {issuedCard.currentJob} <span className="text-[#FBE6AB]">→</span> {issuedCard.careerAmbition}
                  </dd>
                </div>
              </dl>

              <p className="text-[11px] text-[#D5E2F5]/85 leading-relaxed">
                Three first-day dispatches are waiting in AureMail: your AURA Citizen Card record, your ORYN Vault account invitation (with MAID autofilled), and your Faith Medical first-visit booking notice.
              </p>
            </div>

            <Button
              type="button"
              onClick={() =>
                onLoginSuccess?.({
                  name: issuedCard.name,
                  isAdmin: false,
                  freshSave: true,
                  maid: issuedCard.maid,
                })
              }
              className="w-full py-3.5 bg-gradient-to-r from-emerald-400 to-cyan-400 font-bold text-xs text-[#091529] hover:from-emerald-300 hover:to-cyan-300 transition flex items-center justify-center gap-2"
            >
              <span>Enter Meridion Desktop as {issuedCard.name}</span>
              <ArrowRight size={15} />
            </Button>
          </div>
        ) : (
          <>
            {/* Tab Switcher */}
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#0c1a38]/90 p-1 border border-white/15 mb-5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`py-2 rounded-lg transition ${mode === 'login' ? 'bg-[#E5C370] text-[#0E1A33] font-bold shadow-md' : 'text-white/70 hover:text-white'}`}
              >
                {canResume ? `Resume / Sign In` : 'Sign In with MAID'}
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`py-2 rounded-lg transition ${mode === 'register' ? 'bg-[#E5C370] text-[#0E1A33] font-bold shadow-md' : 'text-white/70 hover:text-white'}`}
              >
                New Citizen Registration
              </button>
            </div>

            {mode === 'register' ? (
              <form onSubmit={handleCreateFreshCharacter} className="space-y-3.5 max-h-[65vh] overflow-y-auto pr-1.5">
                <p className="text-[11px] text-[#D5E2F5] leading-relaxed bg-[#0c1a38]/80 border border-white/15 rounded-xl p-2.5">
                  Starts an independent player save (archiving any prior session safely), issues one verified AURA MAID, and delivers your first-day AURA, ORYN Vault, and Faith Medical dispatches.
                </p>

                {/* Identity & Gender */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Citizen Name *</label>
                    <Input type="text" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Lyra Solis" className="bg-[#0e1e40] border-[#315D9E] text-white text-xs" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Comms Alias</label>
                    <Input type="text" value={newAlias} onChange={(e) => setNewAlias(e.target.value)} placeholder="@lyra.solis" className="bg-[#0e1e40] border-[#315D9E] text-white text-xs" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Gender</label>
                    <select value={newGender} onChange={(e) => setNewGender(e.target.value)} className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2">
                      <option value="">Select gender (optional)</option>
                      {GENDER_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Pronouns</label>
                    <Input type="text" value={newPronouns} onChange={(e) => setNewPronouns(e.target.value)} placeholder="e.g. she/her, they/them" className="bg-[#0e1e40] border-[#315D9E] text-white text-xs" />
                  </div>
                </div>

                {/* Species, Ancestry, Traits & Play Progression Explanation */}
                <div className="rounded-xl border border-white/15 bg-[#0c1a38]/65 p-3 space-y-2.5">
                  <div className="text-[10px] text-[#D5E2F5]/90 leading-relaxed">
                    <strong>How traits work:</strong> <em>Inherited characteristics</em> come from your species &amp; ancestry record; <em>personal traits</em> reflect your style and demeanor; <em>skills and arcane abilities</em> develop through play rather than being auto-granted at creation.
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Lineage Classification</label>
                      <select
                        value={newLineageClass}
                        onChange={(e) => {
                          const nextClass = e.target.value as LineageClassification;
                          setNewLineageClass(nextClass);
                          const list = CREATION_LINEAGE_BY_CLASSIFICATION[nextClass] || [];
                          setNewSpeciesId(list[0]?.id || '');
                        }}
                        className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2"
                      >
                        {LINEAGE_CLASSIFICATION_OPTIONS.map(opt => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label} ({(CREATION_LINEAGE_BY_CLASSIFICATION[opt.id] || []).length})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Species / Subspecies / Hybrid (MR)</label>
                      <select value={newSpeciesId} onChange={(e) => setNewSpeciesId(e.target.value)} className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2">
                        <option value="">Leave open for later</option>
                        {filteredLineageRecords.map(sp => {
                          const prov = isProvisionalSpecies(sp);
                          return (
                            <option key={sp.id} value={sp.id}>
                              {sp.id} · {sp.name} ({sp.realm}){prov ? ' [Provisional lore]' : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Inherited Expression</label>
                      <select value={newExpression} onChange={(e) => setNewExpression(e.target.value as InheritanceExpression)} className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2">
                        {INHERITANCE_EXPRESSION_OPTIONS.map(opt => (
                          <option key={opt.id} value={opt.id}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Mixed / Ancestral Lineage Note</label>
                      <Input type="text" value={newAncestryNote} onChange={(e) => setNewAncestryNote(e.target.value)} placeholder="Optional secondary or ancestral heritage…" className="bg-[#0e1e40] border-[#315D9E] text-white text-xs" />
                    </div>
                  </div>
                  {selectedSpecies && isProvisionalSpecies(selectedSpecies) && (
                    <p className="text-[10px] text-amber-200/95 bg-amber-950/40 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
                      <strong>Provisional lore:</strong> {selectedSpecies.name} ({selectedSpecies.id}) is currently marked provisional in the Meridion Species Registry.
                    </p>
                  )}
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Personal Traits</label>
                    <Input type="text" value={newPersonalTraits} onChange={(e) => setNewPersonalTraits(e.target.value)} placeholder="e.g. Observant, silver-rimmed glasses, quiet voice…" className="bg-[#0e1e40] border-[#315D9E] text-white text-xs" />
                  </div>
                </div>

                {/* Eight-Realm Illustrated Atlas Homeland */}
                <div className="rounded-xl border border-[#E5C370]/35 bg-[#0c1a38]/80 overflow-hidden">
                  <div className="p-3 space-y-2">
                    <div className="text-[10px] text-[#FBE6AB] uppercase font-bold flex items-center gap-1.5">
                      <Compass size={12} /> Homeland (Eight-Realm Atlas)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        aria-label="Homeland Realm"
                        value={newRealm}
                        onChange={(e) => {
                          const nextRealm = e.target.value;
                          setNewRealm(nextRealm);
                          const opt = HOMELAND_REALM_OPTIONS.find(h => h.realm === nextRealm);
                          if (opt) setNewSettlement(opt.settlements[0]);
                        }}
                        className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2"
                      >
                        {HOMELAND_REALM_OPTIONS.map(h => <option key={h.realm} value={h.realm}>{h.realm}</option>)}
                      </select>
                      <select
                        aria-label="Homeland City or Region"
                        value={newSettlement}
                        onChange={(e) => setNewSettlement(e.target.value)}
                        className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2"
                      >
                        {selectedHomeland.settlements.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                  <img src={selectedHomeland.mapUrl} alt={`${selectedHomeland.realm} illustrated realm atlas`} className="w-full h-28 object-cover border-t border-white/10" />
                  <div className="px-3 py-1.5 text-[10px] text-[#D5E2F5]">
                    Homeland: <strong>{newSettlement}, {newRealm}</strong> — independent of your current address, genetics, and Color House.
                  </div>
                </div>
                {newRealm === 'Nephele' && (
                  <p className="text-[10px] text-amber-200/90 bg-amber-950/40 border border-amber-400/30 rounded-lg px-2.5 py-1.5">
                    Choosing Nephele as your homeland does not automatically grant pure Nether Manipulation (only 5% of Nephele’s population holds pure Nether affinity).
                  </p>
                )}

                {/* Color Houses */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#FBE6AB] uppercase font-bold flex items-center gap-1">
                      <Award size={11} /> Primary Color House (Fixed at Birth)
                    </label>
                    <select value={newPrimaryHouse} onChange={(e) => setNewPrimaryHouse(e.target.value)} className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2">
                      <option value="">Choose Primary Color House</option>
                      {COLOR_HOUSE_OPTIONS.map(h => (
                        <option key={h.id} value={h.id}>{h.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Secondary House (Current Legal Affiliation)</label>
                    <select value={newSecondaryHouse} onChange={(e) => setNewSecondaryHouse(e.target.value)} className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2">
                      <option value="">None / Same as Primary</option>
                      {COLOR_HOUSE_OPTIONS.map(h => (
                        <option key={h.id} value={h.id}>{h.name}</option>
                      ))}
                    </select>
                  </div>
                </div>
                {(newPrimaryHouse === 'White' || newSecondaryHouse === 'White') && (
                  <p className="text-[10px] text-slate-200 bg-slate-800/70 border border-white/20 rounded-lg px-2.5 py-1.5">
                    Note: White House’s governing lineage remains unresolved in Meridion’s civic records.
                  </p>
                )}

                {/* Current Job vs Career Ambition & Affiliations */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#FBE6AB] uppercase font-bold flex items-center gap-1">
                      <Briefcase size={11} /> Current Job / Status
                    </label>
                    <select value={newCurrentJob} onChange={(e) => setNewCurrentJob(e.target.value)} className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2">
                      {CURRENT_JOB_OPTIONS.map(job => <option key={job} value={job}>{job}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Career Ambition (Long-Term)</label>
                    <select value={newCareerAmbition} onChange={(e) => setNewCareerAmbition(e.target.value)} className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2">
                      {CAREER_AMBITION_OPTIONS.map(amb => <option key={amb} value={amb}>{amb}</option>)}
                    </select>
                  </div>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] text-[#FBE6AB] uppercase font-bold">Civic / Community Affiliation</label>
                  <select value={newAffiliation} onChange={(e) => setNewAffiliation(e.target.value)} className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2">
                    {AFFILIATION_OPTIONS.map(aff => <option key={aff} value={aff}>{aff}</option>)}
                  </select>
                </div>

                {/* Explicit Starter Residence (NO preselected Suite 4B) */}
                <div className="space-y-1">
                  <label className="text-[10px] text-[#FBE6AB] uppercase font-bold flex items-center gap-1">
                    <Home size={11} /> Choose Your Starter Residence * (Required)
                  </label>
                  <select
                    required
                    value={newResidenceId}
                    onChange={(e) => setNewResidenceId(e.target.value)}
                    className="w-full rounded-lg bg-[#0e1e40] border border-[#E5C370]/50 text-white text-xs px-2.5 py-2"
                  >
                    <option value="">— Select an available residence —</option>
                    {STARTER_RESIDENCES.map(res => (
                      <option key={res.id} value={res.id}>{res.name} · {res.city}, {res.realm}</option>
                    ))}
                  </select>
                  {selectedResidence && (
                    <p className="text-[10px] text-[#D5E2F5]/85">
                      {selectedResidence.formattedAddress} — {selectedResidence.description}
                    </p>
                  )}
                </div>

                {/* Starting Finances */}
                <div className="space-y-1">
                  <label className="text-[10px] text-[#FBE6AB] uppercase font-bold flex items-center gap-1">
                    <Wallet size={11} /> Starting Financial Allocation (Recorded once in ORYN Vault)
                  </label>
                  <select value={newBackgroundId} onChange={(e) => setNewBackgroundId(e.target.value)} className="w-full rounded-lg bg-[#0e1e40] border border-[#315D9E] text-white text-xs px-2.5 py-2">
                    {STARTER_BACKGROUNDS.map(bg => (
                      <option key={bg.id} value={bg.id}>{bg.label} — {bg.credits} ₢ opening funds / {bg.bits} bits</option>
                    ))}
                  </select>
                </div>

                {statusMsg && (
                  <div className="rounded-xl bg-cyan-500/20 border border-cyan-400/50 p-2.5 text-center text-xs text-cyan-200 font-mono">
                    {statusMsg}
                  </div>
                )}

                <Button
                  type="submit"
                  disabled={isBooting || !newName.trim() || !newResidenceId}
                  className="w-full py-3 bg-gradient-to-r from-emerald-400 to-cyan-500 font-bold text-xs text-[#0B1426] hover:from-emerald-300 hover:to-cyan-400 disabled:opacity-50 transition flex items-center justify-center gap-2"
                >
                  <UserPlus size={15} /> Issue AURA Citizen Card &amp; Start Fresh Save
                </Button>
              </form>
            ) : (
              /* SIGN IN / RESUME */
              <div className="space-y-4">
                {canResume && (
                  <div className="rounded-2xl border border-emerald-400/45 bg-gradient-to-br from-emerald-950/55 to-[#0d2042] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-300">
                          AURA CITIZEN CARD ON FILE
                        </span>
                        <h2 className="text-lg font-bold text-white">{savedPlayerName}</h2>
                        <div className="font-mono text-xs text-[#FBE6AB]">{savedMaid}</div>
                      </div>
                      <ShieldCheck size={24} className="text-emerald-300 shrink-0" />
                    </div>
                    <Button
                      type="button"
                      disabled={isBooting}
                      onClick={handleResumeSavedCitizen}
                      className="w-full py-2.5 bg-gradient-to-r from-emerald-400 to-teal-400 font-bold text-xs text-[#071526] hover:from-emerald-300 hover:to-teal-300 transition flex items-center justify-center gap-2"
                    >
                      <LogIn size={14} /> Resume as {savedPlayerName}
                    </Button>
                  </div>
                )}

                <form onSubmit={handleStandardLogin} className="space-y-3.5">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-ui text-[#FBE6AB] uppercase tracking-wider flex items-center gap-1 font-bold">
                      <User size={12} /> Citizen MAID or Name
                    </label>
                    <Input
                      type="text"
                      value={maidOrName}
                      onChange={(e) => setMaidOrName(e.target.value)}
                      placeholder="e.g. MAID-OR-50123456"
                      required
                      className="bg-[#0e1e40] border-[#315D9E] text-white placeholder-[#D5E2F5]/50 font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-ui text-[#FBE6AB] uppercase tracking-wider flex items-center gap-1 font-bold">
                      <Key size={12} /> Passkey
                    </label>
                    <Input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="bg-[#0e1e40] border-[#315D9E] text-white placeholder-[#D5E2F5]/50"
                    />
                  </div>

                  {statusMsg && (
                    <div className="rounded-xl bg-cyan-500/20 border border-cyan-400/50 p-2.5 text-center text-xs text-cyan-200 font-mono">
                      {statusMsg}
                    </div>
                  )}

                  <Button
                    type="submit"
                    disabled={isBooting}
                    className="w-full py-3 bg-gradient-to-r from-cyan-500 to-indigo-600 font-bold text-xs text-white hover:from-cyan-400 hover:to-indigo-500 transition flex items-center justify-center gap-2"
                  >
                    <LogIn size={15} /> Sign In with MAID
                  </Button>
                </form>
              </div>
            )}
          </>
        )}
      </motion.div>
    </div>
  );
}
