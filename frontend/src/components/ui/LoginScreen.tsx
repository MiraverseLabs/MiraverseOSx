import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Key, User, LogIn, Shield } from 'lucide-react';
import AuraCitizenCard from './AuraCitizenCard';
import CitizenRegistrationStudio from './CitizenRegistrationStudio';
import { useOSStore } from '../../store/useOSStore';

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

  // Full-screen 5-step AURA Citizen Registration Studio
  if (mode === 'register') {
    return (
      <CitizenRegistrationStudio
        onSwitchToSignIn={() => setMode('login')}
        onBackToLanding={onBackToLanding}
        onCompleteLogin={(userData) => onLoginSuccess?.(userData)}
      />
    );
  }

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

  const handleAdminLogin = () => {
    if (isBooting) return;
    setIsBooting(true);
    setStatusMsg('Authenticating Root Administrator…');
    setTimeout(() => {
      onLoginSuccess?.({
        name: 'ADMINISTRATOR',
        isAdmin: true,
      });
    }, 350);
  };

  const handleStandardLogin = (e: React.FormEvent) => {
    e?.preventDefault();
    if (!maidOrName.trim() || isBooting) return;
    setIsBooting(true);
    const cleaned = maidOrName.trim();
    const matchedSaved =
      canResume && (cleaned.toUpperCase() === savedMaid.toUpperCase() || cleaned.toLowerCase() === savedPlayerName.toLowerCase());

    setStatusMsg(
      matchedSaved
        ? `Verifying ${savedMaid} — Resuming as ${savedPlayerName}…`
        : `Verifying MAID credentials for ${cleaned}…`,
    );

    setTimeout(() => {
      onLoginSuccess({
        name: matchedSaved ? savedPlayerName : cleaned,
        isAdmin: false,
        maid: matchedSaved ? savedMaid : cleaned.startsWith('MAID-') ? cleaned : undefined,
        clearance: 1,
        credits: 500,
        bits: 25,
        level: 1,
      });
    }, 550);
  };

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-hidden select-none font-sans p-4"
      style={{
        background: 'linear-gradient(135deg, #474272 0%, #8F7FAD 35%, #BE8BA4 68%, #80A1D4 100%)',
      }}
    >
      {/* Ethereal Pearl Aqua & Wisteria Ambient Glows */}
      <div
        className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full blur-3xl opacity-45"
        style={{ background: '#75C9C8' }}
      />
      <div
        className="pointer-events-none absolute -bottom-28 -left-24 h-96 w-96 rounded-full blur-3xl opacity-45"
        style={{ background: '#DED9E2' }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        style={{
          background: 'rgba(247,244,234,0.92)',
          border: '1.5px solid #C0B9DD',
          color: '#474272',
        }}
        className="relative z-20 w-full max-w-lg rounded-3xl backdrop-blur-2xl p-6 sm:p-7 shadow-[0_24px_70px_rgba(71,66,114,0.38)] font-ui"
      >
        {/* Header Branding */}
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div
              style={{
                background: 'linear-gradient(135deg, #474272, #80A1D4)',
                color: '#F7F4EA',
              }}
              className="inline-flex h-11 w-11 items-center justify-center rounded-2xl shadow-sm"
            >
              <Sparkles size={20} />
            </div>
            <div>
              <h1 className="font-serif text-2xl font-bold tracking-wide" style={{ color: '#474272' }}>
                MiraverseOSx
              </h1>
              <p className="text-[10px] tracking-[0.22em] uppercase font-bold" style={{ color: '#9B6C92' }}>
                AURA CITIZEN ACCESS • MERIDION
              </p>
            </div>
          </div>
          {onBackToLanding && (
            <button
              type="button"
              onClick={onBackToLanding}
              style={{ background: '#DED9E2', color: '#474272', border: '1px solid #C0B9DD' }}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold hover:brightness-95 transition"
            >
              Back
            </button>
          )}
        </div>

        {/* Mode Switcher */}
        <div
          style={{ background: '#DED9E2', border: '1px solid #C0B9DD' }}
          className="grid grid-cols-2 gap-1.5 rounded-xl p-1.5 mb-5 text-xs font-semibold"
        >
          <button
            type="button"
            onClick={() => setMode('login')}
            style={{ background: '#474272', color: '#F7F4EA', border: 'none' }}
            className="py-2 rounded-lg transition font-bold shadow-xs"
          >
            {canResume ? 'Resume / Sign In' : 'Sign In with MAID'}
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            style={{ background: 'transparent', color: '#474272', border: 'none' }}
            className="py-2 rounded-lg transition font-bold hover:opacity-80"
          >
            New Citizen Registration
          </button>
        </div>

        {/* SIGN IN / RESUME */}
        <div className="space-y-4">
          {canResume && (
            <div
              style={{
                background: 'linear-gradient(145deg, rgba(71,66,114,0.92), rgba(143,127,173,0.9))',
                border: '1px solid #C0B9DD',
              }}
              className="rounded-2xl p-4 space-y-3"
            >
              <AuraCitizenCard
                compact
                name={savedPlayerName}
                maid={savedMaid}
                homeland={useOSStore.getState().gameplay?.identity?.homeland || useOSStore.getState().gameplay?.identity?.declaredRegion}
                residenceName={useOSStore.getState().gameplay?.identity?.residenceName}
                primaryColorHouse={useOSStore.getState().gameplay?.identity?.primaryColorHouse}
                secondaryColorHouse={useOSStore.getState().gameplay?.identity?.secondaryColorHouse}
                portrait={useOSStore.getState().gameplay?.characterProfile?.portrait}
              />
              <button
                type="button"
                disabled={isBooting}
                onClick={handleResumeSavedCitizen}
                style={{
                  background: 'linear-gradient(90deg, #F7F4EA, #75C9C8)',
                  color: '#474272',
                  border: 'none',
                }}
                className="w-full rounded-xl py-2.5 font-bold text-xs shadow-md hover:brightness-105 transition flex items-center justify-center gap-2"
              >
                <LogIn size={14} /> Resume as {savedPlayerName}
              </button>
            </div>
          )}

          <form onSubmit={handleStandardLogin} className="space-y-3.5">
            <div className="space-y-1.5">
              <label className="text-[10px] font-ui uppercase tracking-wider flex items-center gap-1 font-bold" style={{ color: '#9B6C92' }}>
                <User size={12} /> Citizen MAID or Name
              </label>
              <input
                type="text"
                value={maidOrName}
                onChange={(e) => setMaidOrName(e.target.value)}
                placeholder="e.g. MAID-OR-50123456"
                required
                style={{ background: '#ffffff', color: '#474272', border: '1.5px solid #C0B9DD' }}
                className="w-full rounded-xl px-3.5 py-2.5 font-mono text-xs focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-[10px] font-ui uppercase tracking-wider flex items-center gap-1 font-bold" style={{ color: '#9B6C92' }}>
                <Key size={12} /> Passkey
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                style={{ background: '#ffffff', color: '#474272', border: '1.5px solid #C0B9DD' }}
                className="w-full rounded-xl px-3.5 py-2.5 text-xs focus:outline-none"
              />
            </div>

            {statusMsg && (
              <div
                role="status"
                aria-live="polite"
                style={{ background: 'rgba(117,201,200,0.2)', border: '1px solid #75C9C8', color: '#474272' }}
                className="rounded-xl p-2.5 text-center text-xs font-mono font-semibold"
              >
                {statusMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={isBooting}
              style={{
                background: 'linear-gradient(90deg, #474272, #80A1D4, #75C9C8)',
                color: '#ffffff',
                border: 'none',
              }}
              className="w-full rounded-xl py-3 font-bold text-xs shadow-lg hover:brightness-105 transition flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#474272]"
            >
              <LogIn size={15} /> Sign In with MAID
            </button>
          </form>

          <div className="pt-2 border-t" style={{ borderColor: '#C0B9DD' }}>
            <button
              type="button"
              disabled={isBooting}
              onClick={handleAdminLogin}
              style={{
                background: 'rgba(71,66,114,0.1)',
                color: '#474272',
                border: '1px solid #8F7FAD',
              }}
              className="w-full rounded-xl py-2.5 px-4 font-bold text-xs hover:brightness-95 disabled:opacity-50 transition flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#474272]"
            >
              <Shield size={14} /> Admin Login
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
