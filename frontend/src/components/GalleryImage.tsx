
"use client";

import { useEffect, useState } from "react";
import Image from "next/image";

interface GalleryImageProps {
  src: string;
  alt: string;
}

export default function GalleryImage({
  src,
  alt,
}: GalleryImageProps) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={`View larger image: ${alt}`}
        className="relative block h-64 w-full cursor-zoom-in overflow-hidden"
      >
        <Image
          src={src}
          alt={alt}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover transition-transform duration-300 hover:scale-105"
        />
      </button>

      {isOpen && (
        <div
          role="presentation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setIsOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Image preview: ${alt}`}
            className="relative flex h-[85vh] w-full max-w-5xl flex-col items-center justify-center"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close image preview"
              className="absolute right-0 top-0 z-10 rounded-full bg-white px-4 py-2 text-xl font-bold text-gray-900"
            >
              ×
            </button>

            <div className="relative h-full w-full">
              <Image
                src={src}
                alt={alt}
                fill
                sizes="100vw"
                className="object-contain"
              />
            </div>

            <p className="mt-3 text-center text-sm text-white">
              {alt}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
