import { useEffect, useState } from 'react';

/** Height covered by the on-screen keyboard. iPhones lay it over the page without resizing it. */
export function useKeyboardInset(): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const covered = window.innerHeight - viewport.height - viewport.offsetTop;
      // Ignores small differences, such as a collapsing address bar or pinch zoom.
      setInset(viewport.scale === 1 && covered > 80 ? covered : 0);
    };
    viewport.addEventListener('resize', update);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', update);
      viewport.removeEventListener('scroll', update);
    };
  }, []);
  return inset;
}
