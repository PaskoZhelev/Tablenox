import { DIE_PIP_LAYOUT } from '../domain/objects';
import type { PickableItem } from '../state/uiStore';
import { AssetThumb } from './AssetThumb';

function DieFace({ item }: { item: PickableItem }) {
  const pips = item.pips ? DIE_PIP_LAYOUT[item.pips] : undefined;
  return (
    <span className="die-picker-face" style={{ background: item.faceColor, color: item.textColor }}>
      {item.faceAssetId ? (
        <AssetThumb assetId={item.faceAssetId} size={64} label={item.name} />
      ) : pips ? (
        pips.map(([x, y], i) => (
          <span key={i} className="die-picker-pip" style={{ left: `${x * 100}%`, top: `${y * 100}%`, background: item.textColor }} />
        ))
      ) : (
        <span className="die-picker-text">{item.faceText || item.name}</span>
      )}
    </span>
  );
}

/** A card's front or back, or a die face, as shown in the picker dialogs. */
export function ItemFace({ item, back }: { item: PickableItem; back?: boolean }) {
  if (item.shape === 'die') return <DieFace item={item} />;
  if (back) {
    if (item.backAssetId) return <AssetThumb assetId={item.backAssetId} size={90} label={`Back of ${item.name}`} />;
    return <span className="card-picker-text" style={{ background: item.backColor }} aria-label={`Back of ${item.name}`} role="img" />;
  }
  if (item.faceAssetId) return <AssetThumb assetId={item.faceAssetId} size={90} label={item.name} />;
  return (
    <span className="card-picker-text" style={{ background: item.faceColor, color: item.textColor }}>
      {item.faceText || item.name}
    </span>
  );
}
