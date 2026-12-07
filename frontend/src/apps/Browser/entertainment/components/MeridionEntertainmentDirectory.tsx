import { useEffect, useState, useMemo } from 'react';
import { Award, Calendar, Music2, Search, ShieldCheck, Trophy, Users } from 'lucide-react';
import { getEntertainmentFramework } from '../../../../integration/entertainmentApi';
import { useOSStore } from '../../../../store/useOSStore';

type DirectoryTab = 'celebrities' | 'professionals' | 'organizations' | 'calendar' | 'collectives';

interface MeridionEntertainmentDirectoryProps {
  initialTab?: DirectoryTab;
  sectorFilter?: string;
}

export function MeridionEntertainmentDirectory({
  initialTab = 'celebrities',
  sectorFilter = '',
}: MeridionEntertainmentDirectoryProps) {
  const runId = useOSStore((s) => s.gameplay.livingWorldLink?.runId || 'seed');
  const [tab, setTab] = useState<DirectoryTab>(initialTab);
  const [search, setSearch] = useState('');
  const [realmFilter, setRealmFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<Awaited<ReturnType<typeof getEntertainmentFramework>> | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);
    void getEntertainmentFramework(runId)
      .then((res) => {
        if (alive) setPayload(res);
      })
      .catch((err) => {
        if (alive) setError(err?.message || 'Unable to reach Living World Entertainment directory.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [runId]);

  const lifestyleMap = useMemo(() => {
    const map = new Map<string, { interests: string; lifestyle: string; primaryMotivation: string }>();
    for (const ls of payload?.lifestyles ?? []) {
      map.set(ls.CharacterName.toLowerCase(), {
        interests: ls.Interests,
        lifestyle: ls.Lifestyle,
        primaryMotivation: ls.PrimaryMotivation,
      });
    }
    return map;
  }, [payload]);

  const q = search.trim().toLowerCase();

  const filteredCelebrities = useMemo(() => {
    return (payload?.celebrities ?? []).filter((c) => {
      if (sectorFilter && !c.GenresJson.toLowerCase().includes(sectorFilter.toLowerCase()) && !c.DisciplinesJson.toLowerCase().includes(sectorFilter.toLowerCase())) {
        return false;
      }
      if (!q) return true;
      return (
        c.StageName.toLowerCase().includes(q) ||
        c.Bio.toLowerCase().includes(q) ||
        c.GenresJson.toLowerCase().includes(q)
      );
    });
  }, [payload, q, sectorFilter]);

  const filteredPros = useMemo(() => {
    return (payload?.professionals ?? []).filter((p) => {
      if (!q) return true;
      return (
        p.Name.toLowerCase().includes(q) ||
        p.RoleTitle.toLowerCase().includes(q) ||
        p.CareerFamily.toLowerCase().includes(q) ||
        p.DataJson.toLowerCase().includes(q)
      );
    });
  }, [payload, q]);

  const filteredOrgs = useMemo(() => {
    return (payload?.organizations ?? []).filter((o) => {
      if (realmFilter && o.Realm !== realmFilter) return false;
      if (!q) return true;
      return (
        o.Name.toLowerCase().includes(q) ||
        o.Kind.toLowerCase().includes(q) ||
        o.Sector.toLowerCase().includes(q) ||
        o.Tagline.toLowerCase().includes(q)
      );
    });
  }, [payload, q, realmFilter]);

  return (
    <section
      aria-label="Meridion Entertainment Framework Directory"
      style={{
        background: 'var(--site-surface, #ffffff)',
        border: '1px solid var(--site-border, #d8d5e5)',
        borderRadius: '0.65rem',
        padding: '1rem',
        marginTop: '1rem',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', borderBottom: '1px solid var(--site-border, #d8d5e5)', paddingBottom: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Trophy size={16} />
            <span>Meridion Entertainment, Sports &amp; Cultural Directory</span>
          </h2>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: 'var(--site-muted, #5c5874)' }}>
            {payload
              ? `${payload.celebrities.length} Celebrities · ${payload.professionals.length} Industry Professionals · ${payload.organizations.length} Organizations & Sports Clubs · ${payload.calendarEvents.length} Calendar Events`
              : 'Connecting to Living World Entertainment database…'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
          {[
            { id: 'celebrities', label: 'Celebrities', icon: Award },
            { id: 'professionals', label: 'Industry Pros', icon: Users },
            { id: 'organizations', label: 'Orgs & 8GAME Clubs', icon: ShieldCheck },
            { id: 'calendar', label: 'Calendar & 8GAME', icon: Calendar },
            { id: 'collectives', label: 'Bands & Circles', icon: Music2 },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as DirectoryTab)}
                style={{
                  padding: '0.38rem 0.7rem',
                  borderRadius: '0.35rem',
                  fontSize: '0.76rem',
                  fontWeight: active ? 700 : 500,
                  border: '1px solid var(--site-border, #cfcddb)',
                  background: active ? 'var(--site-accent, #4f4d6d)' : 'transparent',
                  color: active ? '#ffffff' : 'inherit',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                  cursor: 'pointer',
                }}
              >
                <Icon size={13} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter Bar */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.75rem', marginBottom: '0.75rem' }}>
        <div style={{ position: 'relative', flex: '1 1 220px' }}>
          <Search size={14} style={{ position: 'absolute', left: '0.6rem', top: '50%', transform: 'translateY(-50%)', opacity: 0.6 }} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by name, sector, club, studio, or keyword..."
            style={{
              width: '100%',
              padding: '0.42rem 0.6rem 0.42rem 1.9rem',
              fontSize: '0.8rem',
              borderRadius: '0.35rem',
              border: '1px solid var(--site-border, #cfcddb)',
              background: 'var(--site-bg, #f8f7fb)',
              color: 'inherit',
            }}
          />
        </div>
        {tab === 'organizations' && (
          <select
            value={realmFilter}
            onChange={(e) => setRealmFilter(e.target.value)}
            style={{
              padding: '0.4rem 0.6rem',
              fontSize: '0.78rem',
              borderRadius: '0.35rem',
              border: '1px solid var(--site-border, #cfcddb)',
              background: 'var(--site-bg, #f8f7fb)',
              color: 'inherit',
            }}
          >
            <option value="">All Realms</option>
            {['Orynvell', 'Fross', 'Lumia', 'Marlowe', 'Brisland', 'Kaji', 'Nephele', 'Ve’Raylia', 'Pan-Meridion'].map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        )}
      </div>

      {loading && <p style={{ fontSize: '0.82rem', color: 'var(--site-muted)' }}>Loading directory from SQLite…</p>}
      {error && <p style={{ fontSize: '0.82rem', color: '#b91c1c' }}>{error}</p>}

      {!loading && !error && payload && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.65rem' }}>
          {tab === 'celebrities' &&
            filteredCelebrities.map((c) => {
              const ls = lifestyleMap.get(c.StageName.toLowerCase());
              return (
                <article
                  key={c.ArtistId}
                  style={{
                    border: '1px solid var(--site-border, #d8d5e5)',
                    borderRadius: '0.45rem',
                    padding: '0.75rem',
                    background: 'var(--site-bg, #faf9fd)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.3rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.4rem' }}>
                    <strong style={{ fontSize: '0.88rem' }}>{c.StageName}</strong>
                    <span style={{ fontSize: '0.7rem', padding: '0.1rem 0.4rem', borderRadius: '0.25rem', border: '1px solid var(--site-border)' }}>
                      {c.Tier}
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: '0.77rem', lineHeight: 1.45, opacity: 0.9 }}>{c.Bio}</p>
                  {ls && (
                    <div style={{ fontSize: '0.72rem', color: 'var(--site-muted)', borderTop: '1px solid var(--site-border)', paddingTop: '0.3rem', marginTop: '0.15rem' }}>
                      <div><strong>Interests:</strong> {ls.interests}</div>
                      <div><strong>Motivation:</strong> {ls.primaryMotivation}</div>
                    </div>
                  )}
                </article>
              );
            })}

          {tab === 'professionals' &&
            filteredPros.map((p) => {
              let meta: Record<string, any> = {};
              try { meta = JSON.parse(p.DataJson || '{}'); } catch { meta = {}; }
              const ls = lifestyleMap.get(p.Name.toLowerCase());
              return (
                <article
                  key={p.StaffId}
                  style={{
                    border: '1px solid var(--site-border, #d8d5e5)',
                    borderRadius: '0.45rem',
                    padding: '0.75rem',
                    background: 'var(--site-bg, #faf9fd)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.25rem',
                  }}
                >
                  <strong style={{ fontSize: '0.86rem' }}>{p.Name}</strong>
                  <div style={{ fontSize: '0.75rem', fontWeight: 600 }}>
                    {p.RoleTitle} {meta.organizationName ? `· ${meta.organizationName}` : ''}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--site-muted)' }}>
                    {meta.originRealm || 'Meridion'} · {meta.speciesLabel || 'Humanoid (pending)'}
                  </div>
                  {meta.personality && <div style={{ fontSize: '0.74rem' }}>{meta.personality}</div>}
                  {ls && (
                    <div style={{ fontSize: '0.71rem', color: 'var(--site-muted)', borderTop: '1px solid var(--site-border)', paddingTop: '0.25rem' }}>
                      Motivation: {ls.primaryMotivation}
                    </div>
                  )}
                </article>
              );
            })}

          {tab === 'organizations' &&
            filteredOrgs.map((o) => (
              <article
                key={o.OrganizationId}
                style={{
                  border: '1px solid var(--site-border, #d8d5e5)',
                  borderRadius: '0.45rem',
                  padding: '0.75rem',
                  background: 'var(--site-bg, #faf9fd)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.25rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
                  <strong style={{ fontSize: '0.86rem' }}>{o.Name}</strong>
                  <span style={{ fontSize: '0.68rem', opacity: 0.75 }}>{o.Realm}</span>
                </div>
                <div style={{ fontSize: '0.73rem', fontWeight: 600 }}>{o.Kind} · {o.Sector}</div>
                <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>{o.Tagline}</div>
              </article>
            ))}

          {tab === 'calendar' &&
            payload.calendarEvents.map((ev) => (
              <article
                key={ev.EventId}
                style={{
                  border: '1px solid var(--site-border, #d8d5e5)',
                  borderRadius: '0.45rem',
                  padding: '0.75rem',
                  background: 'var(--site-bg, #faf9fd)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.3rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.4rem' }}>
                  <strong style={{ fontSize: '0.88rem' }}>{ev.Name}</strong>
                  {ev.CommercialBrand && (
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.1rem 0.4rem', borderRadius: '0.25rem', background: 'var(--site-accent, #4f4d6d)', color: '#fff' }}>
                      {ev.CommercialBrand}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.72rem', fontWeight: 600 }}>Frequency: {ev.Frequency}</div>
                <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>{ev.FunctionSummary}</div>
              </article>
            ))}

          {tab === 'collectives' &&
            payload.groups.map((g) => (
              <article
                key={g.GroupId}
                style={{
                  border: '1px solid var(--site-border, #d8d5e5)',
                  borderRadius: '0.45rem',
                  padding: '0.75rem',
                  background: 'var(--site-bg, #faf9fd)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.25rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
                  <strong style={{ fontSize: '0.86rem' }}>{g.Name}</strong>
                  <span style={{ fontSize: '0.68rem', textTransform: 'uppercase', opacity: 0.75 }}>
                    {g.GroupKind.replace('_', ' ')}
                  </span>
                </div>
                <div style={{ fontSize: '0.73rem', fontWeight: 600 }}>{g.Affiliation}</div>
                <div style={{ fontSize: '0.75rem', opacity: 0.9 }}>{g.Description}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--site-muted)', borderTop: '1px solid var(--site-border)', paddingTop: '0.25rem' }}>
                  Members: {g.members.join(' · ')}
                </div>
              </article>
            ))}
        </div>
      )}
    </section>
  );
}
