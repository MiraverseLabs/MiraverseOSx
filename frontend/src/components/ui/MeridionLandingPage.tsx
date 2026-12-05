import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Sparkles, ArrowRight, UserPlus, LogIn, ShieldCheck, Shield } from 'lucide-react';
import AuraCitizenCard from './AuraCitizenCard';
import { useOSStore } from '../../store/useOSStore';
import maiSpeech from '../../services/maiSpeechService';
import meridionWorld from '../../assets/images/meridion_world.jpg';
import videoLandscape from '../../assets/videos/mixkit-flying-over-a-relaxing-creek-full-of-rock-on-the-51585-hd-ready.mp4';

export default function MeridionLandingPage({
  onSignIn,
  onEnroll,
  onResume,
  onAdminLogin,
}: {
  onSignIn: () => void;
  onEnroll: () => void;
  onResume?: () => void;
  onAdminLogin?: () => void;
}) {
  const [useVideoMode, setUseVideoMode] = useState(true);
  const gameplay = useOSStore(s => s.gameplay);
  const savedName = gameplay?.player?.name || '';
  const savedMaid =
    gameplay?.identity?.maid
    || (gameplay?.identity?.citizenId?.startsWith('MAID-') ? gameplay?.identity?.citizenId : '');
  const canResume = Boolean(savedName && savedMaid && savedName !== 'ADMINISTRATOR');

  const homeland = gameplay?.identity?.homeland || gameplay?.identity?.declaredRegion || '';
  const residenceName = gameplay?.identity?.residenceName || gameplay?.player?.residenceLabel || '';
  const primaryColorHouse = gameplay?.identity?.primaryColorHouse || gameplay?.characterProfile?.primaryColorHouse || '';
  const secondaryColorHouse = gameplay?.identity?.secondaryColorHouse || gameplay?.characterProfile?.secondaryColorHouse || '';
  const speciesLabel = gameplay?.characterProfile?.speciesId || gameplay?.identity?.speciesId || '';
  const portrait = gameplay?.characterProfile?.portrait || '';

  return (
    <div
      className="relative flex h-full w-full items-center justify-center overflow-y-auto p-5 sm:p-8 font-sans select-none"
      style={{
        background: 'linear-gradient(135deg, #474272 0%, #8F7FAD 38%, #BE8BA4 72%, #80A1D4 100%)',
      }}
    >
      {/* Subtle Ambient Meridion Backdrop */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-25">
        {useVideoMode ? (
          <video
            autoPlay
            loop
            muted
            playsInline
            onError={() => setUseVideoMode(false)}
            className="h-full w-full object-cover"
          >
            <source src={videoLandscape} type="video/mp4" />
          </video>
        ) : (
          <img src={meridionWorld} alt="" className="h-full w-full object-cover" />
        )}
      </div>

      {/* Pearl Aqua & Floral White Glows */}
      <div
        className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full blur-3xl opacity-45"
        style={{ background: '#75C9C8' }}
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-24 h-96 w-96 rounded-full blur-3xl opacity-40"
        style={{ background: '#F7F4EA' }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
        style={{
          background: 'rgba(247,244,234,0.92)',
          border: '1.5px solid #C0B9DD',
          color: '#474272',
        }}
        className="relative z-10 w-full max-w-4xl rounded-3xl backdrop-blur-2xl shadow-[0_28px_80px_rgba(71,66,114,0.4)] overflow-hidden"
      >
        {canResume ? (
          /* ── RETURNING CITIZEN OPENING SCREEN WITH LIVE AURA CARD ── */
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left: Twilight Showcase for the Physical AURA Citizen Card */}
            <div
              style={{
                background: 'linear-gradient(155deg, #474272 0%, #8F7FAD 55%, #9B6C92 100%)',
              }}
              className="lg:col-span-7 p-7 sm:p-9 flex flex-col items-center justify-center gap-4 text-white"
            >
              <div className="text-center space-y-1">
                <span
                  style={{ background: 'rgba(247,244,234,0.16)', border: '1px solid rgba(247,244,234,0.35)', color: '#F7F4EA' }}
                  className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-mono uppercase tracking-[0.2em] font-bold"
                >
                  <ShieldCheck size={12} /> AURA Citizen Identity on File
                </span>
              </div>

              <AuraCitizenCard
                name={savedName}
                maid={savedMaid}
                homeland={homeland}
                residenceName={residenceName}
                speciesLabel={speciesLabel}
                primaryColorHouse={primaryColorHouse || undefined}
                secondaryColorHouse={secondaryColorHouse || undefined}
                portrait={portrait}
              />
            </div>

            {/* Right: Boot Actions */}
            <div className="lg:col-span-5 p-7 sm:p-9 flex flex-col justify-between gap-6">
              <div className="space-y-3">
                <div className="flex items-center gap-2.5">
                  <div
                    style={{ background: 'linear-gradient(135deg, #474272, #80A1D4)', color: '#F7F4EA' }}
                    className="h-9 w-9 rounded-xl flex items-center justify-center shadow-xs"
                  >
                    <Sparkles size={18} />
                  </div>
                  <div>
                    <div className="font-serif text-xl font-bold leading-tight" style={{ color: '#474272' }}>
                      MiraverseOSx
                    </div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.2em]" style={{ color: '#9B6C92' }}>
                      Meridion Boot Terminal
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <h1 className="font-serif text-3xl font-bold leading-tight" style={{ color: '#474272' }}>
                    Welcome back, {savedName}
                  </h1>
                  <p className="text-xs mt-1.5 leading-relaxed" style={{ color: '#5c557d' }}>
                    Meridion is running on the shared world clock. Continue directly into your desktop or sign in with another MAID.
                  </p>
                </div>

                <div
                  style={{ background: '#DED9E2', border: '1px solid #C0B9DD' }}
                  className="rounded-2xl p-3.5 space-y-1.5 text-xs"
                >
                  <div className="flex justify-between gap-2">
                    <span style={{ color: '#6b638a' }}>MAID</span>
                    <span className="font-mono font-bold" style={{ color: '#474272' }}>{savedMaid}</span>
                  </div>
                  {homeland && (
                    <div className="flex justify-between gap-2">
                      <span style={{ color: '#6b638a' }}>Homeland</span>
                      <span className="font-semibold text-right" style={{ color: '#474272' }}>{homeland}</span>
                    </div>
                  )}
                  {residenceName && (
                    <div className="flex justify-between gap-2">
                      <span style={{ color: '#6b638a' }}>Residence</span>
                      <span className="font-semibold text-right" style={{ color: '#474272' }}>{residenceName}</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    useOSStore.getState().loginUser({ name: savedName, isAdmin: false, maid: savedMaid });
                    onResume?.();
                    void maiSpeech.playPrerecordedById('welcome-back-operational', true);
                  }}
                  style={{
                    background: 'linear-gradient(90deg, #474272, #80A1D4, #75C9C8)',
                    color: '#ffffff',
                    border: 'none',
                  }}
                  className="w-full rounded-2xl py-3.5 px-5 font-bold text-sm shadow-lg hover:brightness-105 transition flex items-center justify-center gap-2"
                >
                  <LogIn size={16} />
                  <span>Resume as {savedName}</span>
                  <ArrowRight size={15} />
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onSignIn}
                    style={{ background: '#DED9E2', color: '#474272', border: '1px solid #C0B9DD' }}
                    className="rounded-xl py-2.5 px-3 text-xs font-bold hover:brightness-95 transition flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#474272]"
                  >
                    <LogIn size={13} /> Sign In with MAID
                  </button>
                  <button
                    type="button"
                    onClick={onEnroll}
                    style={{ background: '#ffffff', color: '#474272', border: '1px solid #C0B9DD' }}
                    className="rounded-xl py-2.5 px-3 text-xs font-bold hover:brightness-95 transition flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#474272]"
                  >
                    <UserPlus size={13} /> New Citizen
                  </button>
                </div>

                {onAdminLogin && (
                  <button
                    type="button"
                    onClick={onAdminLogin}
                    style={{ background: 'rgba(71,66,114,0.1)', color: '#474272', border: '1px solid #8F7FAD' }}
                    className="w-full rounded-xl py-2.5 px-3 text-xs font-bold hover:brightness-95 transition flex items-center justify-center gap-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#474272]"
                  >
                    <Shield size={13} /> Admin Login
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : (
          /* ── FIRST BOOT OPENING SCREEN (NO SAVED CITIZEN YET) ── */
          <div className="grid grid-cols-1 lg:grid-cols-12">
            <div
              style={{
                background: 'linear-gradient(155deg, #474272 0%, #8F7FAD 55%, #9B6C92 100%)',
              }}
              className="lg:col-span-6 p-7 sm:p-9 flex flex-col items-center justify-center gap-4 text-white"
            >
              <AuraCitizenCard
                name="New Meridion Citizen"
                maid="MAID-OR-PENDING"
                homeland="Eight Sovereign Realms"
                residenceName="Choose your starter residence"
              />
              <p className="text-[11px] text-center max-w-xs" style={{ color: 'rgba(247,244,234,0.85)' }}>
                Enroll to receive your official AURA Citizen Identity card, verified MAID, personal residence, and first-day civic dispatches.
              </p>
            </div>

            <div className="lg:col-span-6 p-7 sm:p-10 flex flex-col justify-center gap-6">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-[10px] font-mono uppercase tracking-[0.22em] font-bold" style={{ background: '#DED9E2', color: '#474272' }}>
                  <Sparkles size={12} /> MiraverseOSx · Meridion
                </div>
                <h1 className="font-serif text-4xl font-bold leading-tight" style={{ color: '#474272' }}>
                  Welcome to Meridion
                </h1>
                <p className="text-sm leading-relaxed" style={{ color: '#5c557d' }}>
                  Step into a living celestial realm. Register your citizen identity in the AURA Studio, choose your homeland and residence, and enter the Miraverse network.
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={onEnroll}
                  style={{
                    background: 'linear-gradient(90deg, #474272, #80A1D4, #75C9C8)',
                    color: '#ffffff',
                    border: 'none',
                  }}
                  className="w-full rounded-2xl py-4 px-6 font-bold text-sm shadow-lg hover:brightness-105 transition flex items-center justify-center gap-2.5"
                >
                  <UserPlus size={17} />
                  <span>Enroll into Citizen Registry</span>
                  <ArrowRight size={16} />
                </button>

                <button
                  type="button"
                  onClick={onSignIn}
                  style={{ background: '#DED9E2', color: '#474272', border: '1px solid #C0B9DD' }}
                  className="w-full rounded-2xl py-3.5 px-6 font-bold text-sm hover:brightness-95 transition flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#474272]"
                >
                  <LogIn size={16} />
                  <span>Sign In with MAID</span>
                </button>

                {onAdminLogin && (
                  <button
                    type="button"
                    onClick={onAdminLogin}
                    style={{ background: 'rgba(71,66,114,0.1)', color: '#474272', border: '1px solid #8F7FAD' }}
                    className="w-full rounded-2xl py-3 px-6 font-bold text-xs hover:brightness-95 transition flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#474272]"
                  >
                    <Shield size={15} />
                    <span>Admin Login</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
