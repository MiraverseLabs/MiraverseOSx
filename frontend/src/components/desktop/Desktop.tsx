import { gameDate } from '../../gameplay/RealTimeClock';
import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { useOSStore } from '../../store/useOSStore';
import Window from '../ui/Window';
import PhoneWidget from '../widgets/PhoneWidget';
import MeridionLandingPage from '../ui/MeridionLandingPage';
import LoginScreen from '../ui/LoginScreen';
import DesktopTaskbar from './DesktopTaskbar';
import DesktopTopbar from './DesktopTopbar';
import AppLauncherModal from './AppLauncherModal';
import SanctuaryOverlay from './SanctuaryOverlay';
import ToastViewport from '../widgets/ToastViewport';
import PurpleWallpaper from './PurpleWallpaper';
import DesktopSurface from './DesktopSurface';
import { DesktopMusicProvider } from './DesktopMusic';
import MissionCasebookOverlay from '../phone/MissionCasebook';

import '../../styles/apps/Desktop.css';
import '../../styles/apps/PersonalDesktop.css';
import '../../styles/studio-design.css';
import '../../styles/apps/DesktopLayout.css';
import '../../styles/apps/DesktopTopbar.css';
import '../../styles/apps/DesktopTaskbar.css';
import '../../styles/meridion-board.css';
import { desktopThemeStyle } from '../../store/desktopThemes';
import { useCommsStore } from '../../store/useCommsStore';

export default function Desktop() {
  const { isLoggedIn, windows, isSanctuary, gameplay, wallpaper } = useOSStore();
  const [isCasebookOpen, setIsCasebookOpen] = useState(false);
  const activeMissionCount = Object.values(gameplay.player.worknetOrders || {}).filter((o: any) => o.status === 'active').length;
  const [editing,setEditing]=useState(false);
  const editingWindows = useRef<{ ids: string[]; active: string | null } | null>(null);
  const finishEditing = () => {
    setEditing(false);
    const previous = editingWindows.current;
    editingWindows.current = null;
    if (previous) useOSStore.setState(state => ({
      windows: state.windows.map(win => previous.ids.includes(win.id) ? { ...win, isMinimized: false } : win),
      activeWindowId: state.windows.some(win => win.id === previous.active) ? previous.active : state.activeWindowId,
    }));
  };
  const toggleEditing = () => {
    if (editing) { finishEditing(); return; }
    const state = useOSStore.getState();
    editingWindows.current = { ids: state.windows.filter(win => !win.isMinimized).map(win => win.id), active: state.activeWindowId };
    useOSStore.setState({ windows: state.windows.map(win => ({ ...win, isMinimized: true })), activeWindowId: null });
    setEditing(true);
    setIsPhoneOpen(false);
  };
  const incomingCalls=useOSStore(state=>Object.values(state.gameplay.player.assignmentJournal?.dispatches||{}).filter((d:any)=>d.channel==='phone'&&!d.heardAt).length);
  const themeId = useOSStore(state => state.desktopPreferences.themeId);
  const appWorkspaceRef = useRef(null);
  const [authMode, setAuthMode] = useState(null);
  const [bootGatePassed, setBootGatePassed] = useState(false);
  const [isPhoneOpen, setIsPhoneOpen] = useState(false);
  const phoneRequest = useCommsStore(s => s.phoneRequest);
  useEffect(() => { if (phoneRequest) setIsPhoneOpen(true); }, [phoneRequest]);
  const [isLauncherOpen, setIsLauncherOpen] = useState(false);
  const [isTaskbarCollapsed, setIsTaskbarCollapsed] = useState(false);
  const [wallNow, setNow] = useState(() => new Date());
  const now = gameDate(gameplay, wallNow);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (isLoggedIn) useOSStore.getState().refreshAssignmentDispatches();
  }, [isLoggedIn, gameplay.player.clearanceLevel, gameplay.timeCycleCount]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = () => setReducedMotion(media.matches);
    const onVisibilityChange = () => setPageVisible(!document.hidden);
    media.addEventListener('change', onMotionChange);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => { window.clearInterval(timer); media.removeEventListener('change', onMotionChange); document.removeEventListener('visibilitychange', onVisibilityChange); };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (isLoggedIn && (event.ctrlKey || event.metaKey) && event.code === 'Space') {
        event.preventDefault();
        setIsLauncherOpen((open) => !open);
      }
      if (event.key === 'Escape' && editing && !isLauncherOpen) finishEditing();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isLoggedIn, editing, isLauncherOpen]);

  if (!isLoggedIn || !bootGatePassed) {
    if (authMode) {
      return (
        <LoginScreen
          initialMode={authMode}
          onLoginSuccess={(userData) => {
            useOSStore.getState().loginUser(userData);
            setAuthMode(null);
            setBootGatePassed(true);
          }}
          onBackToLanding={() => setAuthMode(null)}
        />
      );
    }
    return (
      <MeridionLandingPage
        onSignIn={() => setAuthMode('login')}
        onEnroll={() => setAuthMode('register')}
        onResume={() => setBootGatePassed(true)}
        onAdminLogin={() => {
          useOSStore.getState().loginUser({ name: 'ADMINISTRATOR', isAdmin: true });
          setAuthMode(null);
          setBootGatePassed(true);
        }}
      />
    );
  }

  return (
    <DesktopMusicProvider><main className="mira-desktop" data-theme={themeId} data-editing={editing} data-app-open={windows.some(win => !win.isMinimized)} data-taskbar-collapsed={isTaskbarCollapsed} style={desktopThemeStyle(themeId) as React.CSSProperties}>
      {wallpaper ? <div className="personal-wallpaper-image" aria-hidden="true" style={{ backgroundImage: `linear-gradient(#20132d44, #20132d66), url(${JSON.stringify(wallpaper)})` }}/> : <PurpleWallpaper animated={!reducedMotion && pageVisible}/>}
      <DesktopTopbar
        now={now}
        editing={editing}
        isCasebookOpen={isCasebookOpen}
        isPhoneOpen={isPhoneOpen}
        isLauncherOpen={isLauncherOpen}
        activeMissionCount={activeMissionCount}
        incomingCalls={incomingCalls}
        onOpenLauncher={() => setIsLauncherOpen(true)}
        onToggleCasebook={() => setIsCasebookOpen(v => !v)}
        onTogglePhone={() => setIsPhoneOpen(v => !v)}
        onLogout={() => {
          useOSStore.getState().logoutUser();
          setBootGatePassed(false);
        }}
      />
      <div ref={appWorkspaceRef} className="desktop-workspace">
        <DesktopSurface editing={editing} onDoneEditing={finishEditing}/>
        {isSanctuary && <SanctuaryOverlay />}
      </div>
      <AnimatePresence>{windows.filter((win) => !win.isMinimized).map((win) => <Window key={win.id} win={win} windowIndex={windows.findIndex((candidate) => candidate.id === win.id)} isFocusMode={true} workspaceRef={appWorkspaceRef} taskbarCollapsed={isTaskbarCollapsed} />)}</AnimatePresence>
      {isPhoneOpen && <div className="desktop-phone"><PhoneWidget onClose={() => setIsPhoneOpen(false)} /></div>}
      <MissionCasebookOverlay open={isCasebookOpen} onClose={() => setIsCasebookOpen(false)} />
      <AppLauncherModal isOpen={isLauncherOpen} onClose={() => setIsLauncherOpen(false)} editing={editing} onToggleEditing={() => { setIsLauncherOpen(false); toggleEditing(); }} />
      <DesktopTaskbar onOpenLauncher={() => setIsLauncherOpen(true)} isLauncherOpen={isLauncherOpen} editing={editing} onToggleEditing={toggleEditing} collapsed={isTaskbarCollapsed} onCollapsedChange={setIsTaskbarCollapsed} />
      <ToastViewport />
    </main></DesktopMusicProvider>
  );
}
