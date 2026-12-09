import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { ArrowRight, MapPin, Star } from 'lucide-react';
import type { BaseCard } from './types';
import { appPath } from '../../utils/navigation';

const localHref = (href?: string) => (href && href.startsWith('/') && !href.startsWith('//') ? appPath(href) : href);

type Props = BaseCard & { kind: string; meta?: ReactNode; footer?: ReactNode; children?: ReactNode };

/**
 * Card Loka : image plein cadre, pastilles en verre, titre et lieu en bas.
 * Toute la card est cliquable : elle ouvre la vitrine du professionnel, ou la fiche détaillée
 * quand il n'y a pas de vitrine (annonce simple, produit…). Aucun bouton d'agrandissement.
 */
export function SharedCard({ title, subtitle, description, media = [], badge, location, rating, reviewCount, href, action, signatureColor, kind, meta, footer, children }: Props) {
  const cover = media[0]?.src;
  const target = localHref(action?.href ?? href);
  const hasRating = rating !== undefined && (rating > 0 || (reviewCount ?? 0) > 0);
  const style = signatureColor ? ({ '--card-signature': signatureColor } as CSSProperties) : undefined;
  const label = !target && action?.onClick ? action.label : 'Voir plus';

  const content = (
    <>
      {cover ? <img className="loka-card-img" src={cover} alt={media[0]?.alt || title} loading="lazy" /> : <div className="loka-card-img loka-card-ph" aria-hidden="true"><span>{title.slice(0, 1).toUpperCase()}</span></div>}
      <div className="loka-card-shade" />
      <div className="loka-card-top">
        <span className="loka-chip">{kind}</span>
        {badge && <span className="loka-chip loka-chip-accent">{badge}</span>}
      </div>
      <div className="loka-card-bottom">
        <h3>{title}</h3>
        {(subtitle || description) && <p>{subtitle || description}</p>}
        <div className="loka-card-chips">
          {location && <span className="loka-chip"><MapPin size={12} />{location}</span>}
          {hasRating && <span className="loka-chip"><Star size={12} fill="currentColor" />{(rating ?? 0).toFixed(1)}{reviewCount !== undefined ? ` (${reviewCount})` : ''}</span>}
          {meta}
        </div>
        {footer}
        <span className="loka-more">{label}<ArrowRight size={15} /></span>
      </div>
    </>
  );

  const favorite = children ? <div className="loka-card-fav">{children}</div> : null;

  if (target) {
    return (
      <article className="loka-card" style={style}>
        <a className="loka-card-link" href={target} aria-label={`${title} — voir plus`}>{content}</a>
        {favorite}
      </article>
    );
  }
  const onKey = (event: KeyboardEvent) => { if (action?.onClick && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); action.onClick(); } };
  return (
    <article className="loka-card is-button" style={style} role={action?.onClick ? 'button' : undefined} tabIndex={action?.onClick ? 0 : undefined} onClick={action?.onClick} onKeyDown={onKey}>
      {content}
      {favorite}
    </article>
  );
}
