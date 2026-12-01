import { useState } from 'react'

/**
 * Renders an image using `src` and transparently falls back once to
 * `fallbackSrc` if the primary signed storage URL expires or fails to load.
 */
export function ResilientImage({ src, fallbackSrc = null, alt = '', onError, ...props }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const effectiveSrc = (src && failedSrc !== src ? src : fallbackSrc) || fallbackSrc || src

  if (!effectiveSrc) return null

  return (
    <img
      {...props}
      src={effectiveSrc}
      alt={alt}
      onError={(event) => {
        onError?.(event)
        if (src && fallbackSrc && effectiveSrc === src && fallbackSrc !== src) {
          setFailedSrc(src)
        }
      }}
    />
  )
}
