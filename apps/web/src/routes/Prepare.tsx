import { useEffect, useState } from 'react';
import { HouseholdProfile, type VulnerabilityFlag } from '@72saat/contracts';
import { useLanguage } from '../components/LanguageProvider';
import {
  getHouseholdProfile,
  saveHouseholdProfile,
  type StoredHouseholdProfile,
} from '../data/indexeddb';

function randomUUID(): string {
  const cryptoObj = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID();
  return `xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx`.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const VULN_OPTIONS: VulnerabilityFlag[] = ['older_adult', 'baby', 'disability', 'meds', 'pet'];

function emptyProfile(language: 'tr' | 'en'): StoredHouseholdProfile {
  const now = new Date().toISOString();
  return {
    household_id: randomUUID(),
    household_code: '',
    created_at: now,
    updated_at: now,
    preferred_language: language,
    members: [],
    emergency_contacts: [],
    meeting_points: [],
    exit_routes: [],
    emergency_kit: [
      { item: 'Su (kişi başı 2 L x 3 gün)', category: 'water', present: false },
      { item: 'Konserve / hazır yiyecek (3 gün)', category: 'food', present: false },
      { item: 'İlaçlar (reçeteli + ağrı kesici)', category: 'meds', present: false },
      { item: 'El feneri + yedek pil', category: 'light', present: false },
      { item: 'Düdük, çakı, eldiven', category: 'tools', present: false },
      { item: 'Kimlik fotokopileri + nakit', category: 'documents', present: false },
    ],
  };
}

export default function Prepare(): JSX.Element {
  const { language, t } = useLanguage();
  const [profile, setProfile] = useState<StoredHouseholdProfile | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    getHouseholdProfile().then((existing) => {
      setProfile(existing ?? emptyProfile(language));
    });
  }, [language]);

  if (!profile) {
    return <p className="text-sm text-white/60">…</p>;
  }

  const update = (patch: Partial<StoredHouseholdProfile>): void => {
    setProfile((prev) =>
      prev ? { ...prev, ...patch, updated_at: new Date().toISOString() } : prev,
    );
    setSaved(false);
  };

  const addMember = (): void => {
    update({
      members: [
        ...profile.members,
        {
          member_id: randomUUID(),
          display_name: '',
          vulnerability_flags: [],
        },
      ],
    });
  };

  const updateMember = (idx: number, patch: Partial<StoredHouseholdProfile['members'][number]>): void => {
    const copy = [...profile.members];
    const current = copy[idx];
    if (!current) return;
    copy[idx] = { ...current, ...patch };
    update({ members: copy });
  };

  const removeMember = (idx: number): void => {
    const copy = [...profile.members];
    copy.splice(idx, 1);
    update({ members: copy });
  };

  const toggleMemberVuln = (idx: number, flag: VulnerabilityFlag): void => {
    const current = profile.members[idx];
    if (!current) return;
    const flags = new Set(current.vulnerability_flags);
    if (flags.has(flag)) flags.delete(flag);
    else flags.add(flag);
    updateMember(idx, { vulnerability_flags: Array.from(flags) });
  };

  const addContact = (): void => {
    update({
      emergency_contacts: [
        ...profile.emergency_contacts,
        { name: '', relationship: '', out_of_area: false },
      ],
    });
  };

  const updateContact = (
    idx: number,
    patch: Partial<StoredHouseholdProfile['emergency_contacts'][number]>,
  ): void => {
    const copy = [...profile.emergency_contacts];
    const current = copy[idx];
    if (!current) return;
    copy[idx] = { ...current, ...patch };
    update({ emergency_contacts: copy });
  };

  const removeContact = (idx: number): void => {
    const copy = [...profile.emergency_contacts];
    copy.splice(idx, 1);
    update({ emergency_contacts: copy });
  };

  const addMeetingPoint = (): void => {
    update({
      meeting_points: [...profile.meeting_points, { label: '', description: '' }],
    });
  };

  const updateKit = (idx: number, present: boolean): void => {
    const copy = [...profile.emergency_kit];
    const current = copy[idx];
    if (!current) return;
    copy[idx] = { ...current, present };
    update({ emergency_kit: copy });
  };

  const handleSave = async (): Promise<void> => {
    const ready: StoredHouseholdProfile = {
      ...profile,
      preferred_language: language,
      household_code: profile.household_code || profile.household_id.slice(0, 6),
    };
    const parsed = HouseholdProfile.safeParse(ready);
    if (!parsed.success) {
      console.warn('Household profile validation failed', parsed.error.flatten());
    }
    await saveHouseholdProfile(ready);
    setSaved(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t('prepare.title')}</h1>
        <p className="text-sm text-white/70">{t('prepare.desc')}</p>
      </div>

      <section className="card space-y-3">
        <label className="block text-sm">
          <span className="text-white/80">{t('prepare.household_code')}</span>
          <input
            type="text"
            value={profile.household_code}
            onChange={(e) => update({ household_code: e.target.value })}
            className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
            maxLength={64}
          />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="block text-sm">
            <span className="text-white/80">{t('prepare.home_district')}</span>
            <input
              type="text"
              value={profile.home_district ?? ''}
              onChange={(e) => update({ home_district: e.target.value })}
              className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            <span className="text-white/80">{t('prepare.unit')}</span>
            <input
              type="text"
              value={profile.unit ?? ''}
              onChange={(e) => update({ unit: e.target.value })}
              className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            <span className="text-white/80">{t('prepare.floor')}</span>
            <input
              type="text"
              value={profile.floor ?? ''}
              onChange={(e) => update({ floor: e.target.value })}
              className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
            />
          </label>
        </div>
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t('prepare.members')}</h2>
          <button type="button" className="btn btn-ghost text-sm" onClick={addMember}>
            {t('prepare.add_member')}
          </button>
        </div>
        {profile.members.map((m, i) => (
          <div key={m.member_id} className="rounded-lg border border-white/10 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <input
                aria-label="member-name"
                type="text"
                value={m.display_name}
                onChange={(e) => updateMember(i, { display_name: e.target.value })}
                className="flex-1 rounded-md bg-black/30 border border-white/20 px-3 py-2"
                placeholder="Ad"
              />
              <button
                type="button"
                className="btn btn-ghost text-sm"
                onClick={() => removeMember(i)}
              >
                ×
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {VULN_OPTIONS.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => toggleMemberVuln(i, v)}
                  className={`pill text-xs ${
                    m.vulnerability_flags.includes(v) ? 'bg-brand/80' : ''
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>
        ))}
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t('prepare.contacts')}</h2>
          <button type="button" className="btn btn-ghost text-sm" onClick={addContact}>
            {t('prepare.add_contact')}
          </button>
        </div>
        {profile.emergency_contacts.map((c, i) => (
          <div key={i} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
            <input
              aria-label="contact-name"
              type="text"
              value={c.name}
              onChange={(e) => updateContact(i, { name: e.target.value })}
              className="rounded-md bg-black/30 border border-white/20 px-3 py-2"
              placeholder="İsim"
            />
            <input
              aria-label="contact-rel"
              type="text"
              value={c.relationship}
              onChange={(e) => updateContact(i, { relationship: e.target.value })}
              className="rounded-md bg-black/30 border border-white/20 px-3 py-2"
              placeholder="İlişki"
            />
            <input
              aria-label="contact-phone"
              type="tel"
              value={c.phone ?? ''}
              onChange={(e) => updateContact(i, { phone: e.target.value })}
              className="rounded-md bg-black/30 border border-white/20 px-3 py-2"
              placeholder="Telefon"
            />
            <div className="flex items-center gap-2">
              <label className="text-sm flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={c.out_of_area}
                  onChange={(e) => updateContact(i, { out_of_area: e.target.checked })}
                />
                <span>out-of-area</span>
              </label>
              <button
                type="button"
                className="btn btn-ghost text-sm"
                onClick={() => removeContact(i)}
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </section>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">{t('prepare.assembly')}</h2>
        <input
          aria-label="assembly-name"
          type="text"
          value={profile.assembly_area_cache?.name ?? ''}
          onChange={(e) =>
            update({
              assembly_area_cache: {
                ...(profile.assembly_area_cache ?? {
                  district: profile.home_district ?? '',
                  source: 'user_entered',
                  cached_at: new Date().toISOString(),
                }),
                name: e.target.value,
                source: 'user_entered',
                district:
                  profile.assembly_area_cache?.district ?? profile.home_district ?? '',
                cached_at: new Date().toISOString(),
              },
            })
          }
          className="w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
          placeholder="Örn: Mahalle Parkı A"
        />
      </section>

      <section className="card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t('prepare.meeting_points')}</h2>
          <button type="button" className="btn btn-ghost text-sm" onClick={addMeetingPoint}>
            +
          </button>
        </div>
        {profile.meeting_points.map((mp, i) => (
          <div key={i} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              aria-label="mp-label"
              type="text"
              value={mp.label}
              onChange={(e) => {
                const copy = [...profile.meeting_points];
                const cur = copy[i];
                if (!cur) return;
                copy[i] = { ...cur, label: e.target.value };
                update({ meeting_points: copy });
              }}
              className="rounded-md bg-black/30 border border-white/20 px-3 py-2"
              placeholder="Etiket"
            />
            <input
              aria-label="mp-desc"
              type="text"
              value={mp.description}
              onChange={(e) => {
                const copy = [...profile.meeting_points];
                const cur = copy[i];
                if (!cur) return;
                copy[i] = { ...cur, description: e.target.value };
                update({ meeting_points: copy });
              }}
              className="rounded-md bg-black/30 border border-white/20 px-3 py-2"
              placeholder="Açıklama"
            />
          </div>
        ))}
      </section>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">{t('prepare.exit_routes')}</h2>
        <textarea
          value={profile.exit_routes.join('\n')}
          onChange={(e) =>
            update({ exit_routes: e.target.value.split('\n').filter((s) => s.length > 0) })
          }
          rows={3}
          className="w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
          placeholder="Her satıra bir güzergâh"
        />
        <label className="block text-sm">
          <span className="text-white/80">{t('prepare.utility_shutoff')}</span>
          <textarea
            value={profile.utility_shutoff_notes ?? ''}
            onChange={(e) => update({ utility_shutoff_notes: e.target.value })}
            rows={2}
            className="mt-1 w-full rounded-md bg-black/30 border border-white/20 px-3 py-2"
          />
        </label>
      </section>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">{t('prepare.kit')}</h2>
        <ul className="space-y-2">
          {profile.emergency_kit.map((k, i) => (
            <li key={i} className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={k.present}
                onChange={(e) => updateKit(i, e.target.checked)}
                aria-label={`kit-${k.item}`}
                className="w-5 h-5"
              />
              <span>
                <strong className="text-white">{k.item}</strong>{' '}
                <em className="text-white/60 text-xs">({k.category})</em>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex items-center gap-3">
        <button type="button" className="btn btn-primary" onClick={handleSave}>
          {t('common.save')}
        </button>
        {saved && (
          <span className="text-sm text-green-300" data-testid="profile-saved">
            ✓ {t('prepare.saved')}
          </span>
        )}
      </div>
    </div>
  );
}
