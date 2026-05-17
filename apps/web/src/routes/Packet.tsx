import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { buildStatusPacket } from '@72saat/domain';
import {
  HouseholdStatusPacket,
  type Contactability,
  type HazardFlag,
  type LocationState,
  type ShareScope,
  type SupplyLevel,
} from '@72saat/contracts';
import { useLanguage } from '../components/LanguageProvider';
import {
  getHouseholdProfile,
  listPackets,
  savePacket,
  type StoredHouseholdProfile,
  type StoredStatusPacket,
} from '../data/indexeddb';

const LOCATION_STATES: LocationState[] = ['at_home', 'outside', 'assembly', 'unknown'];
const HAZARD_FLAGS: HazardFlag[] = ['gas', 'fire', 'blocked_exit', 'debris', 'water_issue'];
const SUPPLY_LEVELS: SupplyLevel[] = ['ok', 'low', 'critical', 'none'];
const CONTACTABILITY: Contactability[] = ['phone', 'sms', 'nearby_share', 'none'];
const SHARE_SCOPES: ShareScope[] = ['coordinator', 'family', 'official', 'public_redacted'];

function qrPayload(packet: HouseholdStatusPacket): string {
  // Compact for QR: drop attachments, notes beyond 120 chars.
  return JSON.stringify({
    v: packet.version,
    c: packet.household_code,
    d: packet.district,
    t: packet.timestamp_local,
    ls: packet.location_state,
    ps: packet.people_safe_count,
    pi: packet.people_injured_count,
    pm: packet.people_missing_count,
    hz: packet.hazard_flags,
    ss: packet.supply_status,
    nd: packet.immediate_needs.slice(0, 3),
    co: packet.contactability,
  });
}

export default function Packet(): JSX.Element {
  const { t } = useLanguage();
  const [profile, setProfile] = useState<StoredHouseholdProfile | null>(null);
  const [packets, setPackets] = useState<StoredStatusPacket[]>([]);

  // Form state
  const [locationState, setLocationState] = useState<LocationState>('at_home');
  const [peopleSafe, setPeopleSafe] = useState(0);
  const [peopleInjured, setPeopleInjured] = useState(0);
  const [peopleMissing, setPeopleMissing] = useState(0);
  const [hazards, setHazards] = useState<HazardFlag[]>([]);
  const [supply, setSupply] = useState({
    water: 'ok' as SupplyLevel,
    meds: 'ok' as SupplyLevel,
    power: 'ok' as SupplyLevel,
    food: 'ok' as SupplyLevel,
  });
  const [needs, setNeeds] = useState('');
  const [contactability, setContactability] = useState<Contactability>('phone');
  const [shareScope, setShareScope] = useState<ShareScope>('coordinator');
  const [notes, setNotes] = useState('');

  const [latestPacket, setLatestPacket] = useState<HouseholdStatusPacket | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [importText, setImportText] = useState('');
  const [importMsg, setImportMsg] = useState<string | null>(null);

  useEffect(() => {
    void getHouseholdProfile().then((p) => setProfile(p ?? null));
    void listPackets().then(setPackets);
  }, []);

  const canCreate = useMemo(() => !!profile && profile.household_code.length > 0, [profile]);

  const refresh = async (): Promise<void> => {
    setPackets(await listPackets());
  };

  const handleCreate = async (): Promise<void> => {
    if (!profile) return;
    const previousForCode = packets.filter((p) => p.household_code === profile.household_code);
    const version = previousForCode.length > 0
      ? Math.max(...previousForCode.map((p) => p.version)) + 1
      : 1;
    const packet = buildStatusPacket({
      profile,
      location_state: locationState,
      people_safe_count: peopleSafe,
      people_injured_count: peopleInjured,
      people_missing_count: peopleMissing,
      hazard_flags: hazards,
      supply_status: supply,
      immediate_needs: needs
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
      contactability,
      notes,
      share_scope: shareScope,
      version,
    });
    const parsed = HouseholdStatusPacket.safeParse(packet);
    if (!parsed.success) {
      console.warn('Packet validation', parsed.error.flatten());
    }
    await savePacket(packet);
    setLatestPacket(packet);
    try {
      const url = await QRCode.toDataURL(qrPayload(packet), { width: 256, margin: 1 });
      setQrDataUrl(url);
    } catch (err) {
      console.warn('qr failed', err);
      setQrDataUrl(null);
    }
    await refresh();
  };

  const exportJSON = (packet: HouseholdStatusPacket): void => {
    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `packet-${packet.household_code}-v${packet.version}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (): Promise<void> => {
    setImportMsg(null);
    try {
      const raw: unknown = JSON.parse(importText);
      const parsed = HouseholdStatusPacket.safeParse(raw);
      if (!parsed.success) {
        setImportMsg('Geçersiz paket. Zod doğrulaması başarısız.');
        return;
      }
      await savePacket(parsed.data);
      setImportMsg('İçe aktarıldı.');
      await refresh();
    } catch (err) {
      setImportMsg(`JSON hatası: ${(err as Error).message}`);
    }
  };

  const onFilePicked = async (file: File): Promise<void> => {
    const text = await file.text();
    setImportText(text);
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('packet.title')}</h1>

      {!canCreate && (
        <div className="rounded-lg bg-amber-900/40 border border-amber-500/40 p-3 text-sm">
          Hane profili eksik. Önce <a className="underline" href="#/prepare">Hazırlan</a>
          {' '}sekmesinden hane kodunu kaydedin.
        </div>
      )}

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">{t('packet.new')}</h2>

        <label className="block text-sm">
          <span className="text-white/80">Konum</span>
          <select
            value={locationState}
            onChange={(e) => setLocationState(e.target.value as LocationState)}
            className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
          >
            {LOCATION_STATES.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-3 gap-2">
          <label className="text-sm">
            <span className="text-white/80">Güvende</span>
            <input
              type="number"
              min={0}
              value={peopleSafe}
              onChange={(e) => setPeopleSafe(Number(e.target.value))}
              className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
            />
          </label>
          <label className="text-sm">
            <span className="text-white/80">Yaralı</span>
            <input
              type="number"
              min={0}
              value={peopleInjured}
              onChange={(e) => setPeopleInjured(Number(e.target.value))}
              className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
              data-testid="people-injured"
            />
          </label>
          <label className="text-sm">
            <span className="text-white/80">Kayıp</span>
            <input
              type="number"
              min={0}
              value={peopleMissing}
              onChange={(e) => setPeopleMissing(Number(e.target.value))}
              className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          {HAZARD_FLAGS.map((h) => (
            <button
              key={h}
              type="button"
              onClick={() =>
                setHazards((prev) => (prev.includes(h) ? prev.filter((x) => x !== h) : [...prev, h]))
              }
              className={`pill ${hazards.includes(h) ? 'bg-brand/80' : ''}`}
              data-testid={`packet-hazard-${h}`}
            >
              {h}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {(['water', 'meds', 'power', 'food'] as const).map((k) => (
            <label key={k} className="text-sm">
              <span className="text-white/80">{k}</span>
              <select
                value={supply[k]}
                onChange={(e) =>
                  setSupply((prev) => ({ ...prev, [k]: e.target.value as SupplyLevel }))
                }
                className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
              >
                {SUPPLY_LEVELS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>

        <label className="text-sm block">
          <span className="text-white/80">İhtiyaçlar (her satıra bir)</span>
          <textarea
            value={needs}
            onChange={(e) => setNeeds(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="text-sm">
            <span className="text-white/80">Ulaşılabilirlik</span>
            <select
              value={contactability}
              onChange={(e) => setContactability(e.target.value as Contactability)}
              className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
            >
              {CONTACTABILITY.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="text-white/80">Paylaşım kapsamı</span>
            <select
              value={shareScope}
              onChange={(e) => setShareScope(e.target.value as ShareScope)}
              className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
            >
              {SHARE_SCOPES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="text-sm block">
          <span className="text-white/80">Notlar</span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            maxLength={500}
            className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
          />
        </label>

        <button
          type="button"
          className="btn btn-primary"
          onClick={handleCreate}
          disabled={!canCreate}
          data-testid="create-packet"
        >
          {t('packet.new')}
        </button>
      </section>

      {latestPacket && (
        <section className="card space-y-3" data-testid="latest-packet">
          <h2 className="text-lg font-semibold">
            Paket v{latestPacket.version} — {latestPacket.household_code}
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => exportJSON(latestPacket)}
              data-testid="export-json"
            >
              {t('packet.export')}
            </button>
          </div>
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt="QR"
              data-testid="qr-img"
              className="rounded bg-white p-2 inline-block"
            />
          )}
          <pre className="text-xs bg-black/40 p-3 rounded overflow-x-auto">
            {JSON.stringify(latestPacket, null, 2)}
          </pre>
        </section>
      )}

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">{t('packet.import')}</h2>
        <input
          type="file"
          accept="application/json"
          aria-label="packet-file"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onFilePicked(f);
          }}
        />
        <textarea
          value={importText}
          onChange={(e) => setImportText(e.target.value)}
          rows={4}
          placeholder="JSON yapıştır"
          className="w-full rounded-md bg-black/30 border border-white/20 px-3 py-2 font-mono text-xs"
          data-testid="import-textarea"
        />
        <button type="button" className="btn" onClick={handleImport} data-testid="import-packet">
          {t('packet.import')}
        </button>
        {importMsg && <p className="text-sm text-white/80">{importMsg}</p>}
      </section>

      <section className="card space-y-2">
        <h2 className="text-lg font-semibold">{t('packet.history')}</h2>
        {packets.length === 0 ? (
          <p className="text-sm text-white/60">—</p>
        ) : (
          <ul className="space-y-2">
            {packets.map((p) => (
              <li key={p.packet_id} className="flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-sm">
                  v{p.version} · {p.household_code} · {p.timestamp_local}
                </span>
                <button type="button" className="btn btn-ghost text-xs" onClick={() => exportJSON(p)}>
                  JSON
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
