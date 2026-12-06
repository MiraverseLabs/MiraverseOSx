export interface RealmMapDescriptor {
  realmCode: string;
  realmName: string;
  mapImageUrl: string;
  guardName: string;
  capitalHub: string;
  defaultCoords: { xPct: number; yPct: number };
}

export interface OperationalMarker {
  id: string;
  kind: 'incident' | 'unit' | 'advisory';
  realmCode: string;
  xPct: number;
  yPct: number;
  label: string;
  detail: string;
  severity: 'routine' | 'priority' | 'high' | 'critical' | 'panic';
}

export const MERIDION_REALMS: RealmMapDescriptor[] = [
  {
    realmCode: 'OR',
    realmName: 'Orynvell',
    mapImageUrl: '/media/maps/orynvell.jpg',
    guardName: 'Orynvell Sovereign Guard',
    capitalHub: 'DGA HQ-04 · Meridian Core',
    defaultCoords: { xPct: 50, yPct: 48 },
  },
  {
    realmCode: 'FR',
    realmName: 'Fross',
    mapImageUrl: '/media/maps/fross.jpg',
    guardName: 'Fross Hearthguard',
    capitalHub: 'Northwake Citadel',
    defaultCoords: { xPct: 44, yPct: 36 },
  },
  {
    realmCode: 'LU',
    realmName: 'Lumia',
    mapImageUrl: '/media/maps/lumia.jpg',
    guardName: 'Lumia Radiant Guard',
    capitalHub: 'Rhyna Sanctuary',
    defaultCoords: { xPct: 58, yPct: 44 },
  },
  {
    realmCode: 'MA',
    realmName: 'Marlowe',
    mapImageUrl: '/media/maps/marlowe.jpg',
    guardName: 'Marlowe Tideguard',
    capitalHub: 'Marlowe Harbor',
    defaultCoords: { xPct: 38, yPct: 62 },
  },
  {
    realmCode: 'BR',
    realmName: 'Brisland',
    mapImageUrl: '/media/maps/brisland.jpg',
    guardName: 'Brisland Warden Guard',
    capitalHub: 'Brisland Central',
    defaultCoords: { xPct: 52, yPct: 56 },
  },
  {
    realmCode: 'KA',
    realmName: 'Kaji',
    mapImageUrl: '/media/maps/kaji.jpg',
    guardName: 'Kaji Azure Guard',
    capitalHub: 'Kaji Trade Basin',
    defaultCoords: { xPct: 64, yPct: 52 },
  },
  {
    realmCode: 'NE',
    realmName: 'Nephele',
    mapImageUrl: '/media/maps/nephele.jpg',
    guardName: 'Nephele Cloudguard',
    capitalHub: 'Nephele Skyreach',
    defaultCoords: { xPct: 47, yPct: 30 },
  },
  {
    realmCode: 'VR',
    realmName: "Ve'Raylia",
    mapImageUrl: '/media/maps/veraylia.jpg',
    guardName: "Ve'Raylia Crown Guard",
    capitalHub: "Ve'Raylia High Court",
    defaultCoords: { xPct: 55, yPct: 64 },
  },
];

function inferRealmCode(text: string): string {
  const lower = (text || '').toLowerCase();
  for (const r of MERIDION_REALMS) {
    if (lower.includes(r.realmName.toLowerCase())) return r.realmCode;
  }
  return 'OR';
}

function stableOffset(seed: string, axis: 'x' | 'y'): number {
  let h = axis === 'x' ? 17 : 53;
  for (let i = 0; i < seed.length; i += 1) {
    h = (h * 31 + seed.charCodeAt(i)) % 1000;
  }
  return ((h % 36) - 18); // -18..+17%
}

export function projectOperationalMarkers(input: {
  incidents: Array<{ id: string; location: string; description: string; priority: string; status: string }>;
  units: Array<{ id: string; callsign: string; agency: string; status: string; panic?: boolean }>;
  advisories?: Array<{ id: string; title: string; realm: string; priority: string }>;
}): OperationalMarker[] {
  const markers: OperationalMarker[] = [];

  for (const inc of input.incidents) {
    if (inc.status === 'closed') continue;
    const realmCode = inferRealmCode(`${inc.location} ${inc.description}`);
    const realm = MERIDION_REALMS.find((r) => r.realmCode === realmCode) || MERIDION_REALMS[0];
    const sev =
      inc.priority === 'Critical'
        ? 'critical'
        : inc.priority === 'High'
        ? 'high'
        : inc.priority === 'Priority'
        ? 'priority'
        : 'routine';
    markers.push({
      id: `inc:${inc.id}`,
      kind: 'incident',
      realmCode,
      xPct: Math.max(12, Math.min(88, realm.defaultCoords.xPct + stableOffset(inc.id, 'x'))),
      yPct: Math.max(14, Math.min(86, realm.defaultCoords.yPct + stableOffset(inc.id, 'y'))),
      label: inc.location || inc.id,
      detail: `${inc.priority} · ${inc.description}`,
      severity: sev,
    });
  }

  for (const unit of input.units) {
    if (unit.status === 'off_duty') continue;
    const realm = MERIDION_REALMS[0];
    markers.push({
      id: `unit:${unit.id}`,
      kind: 'unit',
      realmCode: 'OR',
      xPct: Math.max(12, Math.min(88, realm.defaultCoords.xPct + stableOffset(unit.callsign, 'x'))),
      yPct: Math.max(14, Math.min(86, realm.defaultCoords.yPct + stableOffset(unit.callsign, 'y'))),
      label: unit.callsign,
      detail: `${unit.agency} · ${unit.status}${unit.panic ? ' · PANIC ALERT' : ''}`,
      severity: unit.panic ? 'panic' : 'routine',
    });
  }

  for (const adv of input.advisories || []) {
    const realmCode = inferRealmCode(adv.realm);
    const realm = MERIDION_REALMS.find((r) => r.realmCode === realmCode) || MERIDION_REALMS[0];
    markers.push({
      id: `adv:${adv.id}`,
      kind: 'advisory',
      realmCode,
      xPct: Math.max(14, Math.min(86, realm.defaultCoords.xPct + stableOffset(adv.id, 'x'))),
      yPct: Math.max(14, Math.min(86, realm.defaultCoords.yPct + stableOffset(adv.id, 'y'))),
      label: adv.title,
      detail: `World Monitor · ${adv.realm}`,
      severity: adv.priority === 'High' ? 'high' : 'priority',
    });
  }

  return markers;
}
