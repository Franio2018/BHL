// Lista „Moje” ze statusem (W-06.6, INTERFEJS.md, pkt 4, makieta 10) i „To była pomyłka” (W-10.1).
import type { HazardCategory } from '@iskra/core';
import type { Nav } from '../App.tsx';
import { CloseButtons } from '../components/CloseButtons.tsx';
import { CATEGORY_ICON, Icon, type IconName, type Tone } from '../components/icons.tsx';
import { Page } from '../components/Page.tsx';
import { useMesh, useMyReports, useNow } from '../hooks.ts';
import { ago, CATEGORY } from '../labels.ts';
import { statusText, type MyReport } from '../situation.ts';
import { TeamBanner } from './Sos.tsx';

/** Ikona i kolor stanu: czeka szary, dotarło i ekipa zielone, zamknięte szare. */
const STATUS_ICON: Record<MyReport['status'], { name: IconName; tone: Tone }> = {
  held: { name: 'undo', tone: 'wait' },
  waiting: { name: 'clock', tone: 'wait' },
  delivered: { name: 'check', tone: 'ok' },
  assigned: { name: 'ambulance', tone: 'ok' },
  closed: { name: 'check', tone: 'wait' },
};

export function Mine({ nav }: { nav: Nav }) {
  const { bag, snapshots } = useMesh();
  const now = useNow(1000);
  const list = useMyReports(bag, now, snapshots);
  const team = list.find((r) => r.status === 'assigned');
  return (
    <Page nav={nav} title="Moje zgłoszenia" tab="mine">
      {team && <TeamBanner teamName={team.assigned!.teamName} at={team.assigned!.at} />}
      <h2 className="section-title">Twoje zgłoszenia</h2>
      {list.length === 0 && <p className="muted">Nic jeszcze nie zgłosiłeś.</p>}
      <ul className="list">
        {list.map((r) => {
          const e = r.item.event;
          const cat = r.kind === 'HAZARD' ? (e.data.category as HazardCategory) : undefined;
          const si = STATUS_ICON[r.status];
          return (
            <li key={e.id}>
              <button className={`card card-btn mine-row status-${r.status}`} onClick={() => r.kind === 'SOS' && nav({ name: 'sos', id: e.id })}>
                {cat ? (
                  <Icon name={CATEGORY_ICON[cat].name} tone={CATEGORY_ICON[cat].tone} size={44} />
                ) : (
                  <span className="sos-chip">SOS</span>
                )}
                <span className="row-main">
                  <strong className="mine-title">{cat ? CATEGORY[cat].label : 'Wezwanie pomocy'}</strong>
                  <span className="sub">{ago(now - e.ts)}</span>
                </span>
                <span className={`mine-status tone-${si.tone}`}>
                  <Icon name={si.name} tone={si.tone} size={26} />
                  <span>{statusText(r).replace(/^(✓|🚑)\s*/, '')}</span>
                </span>
              </button>
              {r.kind === 'HAZARD' && r.status !== 'held' && r.status !== 'closed' && <CloseButtons id={e.id} reasons={['mistake']} />}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
