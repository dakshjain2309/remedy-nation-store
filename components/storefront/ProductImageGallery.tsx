'use client';

import { useEffect, useState } from 'react';
import type { ProductImage } from '@/types';

interface ProductImageGalleryProps {
  images: ProductImage[];
  productName: string;
}

export default function ProductImageGallery({
  images,
  productName,
}: ProductImageGalleryProps) {
  const sortedImages = [...images].sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const safeIndex =
    sortedImages.length === 0 ? 0 : Math.min(selectedIndex, sortedImages.length - 1);
  const currentImage = sortedImages[safeIndex];

  const handlePrev = () => {
    setSelectedIndex((prev) => (prev <= 0 ? sortedImages.length - 1 : prev - 1));
  };

  const handleNext = () => {
    setSelectedIndex((prev) => (prev >= sortedImages.length - 1 ? 0 : prev + 1));
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setLightboxOpen(false);
      } else if (event.key === 'ArrowLeft' && sortedImages.length > 1) {
        setSelectedIndex((prev) => (prev <= 0 ? sortedImages.length - 1 : prev - 1));
      } else if (event.key === 'ArrowRight' && sortedImages.length > 1) {
        setSelectedIndex((prev) => (prev >= sortedImages.length - 1 ? 0 : prev + 1));
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen, sortedImages.length]);

  if (sortedImages.length === 0) {
    return (
      <div className="flex aspect-square w-full items-center justify-center rounded-xl border border-[#e4dfd3] bg-[#f2ede3] text-[#b8b09e]">
        <svg className="h-20 w-20" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1}
            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
          />
        </svg>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Main Image */}
      <div className="group relative aspect-square w-full overflow-hidden rounded-xl border border-[#e4dfd3] bg-[#f2ede3]">
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={`View ${productName} photo ${safeIndex + 1} full screen`}
          className="block h-full w-full cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#1c4532]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentImage.url}
            alt={currentImage.alt_text || `${productName} - photo ${safeIndex + 1}`}
            className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </button>

        {sortedImages.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous photo"
              className="absolute left-3 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#e4dfd3] bg-[#faf8f4]/90 text-[#1d211d] shadow-sm backdrop-blur-sm transition hover:bg-white hover:text-[#1c4532]"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next photo"
              className="absolute right-3 top-1/2 flex h-9 w-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#e4dfd3] bg-[#faf8f4]/90 text-[#1d211d] shadow-sm backdrop-blur-sm transition hover:bg-white hover:text-[#1c4532]"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </button>
            <span className="font-mono-num pointer-events-none absolute bottom-3 right-3 rounded-full bg-[#1d211d]/70 px-2.5 py-1 text-xs font-medium text-[#faf8f4]">
              {safeIndex + 1} / {sortedImages.length}
            </span>
          </>
        )}
      </div>

      {/* Thumbnails */}
      {sortedImages.length > 1 && (
        <div
          className="grid grid-cols-5 gap-2 sm:flex sm:flex-wrap sm:gap-2.5"
          role="tablist"
          aria-label={`${productName} photos`}
        >
          {sortedImages.map((image, index) => {
            const isSelected = index === safeIndex;
            return (
              <button
                key={image.id || `${image.url}-${index}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-label={`Show photo ${index + 1} of ${sortedImages.length}`}
                onClick={() => setSelectedIndex(index)}
                className={`relative aspect-square w-full cursor-pointer overflow-hidden rounded-lg border-2 bg-[#f2ede3] transition sm:h-20 sm:w-20 sm:shrink-0 ${
                  isSelected
                    ? 'border-[#1c4532] ring-1 ring-[#1c4532]/20'
                    : 'border-[#e4dfd3] opacity-75 hover:border-[#b08941] hover:opacity-100'
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.url}
                  alt={image.alt_text || `${productName} - thumbnail ${index + 1}`}
                  className="h-full w-full object-cover"
                />
              </button>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${productName} photo viewer`}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            aria-label="Close photo viewer"
            className="absolute right-4 top-4 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
          >
            <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>

          {sortedImages.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePrev();
                }}
                aria-label="Previous photo"
                className="absolute left-4 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              >
                <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNext();
                }}
                aria-label="Next photo"
                className="absolute right-4 top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25"
              >
                <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </>
          )}

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={currentImage.url}
            alt={currentImage.alt_text || `${productName} - photo ${safeIndex + 1}`}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain"
          />
          {sortedImages.length > 1 && (
            <span className="font-mono-num pointer-events-none absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">
              {safeIndex + 1} / {sortedImages.length}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
