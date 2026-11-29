import React, { useEffect, useState } from 'react';
import LocalCredentials from './LocalCredentials';
import { Check, ChevronRight, HardDrive, Image as ImageIcon, Info, Palette, Settings2, Volume2, UserRound } from 'lucide-react';
import { useOSStore } from '../store/useOSStore';
import { useSystemStore } from '../store/useSystemStore';
import { SoundFX } from '../utils/audio';
import PurpleWallpaper from '../components/desktop/PurpleWallpaper';
import wallpapers from '../data/wallpapers.json';
import WorldSaveSettings from './WorldSaveSettings';
import '../styles/apps/Settings.css';
import { DESKTOP_THEMES, desktopThemeStyle } from '../store/desktopThemes';
import { ASSETS, type AssetCategory } from '../data/designAssets';
import maiSpeech, { type MaiSpeechState } from '../services/maiSpeechService';

const CharacterProfileEditor = React.lazy(() => import('./CharacterProfileEditor'));
const MaiVoiceLab = React.lazy(() => import('../components/ui/MaiVoiceLab'));

const sections = [
  { id: 'character', title: 'My Character', detail: 'Your story & personal profile', icon: UserRound },
  { id: 'appearance', title: 'Appearance', detail: 'Make it your space', icon: Palette },
  { id: 'sound', title: 'Sound', detail: 'System audio', icon: Volume2 },
  { id: 'save', title: 'Save & sync', detail: 'Progress & recovery', icon: HardDrive },
  { id: 'credentials', title: 'Creator tools', detail: 'World editing & maintenance', icon: Settings2 },
  { id: 'assets', title: 'Design assets', detail: 'Icon & ornament library', icon: ImageIcon },
  { id: 'about', title: 'About', detail: 'Your Miraverse system', icon: Info },
] as const;


export default function SettingsApp() {
  const [selected, setSelected] = useState<typeof sections[number]['id']>('appearance');
  const request = useOSStore(state => state.workspaceRequests.settings);
  useEffect(() => {
    if (!request) return;
    const target = sections.find(section => section.id === request.section);
    if (target) setSelected(target.id);
    useOSStore.getState().consumeWorkspaceRequest('settings', request.revision);
  }, [request]);
  const [assetCategory, setAssetCategory] = useState<'all' | AssetCategory>('all');
  const [maiSpeechState, setMaiSpeechState] = useState<MaiSpeechState>(() => maiSpeech.getState());
  useEffect(() => maiSpeech.subscribe(setMaiSpeechState), []);
  const wallpaper = useOSStore(state => state.wallpaper);
  const setWallpaper = useOSStore(state => state.setWallpaper);
  const themeId = useOSStore(state => state.desktopPreferences.themeId);
  const setDesktopTheme = useOSStore(state => state.setDesktopTheme);
  const soundEnabled = useSystemStore(state => state.soundEnabled);
  const setSoundEnabled = useSystemStore(state => state.setSoundEnabled);
  const interfacePreferences = useSystemStore(state => state.interfacePreferences);
  const setInterfacePreferences = useSystemStore(state => state.setInterfacePreferences);
  const section = sections.find(item => item.id === selected)!;
  const selectedWallpaper = wallpapers.find(item => item.url === wallpaper);
  const filteredAssets = ASSETS.filter(asset => assetCategory === 'all' || asset.category === assetCategory);
  return <div className="settings-app">
    <div className="settings-layout">
      <aside className="settings-sidebar">
        <header className="settings-brand"><span><Settings2 size={21} aria-hidden="true" /></span><div><h1>Settings</h1><p>A little more you.</p></div></header>
        <nav aria-label="Settings sections">{sections.map(({ id, title, detail, icon: Icon }) => <button key={id} data-section={id} aria-current={selected === id ? 'page' : undefined} onClick={() => setSelected(id)} aria-controls="settings-content"><Icon size={18} aria-hidden="true" /><span><strong>{title}</strong><small>{detail}</small></span><ChevronRight size={14} aria-hidden="true" /></button>)}</nav>
        <footer><span className="settings-orbit-dot" />MIRAVERSE OS x<span>Personal system preferences</span></footer>
      </aside>
      <main key={selected} className="settings-content" id="settings-content" aria-labelledby="settings-section-title">
        <header className="settings-page-heading"><p>SYSTEM / {section.title.toUpperCase()}</p><h2 id="settings-section-title">{section.title}</h2><span>{selected === 'character' ? 'Your character, in your own words.' : selected === 'credentials' ? 'World editing alongside your personal life.' : selected === 'appearance' ? 'A familiar space, with your own point of view.' : selected === 'sound' ? 'Choose how your desktop sounds.' : selected === 'save' ? 'Keep your world ready for the next visit.' : selected === 'assets' ? 'The shipped icon, ornament and brand library.' : 'One desktop. A connected world.'}</span></header>
        {selected === 'character' && <React.Suspense fallback={<p role="status">Opening your character profile…</p>}><CharacterProfileEditor /></React.Suspense>}
        {selected === 'appearance' && <>
          <section className="settings-group mira-interface-settings" aria-labelledby="interface-preferences-heading">
            <h3 id="interface-preferences-heading">Interface, reading &amp; comfort</h3>
            <div className="settings-preference-row"><div><label htmlFor="mira-appearance">System appearance</label><p>Shared windows and controls follow this choice. Apps keep their own identities.</p></div><select id="mira-appearance" value={interfacePreferences.appearance} onChange={event => setInterfacePreferences({ appearance: event.target.value as 'light' | 'dark' | 'system' })}><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></div>
            <div className="settings-preference-row"><div><label htmlFor="mira-density">Interface density</label><p>Adjust shared spacing without shrinking text.</p></div><select id="mira-density" value={interfacePreferences.density} onChange={event => setInterfacePreferences({ density: event.target.value as 'compact' | 'comfortable' })}><option value="compact">Compact</option><option value="comfortable">Comfortable</option></select></div>
            <div className="settings-preference-row"><div><label htmlFor="mira-text-scale">Text size</label><p>Scale readable text across windows and apps for visual comfort.</p></div><select id="mira-text-scale" value={interfacePreferences.textScale} onChange={event => setInterfacePreferences({ textScale: event.target.value as 'small' | 'default' | 'large' | 'xlarge' })}><option value="small">Compact (92%)</option><option value="default">Standard (100%)</option><option value="large">Large (112%)</option><option value="xlarge">Extra Large (124%)</option></select></div>
            <div className="settings-preference-row"><div><label htmlFor="mira-reduced-motion">Motion &amp; animations</label><p>Reduce window transitions and ambient motion across the desktop.</p></div><select id="mira-reduced-motion" value={interfacePreferences.reducedMotion} onChange={event => setInterfacePreferences({ reducedMotion: event.target.value as 'system' | 'reduce' | 'full' })}><option value="system">Match system</option><option value="reduce">Reduce motion</option><option value="full">Full motion</option></select></div>
            <div className="settings-preference-row"><div><label htmlFor="mira-transparency">Surface transparency</label><p>Lower backdrop blur or switch to solid panels for higher contrast.</p></div><select id="mira-transparency" value={interfacePreferences.transparency} onChange={event => setInterfacePreferences({ transparency: event.target.value as 'full' | 'reduced' | 'solid' })}><option value="full">Full glass</option><option value="reduced">Reduced blur</option><option value="solid">Solid surfaces</option></select></div>
            <div className="settings-preference-row"><div><label htmlFor="mira-notifications">Notifications &amp; alerts</label><p>Choose which desktop banners and incoming dispatches interrupt you.</p></div><select id="mira-notifications" value={interfacePreferences.notifications} onChange={event => setInterfacePreferences({ notifications: event.target.value as 'all' | 'important' | 'quiet' })}><option value="all">All notifications</option><option value="important">Important only</option><option value="quiet">Quiet mode</option></select></div>
            <p className="mira-reading-preview">Body text uses Times New Roman, with Times and Georgia as fallbacks. Controls use a clear sans-serif font; technical records retain monospaced text.</p>
          </section>
          <div className="settings-section-heading"><div><h3>Color collection</h3><p>A palette for your desktop, windows, and workspace.</p></div></div>
          <div className="settings-theme-collection" role="group" aria-label="Desktop color theme">{DESKTOP_THEMES.map(theme => <button key={theme.id} className="settings-theme-option" style={desktopThemeStyle(theme.id) as React.CSSProperties} aria-pressed={themeId === theme.id} onClick={() => setDesktopTheme(theme.id)}>
            <span className="settings-theme-art"><span/>{themeId === theme.id && <Check size={16} aria-hidden="true"/>}</span>
            <span className="settings-theme-palette">{theme.colors.map(color => <i key={color} style={{ background: color }}/>)}</span>
            <strong>{theme.name}</strong><small>{theme.detail}</small>
          </button>)}</div>
          <div className="settings-desktop-preview" aria-label={`Current wallpaper: ${selectedWallpaper?.name || 'Custom wallpaper'}`}>
            {wallpaper ? <div className="settings-wallpaper-image" style={{ backgroundImage: `url(${JSON.stringify(wallpaper)})` }} /> : <PurpleWallpaper animated={false} />}
            <div className="settings-preview-bar"><span>MIRAVERSE OS x</span><span>Aureline</span></div><div className="settings-preview-dock"><span /><span /><span /><span /></div>
          </div>
          <div className="settings-section-heading"><div><h3>Desktop wallpaper</h3><p>{selectedWallpaper?.name || 'Your custom wallpaper'} · Changes apply automatically</p></div>{wallpaper && <button className="settings-text-button" onClick={() => setWallpaper('')}>Reset to default</button>}</div>
          <div className="settings-wallpapers" role="group" aria-label="Desktop wallpaper">{wallpapers.map(item => <button key={item.name} className="settings-wallpaper-option" aria-pressed={wallpaper === item.url} onClick={() => setWallpaper(item.url)}>
            <span className="settings-wallpaper-swatch">{item.url ? <span className="settings-wallpaper-image" style={{ backgroundImage: `url(${JSON.stringify(item.url)})` }} /> : <PurpleWallpaper animated={false} />}{wallpaper === item.url && <span className="settings-wallpaper-check"><Check size={14} aria-hidden="true" /></span>}</span>
            <strong>{item.name}</strong><small>{item.detail}</small>
          </button>)}</div>
          <p className="settings-footnote">The default and Aureline wallpapers are available offline. Other photo wallpapers need an internet connection. Desktop animation follows your device’s reduced-motion preference.</p>
        </>}
        {selected === 'sound' && <section className="settings-group" aria-labelledby="settings-audio-heading"><h3 id="settings-audio-heading">Desktop audio &amp; mix</h3>
          <div className="settings-preference-row"><div><strong id="settings-sound-label">System sounds</strong><p id="settings-sound-help">Master audio switch. This is the same control as the taskbar speaker.</p></div><button className="settings-switch" role="switch" aria-labelledby="settings-sound-label" aria-describedby="settings-sound-help" aria-checked={soundEnabled} onClick={() => setSoundEnabled(!soundEnabled)}><span /></button></div>
          <div className="settings-preference-row"><div><label htmlFor="mira-music-vol">Music &amp; ambience volume ({interfacePreferences.musicVolume}%)</label><p>Background pads, radio, and ambient soundscapes.</p></div><input id="mira-music-vol" type="range" min={0} max={100} value={interfacePreferences.musicVolume} disabled={!soundEnabled} onChange={e => setInterfacePreferences({ musicVolume: Number(e.target.value) })} /></div>
          <div className="settings-preference-row"><div><label htmlFor="mira-effects-vol">Interface &amp; effects volume ({interfacePreferences.effectsVolume}%)</label><p>Clicks, window chimes, notifications, and feedback cues.</p></div><input id="mira-effects-vol" type="range" min={0} max={100} value={interfacePreferences.effectsVolume} disabled={!soundEnabled} onChange={e => setInterfacePreferences({ effectsVolume: Number(e.target.value) })} /></div>
          <div className="settings-preference-row"><div><strong>Listen to a preview</strong><p>Play a short interface effect at your current effects volume.</p></div><button className="settings-secondary-button" disabled={!soundEnabled || interfacePreferences.effectsVolume === 0} onClick={() => SoundFX.playSnap()}><Volume2 size={16} aria-hidden="true" />Play effect</button></div>
          <div className="settings-preference-row"><div><strong id="mai-voice-label">MAI local voice synthesis</strong><p>Spoken responses using prerecorded MAI lines and local Chatterbox TTS (Futuristic AI filter).</p></div><button className="settings-switch" role="switch" aria-labelledby="mai-voice-label" aria-checked={maiSpeechState.enabled} onClick={() => maiSpeech.setEnabled(!maiSpeechState.enabled)}><span /></button></div>
          <div className="settings-preference-row"><div><label htmlFor="mai-voice-vol">MAI voice volume ({Math.round(maiSpeechState.volume * 100)}%)</label><p>Independent volume control for MAI speech playback.</p></div><input id="mai-voice-vol" type="range" min={0} max={100} value={Math.round(maiSpeechState.volume * 100)} disabled={!maiSpeechState.enabled} onChange={e => maiSpeech.setVolume(Number(e.target.value) / 100)} /></div>
        </section>}
        {selected === 'save' && <WorldSaveSettings />}
        {selected === 'credentials' && <>
          <LocalCredentials />
          <div style={{ marginTop: 20 }}>
            <React.Suspense fallback={<p role="status">Loading MAI Voice Lab…</p>}>
              <MaiVoiceLab />
            </React.Suspense>
          </div>
        </>}
        {selected === 'assets' && <>
          <div className="settings-section-heading"><div><h3>Shipped visual assets</h3><p>App icons, ornaments, brand marks and wallpapers wired into the system.</p></div></div>
          <div className="settings-asset-filters" role="group" aria-label="Filter design assets">
            {(['all', 'icon', 'ornament', 'brand', 'wallpaper', 'image'] as const).map(category => (
              <button
                key={category}
                type="button"
                aria-pressed={assetCategory === category}
                onClick={() => setAssetCategory(category)}
              >{category === 'all' ? 'All' : category[0].toUpperCase() + category.slice(1)}</button>
            ))}
          </div>
          <div className="settings-assets-grid">
            {filteredAssets.map(asset => <figure key={asset.key} className="settings-asset">
              <img src={asset.src} alt="" loading="lazy" />
              <figcaption><strong>{asset.label}</strong><small>{asset.category}</small></figcaption>
            </figure>)}
          </div>
          <p className="settings-footnote">These files live in <span className="font-mono">frontend/public</span> and are served at the site root. App ids resolve through <span className="font-mono">designAssets.ts</span>.</p>
        </>}
        {selected === 'about' && <><div className="settings-about-mark"><Settings2 size={28} aria-hidden="true" /><div><h3>MiraverseOSx</h3><p>Your desktop in Aureline</p></div></div><section className="settings-group" aria-label="System information"><dl className="settings-details"><div><dt>World</dt><dd>Aureline</dd></div><div><dt>Experience</dt><dd>Local single-player</dd></div><div><dt>Storage</dt><dd>Local database with device fallback</dd></div><div><dt>Appearance</dt><dd>Neutral surfaces with purposeful accents</dd></div></dl></section><p className="settings-footnote">Your apps share one world. Manage database saves and recovery in <button className="settings-inline-link" onClick={() => setSelected('save')}>Save & sync</button>.</p></>}
      </main>
    </div>
  </div>;
}
