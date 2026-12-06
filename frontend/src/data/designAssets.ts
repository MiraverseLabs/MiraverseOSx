// Central map of the shipped visual assets to the apps that use them.
// Paths are public-root URLs (Vite serves frontend/public at /).

export type AssetCategory = 'icon' | 'ornament' | 'brand' | 'wallpaper' | 'image' | 'sound';

export interface AssetEntry {
  key: string;
  src: string;
  category: AssetCategory;
  label: string;
  tone?: string;
}

const EMBLEM = '/media/app-emblems';

export const APP_ICON_ASSETS: Record<string, string> = {
  world: `${EMBLEM}/world.svg`,
  livingWorld: `${EMBLEM}/world.svg`,
  songbird: `${EMBLEM}/songbird.svg`,
  dgaos: `${EMBLEM}/dgaos.svg`,
  meridionRegistry: `${EMBLEM}/meridionRegistry.svg`,
  documentStudio: `${EMBLEM}/documentStudio.svg`,
  creativeStudio: `${EMBLEM}/creativeStudio.svg`,
  passport: `${EMBLEM}/passport.svg`,
  housing: `${EMBLEM}/housing.svg`,
  jobs: `${EMBLEM}/jobs.svg`,
  comms: `${EMBLEM}/comms.svg`,
  finance: `${EMBLEM}/finance.svg`,
  browser: `${EMBLEM}/browser.svg`,
  process: `${EMBLEM}/process.svg`,
  vitals: `${EMBLEM}/vitals.svg`,
  campus: `${EMBLEM}/campus.svg`,
  study: `${EMBLEM}/study.svg`,
  spellforge: `${EMBLEM}/spellforge.svg`,
  fieldOperations: `${EMBLEM}/fieldOperations.svg`,
  maispace: `${EMBLEM}/maispace.svg`,
  mail: `${EMBLEM}/mail.svg`,
  post: `${EMBLEM}/post.svg`,
  files: `${EMBLEM}/files.svg`,
  lore: `${EMBLEM}/lore.svg`,
  terminal: `${EMBLEM}/terminal.svg`,
  settings: `${EMBLEM}/settings.svg`,
};

export const APP_ORNAMENTS: Record<string, string> = {
  documentStudio: '/media/ornaments/ornate-plaque.svg',
  creativeStudio: '/media/ornaments/floral-crest.svg',
  lore: '/media/ornaments/celestial-star.svg',
  passport: '/media/ornaments/botanical-corner.svg',
  maispace: '/media/ornaments/editorial-divider.svg',
};

export const BRAND_MARKS = {
  meridianMasthead: '/media/brands/meridian-masthead.svg',
  meridianMonogram: '/media/brands/meridian-monogram.svg',
  socialRegisterMasthead: '/media/brands/social-register-masthead.svg',
  socialRegisterMonogram: '/media/brands/social-register-monogram.svg',
  socialRegisterMastheadIllustrated: '/media/brands/social-register-masthead-illustrated.png',
  socialRegisterMonogramIllustrated: '/media/brands/social-register-monogram-illustrated.png',
  meridianMastheadIllustrated: '/media/brands/meridian-masthead-illustrated.png',
  meridianLaurelEmblem: '/media/brands/meridian-laurel-emblem.png',
  meridianShieldBadge: '/media/brands/meridian-shield-badge.png',
};

export function iconAssetFor(appId: string): string | undefined {
  return APP_ICON_ASSETS[appId];
}

export function ornamentFor(appId: string): string | undefined {
  return APP_ORNAMENTS[appId];
}

export const getAppIconAsset = iconAssetFor;
export const getAppOrnament = ornamentFor;
export function getBrandMark(key: keyof typeof BRAND_MARKS): string {
  return BRAND_MARKS[key];
}

export const WALLPAPER_ASSETS: AssetEntry[] = [
  { key: 'wallpaper-aureline-city', src: '/images/wallpapers/aureline-city-beneath-the-heavens.png', category: 'wallpaper', label: 'City beneath the heavens' },
  { key: 'wallpaper-angel-bay', src: '/images/wallpapers/aureline-across-angel-bay.png', category: 'wallpaper', label: 'Across Angel Bay' },
  { key: 'wallpaper-glassline', src: '/images/wallpapers/aureline-glassline-twilight.png', category: 'wallpaper', label: 'Glassline twilight' },
  { key: 'wallpaper-harbor-twin-moons', src: '/images/wallpapers/aureline-harbor-twin-moons.jpg', category: 'wallpaper', label: 'Aureline Harbor under Twin Moons' },
  { key: 'wallpaper-terraces-twin-moons', src: '/images/wallpapers/aureline-terraces-twin-moons.jpg', category: 'wallpaper', label: 'Aureline Terraces under Twin Moons' },
];

// Apps that intentionally keep a Lucide glyph (no shipped art yet).
export const NO_CUSTOM_ICON: string[] = [];

export const ASSETS: AssetEntry[] = [
  ...Object.entries(APP_ICON_ASSETS).map(([key, src]) => ({
    key,
    src,
    category: 'icon' as const,
    label: key,
  })),
  ...Object.entries(APP_ORNAMENTS).map(([key, src]) => ({
    key: `ornament-${key}`,
    src,
    category: 'ornament' as const,
    label: `${key} ornament`,
  })),
  ...Object.entries(BRAND_MARKS).map(([key, src]) => ({
    key: `brand-${key}`,
    src,
    category: 'brand' as const,
    label: key.replace(/([A-Z])/g, ' $1').trim(),
  })),
  ...WALLPAPER_ASSETS,
  { key: 'image-terminal-output', src: '/images/TerminalOutput.svg', category: 'image', label: 'Terminal output' },
  { key: 'image-comms-window', src: '/images/comms_window.svg', category: 'image', label: 'Comms window' },
  { key: 'image-id-card-back', src: '/images/back_id_card.svg', category: 'image', label: 'ID card back' },
];