import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { appPath } from '../utils/navigation';

export type HeroSlide = { id: string; kicker: string; title: string; text?: string; image?: string; href: string; cta?: string };

/** Bandeau d'accueil pleine largeur : espace de mise en avant (type publicitaire), sans barre de recherche. */
export function HeroCarousel({ slides, interval = 6000 }: { slides: HeroSlide[]; interval?: number }) {
  const [index, setIndex] = useState(0);
  const paused = useRef(false);
  const count = slides.length;
  const go = useCallback((next: number) => setIndex(((next % count) + count) % count), [count]);

  useEffect(() => { if (index >= count) setIndex(0); }, [count, index]);
  useEffect(() => {
    if (count < 2 || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const timer = window.setInterval(() => { if (!paused.current) setIndex((i) => (i + 1) % count); }, interval);
    return () => window.clearInterval(timer);
  }, [count, interval]);

  if (!count) return null;
  return (
    <section className="hero-carousel" aria-roledescription="carrousel" aria-label="À la une sur Loka" onMouseEnter={() => { paused.current = true; }} onMouseLeave={() => { paused.current = false; }} onFocus={() => { paused.current = true; }} onBlur={() => { paused.current = false; }}>
      <div className="hero-track" style={{ transform: `translateX(-${index * 100}%)` }}>
        {slides.map((slide, i) => (
          <a key={slide.id} className={`hero-slide ${slide.image ? 'has-image' : ''}`} href={appPath(slide.href)} aria-hidden={i !== index} tabIndex={i === index ? 0 : -1}>
            {slide.image && <img src={slide.image} alt="" loading={i === 0 ? 'eager' : 'lazy'} />}
            <div className="hero-slide-shade" />
            <div className="hero-slide-copy">
              <span className="loka-chip">{slide.kicker}</span>
              <h2>{slide.title}</h2>
              {slide.text && <p>{slide.text}</p>}
              <span className="loka-more">{slide.cta || 'Voir plus'}<ArrowRight size={15} /></span>
            </div>
          </a>
        ))}
      </div>
      {count > 1 && (
        <>
          <button type="button" className="hero-arrow prev" onClick={() => go(index - 1)} aria-label="Slide précédente"><ChevronLeft size={20} /></button>
          <button type="button" className="hero-arrow next" onClick={() => go(index + 1)} aria-label="Slide suivante"><ChevronRight size={20} /></button>
          <div className="hero-dots">{slides.map((slide, i) => <button key={slide.id} type="button" className={i === index ? 'active' : ''} onClick={() => go(i)} aria-label={`Slide ${i + 1}`} />)}</div>
        </>
      )}
    </section>
  );
}
