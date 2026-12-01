import { useEffect, useRef, useState, type DragEvent } from 'react';
import type { ArrangeRequest, CardArrangement } from '../state/uiStore';
import { Icon } from './Icon';
import { ItemFace } from './ItemFace';

type Zone = keyof CardArrangement;

const ZONES: { zone: Zone; title: string; hint: string; short: string; action: string }[] = [
  { zone: 'top', title: 'Back on top', hint: 'The left-most card becomes the top card.', short: 'Top', action: 'Put back on top' },
  {
    zone: 'bottom',
    title: 'To the bottom',
    hint: 'The right-most card becomes the bottom card.',
    short: 'Bottom',
    action: 'Put at the bottom',
  },
  { zone: 'out', title: 'Take out', hint: 'Placed next to the holder, like drawn cards.', short: 'Out', action: 'Take out' },
];

/** *Look at top cards*: the cards face up in three rows (back on top, to the bottom, take out), reordered by dragging or buttons. */
export function ArrangeBody({ dialog }: { dialog: ArrangeRequest }) {
  const [zones, setZones] = useState<CardArrangement>(() => ({ top: dialog.items.map((c) => c.id), bottom: [], out: [] }));
  const [dragging, setDragging] = useState<string | null>(null);
  const [backs, setBacks] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => confirmRef.current?.focus(), []);
  const byId = new Map(dialog.items.map((c) => [c.id, c]));
  const zoneOf = (id: string) => ZONES.find(({ zone }) => zones[zone].includes(id))!.zone;

  /** Moves card `id` into `zone` before card `before` (or to its end). */
  const place = (id: string, zone: Zone, before?: string) =>
    setZones((z) => {
      const next: CardArrangement = {
        top: z.top.filter((x) => x !== id),
        bottom: z.bottom.filter((x) => x !== id),
        out: z.out.filter((x) => x !== id),
      };
      const at = before === undefined ? -1 : next[zone].indexOf(before);
      next[zone] = at < 0 ? [...next[zone], id] : [...next[zone].slice(0, at), id, ...next[zone].slice(at)];
      return next;
    });
  const shift = (id: string, delta: number) =>
    setZones((z) => {
      const zone = ZONES.find((x) => z[x.zone].includes(id))!.zone;
      const list = [...z[zone]];
      const i = list.indexOf(id);
      const j = i + delta;
      if (j < 0 || j >= list.length) return z;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...z, [zone]: list };
    });
  const drop = (e: DragEvent, zone: Zone, before?: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragging && dragging !== before) place(dragging, zone, before);
    setDragging(null);
  };
  const cancel = () => dialog.resolve(null);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) cancel();
      }}
    >
      <div
        className="modal modal-wide arrange-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            cancel();
          }
        }}
      >
        <h2 id="modal-title">{dialog.title}</h2>
        {dialog.message && <p className="modal-message">{dialog.message}</p>}
        <div className="button-row card-picker-sides" role="group" aria-label="Show">
          {(
            [
              [false, 'Fronts'],
              [true, 'Backs'],
            ] as const
          ).map(([b, label]) => (
            <button
              key={label}
              type="button"
              className={`btn btn-small ${backs === b ? 'is-active' : ''}`}
              aria-pressed={backs === b}
              onClick={() => setBacks(b)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="arrange-scroll">
          {ZONES.map(({ zone, title, hint }) => (
            <section key={zone} className="arrange-zone" aria-label={title}>
              <h3>
                {title} <span className="arrange-hint">{hint}</span>
              </h3>
              <ol
                className={`arrange-list ${dragging ? 'is-drop-target' : ''}`}
                aria-label={title}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => drop(e, zone)}
              >
                {zones[zone].length === 0 && <li className="arrange-empty">{dragging ? 'Drop here' : 'No cards'}</li>}
                {zones[zone].map((id, i) => {
                  const c = byId.get(id)!;
                  const last = zones[zone].length - 1;
                  return (
                    <li
                      key={id}
                      className={`arrange-card ${dragging === id ? 'is-dragging' : ''}`}
                      aria-label={c.name}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', id);
                        setDragging(id);
                      }}
                      onDragEnd={() => setDragging(null)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => drop(e, zone, id)}
                    >
                      <span className="card-picker-face">
                        <ItemFace item={c} back={backs} />
                      </span>
                      <span className="card-picker-name" title={c.name}>
                        {c.name}
                      </span>
                      <span className="arrange-move">
                        <button
                          type="button"
                          className="btn btn-small btn-icon"
                          aria-label={`Move ${c.name} left`}
                          title="Move left"
                          disabled={i === 0}
                          onClick={() => shift(id, -1)}
                        >
                          <Icon name="chevronLeft" size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-small btn-icon"
                          aria-label={`Move ${c.name} right`}
                          title="Move right"
                          disabled={i === last}
                          onClick={() => shift(id, 1)}
                        >
                          <Icon name="chevronRight" size={14} />
                        </button>
                      </span>
                      <span className="arrange-zones" role="group" aria-label={`Where ${c.name} goes`}>
                        {ZONES.map((z) => (
                          <button
                            key={z.zone}
                            type="button"
                            className={`btn btn-small ${zoneOf(id) === z.zone ? 'is-active' : ''}`}
                            aria-pressed={zoneOf(id) === z.zone}
                            aria-label={`${z.action}: ${c.name}`}
                            title={z.action}
                            onClick={() => place(id, z.zone)}
                          >
                            {z.short}
                          </button>
                        ))}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={cancel}>
            Cancel
          </button>
          <button ref={confirmRef} type="button" className="btn btn-primary" onClick={() => dialog.resolve(zones)}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
