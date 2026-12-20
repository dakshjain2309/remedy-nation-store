'use client';

import { useState, type ReactNode } from 'react';

export default function HomepageCarousel({
  slides,
  label,
}: {
  slides: ReactNode[];
  label: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  if (slides.length < 2) return <>{slides}</>;

  function move(offset: -1 | 1) {
    setActiveIndex((index) => (index + offset + slides.length) % slides.length);
  }

  return (
    <section aria-label={`${label} carousel`} className="relative min-w-0">
      <div aria-live="polite">
        {slides.map((slide, index) => (
          <div key={index} hidden={index !== activeIndex} aria-hidden={index !== activeIndex}>
            {slide}
          </div>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-3 top-1/2 z-10 flex -translate-y-1/2 justify-between">
        <button type="button" onClick={() => move(-1)} aria-label="Previous slide" className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-lg text-gray-900 shadow hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900">‹</button>
        <button type="button" onClick={() => move(1)} aria-label="Next slide" className="pointer-events-auto flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-lg text-gray-900 shadow hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900">›</button>
      </div>
      <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center gap-2">
        {slides.map((_, index) => (
          <button key={index} type="button" onClick={() => setActiveIndex(index)} aria-label={`Go to slide ${index + 1}`} aria-current={index === activeIndex} className={`h-2.5 w-2.5 rounded-full border border-white shadow ${index === activeIndex ? 'bg-white' : 'bg-white/40'}`} />
        ))}
      </div>
    </section>
  );
}
