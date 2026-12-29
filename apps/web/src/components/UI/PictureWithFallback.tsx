'use client';
/** A picture, always whole. If the file cannot be loaded, a frame with its description stays in its place. */
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Image from 'next/image';

interface PictureWithFallbackProps {
  src: string;
  /** Empty for a decorative picture: then the frame stays empty too. */
  alt: string;
  width: number;
  height: number;
  sizes: string;
  className: string;
  missingClassName: string;
  missingTestId: string;
  eager?: boolean;
  fetchPriority?: 'high';
  /** Served as the stored file, never resized: only the holder's own unchanged files (the German archive photos). */
  unoptimized?: boolean;
  /** E.g. a cap at the file's own pixels, so a small picture is never drawn larger. */
  style?: CSSProperties;
}

export function PictureWithFallback({
  src,
  alt,
  missingClassName,
  missingTestId,
  eager = false,
  ...image
}: PictureWithFallbackProps) {
  const ref = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  // A picture that failed before hydration fired its error event before React listened.
  useEffect(() => {
    const el = ref.current;
    if (el?.complete && el.naturalWidth === 0 && el.currentSrc) setFailed(src);
  }, [src]);

  if (failed === src)
    return (
      <div className={missingClassName} data-testid={missingTestId}>
        {alt ? <p>{alt}</p> : null}
      </div>
    );
  return (
    <Image
      ref={ref}
      key={src}
      src={src}
      alt={alt}
      loading={eager ? 'eager' : 'lazy'}
      onError={() => setFailed(src)}
      {...image}
    />
  );
}
