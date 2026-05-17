import { useEffect, useMemo, useState } from 'react';
import { prioritizePacket, type PacketPriority } from '@72saat/domain';
import { HouseholdStatusPacket } from '@72saat/contracts';
import { useLanguage } from '../components/LanguageProvider';
import {
  importPacket,
  listFollowUps,
  listImportedPackets,
  setFollowUp,
  type CoordinatorFollowUp,
  type FollowUpState,
  type ImportedPacket,
} from '../data/indexeddb';

const FOLLOWUP_STATES: FollowUpState[] = ['new', 'contacted', 'in_progress', 'resolved', 'blocked'];

interface Row {
  packet: ImportedPacket;
  priority: PacketPriority;
  follow: CoordinatorFollowUp | undefined;
}

export default function Coordinator(): JSX.Element {
  const { t } = useLanguage();
  const [rows, setRows] = useState<Row[]>([]);
  const [importText, setImportText] = useState('');
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const refresh = async (): Promise<void> => {
    const [packets, follows] = await Promise.all([listImportedPackets(), listFollowUps()]);
    const next: Row[] = packets.map((p) => ({
      packet: p,
      priority: prioritizePacket(p),
      follow: follows.get(p.packet_id),
    }));
    next.sort((a, b) => b.priority.score - a.priority.score);
    setRows(next);
  };

  useEffect(() => {
    void refresh();
  }, []);

  const handleImport = async (): Promise<void> => {
    setImportMsg(null);
    try {
      const raw: unknown = JSON.parse(importText);
      const parsed = HouseholdStatusPacket.safeParse(raw);
      if (!parsed.success) {
        setImportMsg('Invalid packet JSON.');
        return;
      }
      await importPacket(parsed.data, importText);
      setImportMsg('İçe aktarıldı.');
      setImportText('');
      await refresh();
    } catch (err) {
      setImportMsg(`JSON hatası: ${(err as Error).message}`);
    }
  };

  const onFilePicked = async (file: File): Promise<void> => {
    const text = await file.text();
    setImportText(text);
  };

  const topNeedsAggregate = useMemo(() => {
    const tally = new Map<string, number>();
    rows.forEach((r) => {
      r.priority.top_needs.forEach((n) => tally.set(n, (tally.get(n) ?? 0) + 1));
    });
    return Array.from(tally.entries()).sort((a, b) => b[1] - a[1]);
  }, [rows]);

  const changeFollowUp = async (packetId: string, state: FollowUpState): Promise<void> => {
    await setFollowUp(packetId, state);
    await refresh();
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('coord.title')}</h1>

      <section className="card space-y-3">
        <h2 className="text-lg font-semibold">{t('coord.import_packet')}</h2>
        <input
          type="file"
          accept="application/json"
          aria-label="coord-file"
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
          data-testid="coord-import-textarea"
        />
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleImport}
          data-testid="coord-import-button"
        >
          {t('coord.import_packet')}
        </button>
        {importMsg && <p className="text-sm text-white/80">{importMsg}</p>}
      </section>

      {topNeedsAggregate.length > 0 && (
        <section className="card space-y-2" data-testid="top-needs">
          <h2 className="text-lg font-semibold">{t('coord.top_needs')}</h2>
          <div className="flex flex-wrap gap-2">
            {topNeedsAggregate.map(([need, count]) => (
              <span key={need} className="pill">
                {need} × {count}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-3">
        {rows.length === 0 ? (
          <p className="text-sm text-white/60">{t('coord.empty')}</p>
        ) : (
          rows.map((r) => (
            <article
              key={r.packet.packet_id}
              className="card space-y-2"
              data-testid="coord-row"
              data-urgency={r.priority.urgency}
              data-score={r.priority.score}
            >
              <header className="flex items-center justify-between gap-2 flex-wrap">
                <h3 className="font-semibold">
                  {r.packet.household_code}
                  {r.packet.district ? ` · ${r.packet.district}` : ''} · v{r.packet.version}
                </h3>
                <span className={`pill urgency-${r.priority.urgency}`}>
                  {r.priority.urgency} · {r.priority.score}
                </span>
              </header>
              <div className="text-sm text-white/80">
                <p>
                  {r.packet.people_safe_count} safe · {r.packet.people_injured_count} injured ·{' '}
                  {r.packet.people_missing_count} missing
                </p>
                {r.packet.hazard_flags.length > 0 && (
                  <p>hazards: {r.packet.hazard_flags.join(', ')}</p>
                )}
                {r.packet.immediate_needs.length > 0 && (
                  <p>needs: {r.packet.immediate_needs.join(' · ')}</p>
                )}
                {r.priority.reasons.length > 0 && (
                  <p className="text-xs text-white/60 mt-1">
                    priority: {r.priority.reasons.join(' · ')}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                {FOLLOWUP_STATES.map((s) => {
                  const active = (r.follow?.state ?? 'new') === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      className={`pill text-xs ${active ? 'bg-brand/80' : ''}`}
                      onClick={() => void changeFollowUp(r.packet.packet_id, s)}
                      data-testid={`followup-${s}`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
