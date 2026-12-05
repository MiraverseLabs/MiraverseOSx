import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import soundEngine from '../../utils/soundEngine';
import maiSpeech, { type MaiSpeechState } from '../../services/maiSpeechService';
import maiMouth, { type MouthSignalState } from '../../services/maiMouthSignal';
import MaiEmblem from '../../mai/MaiEmblem';
import MaiPanel from '../../mai/MaiPanel';
import type { MaiAssistantState } from '../../mai/maiTypes';
import '../../styles/apps/MaiInterface.css';

/**
 * MAI Icon Form entry point in the Desktop Topbar.
 * Opens the opaque illustrated MAI Panel / Full Form via portal.
 */
export default function MAIDock() {
  const [isOpen, setIsOpen] = useState(false);
  const [assistantState, setAssistantState] = useState<MaiAssistantState>('idle');
  const [speechState, setSpeechState] = useState<MaiSpeechState>(() => maiSpeech.getState());
  const [mouthState, setMouthState] = useState<MouthSignalState>(() => maiMouth.getState());

  useEffect(() => maiSpeech.subscribe(setSpeechState), []);
  useEffect(() => maiMouth.subscribe(setMouthState), []);

  const iconState: MaiAssistantState = speechState.speaking
    ? 'speaking'
    : speechState.generating
      ? 'processing'
      : assistantState;

  return (
    <div className="mai-dock">
      <button
        type="button"
        aria-label="MAI — Miraverse Artificial Intelligence"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        onClick={() => {
          soundEngine.playClick();
          setIsOpen(prev => !prev);
        }}
        className="mai-toggle"
        title="Open MAI — Miraverse Artificial Intelligence"
      >
        <MaiEmblem size={16} state={iconState} mouthOpen={mouthState.open} />
        <span className="mai-label">MAI</span>
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <MaiPanel
            open={isOpen}
            onClose={() => setIsOpen(false)}
            speechState={speechState}
            mouthState={mouthState}
            onAssistantStateChange={setAssistantState}
          />,
          document.body,
        )}
    </div>
  );
}
