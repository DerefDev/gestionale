'use client';

import { useEffect, useState } from 'react';

/**
 * true se la finestra e' piu' larga che alta (orientamento landscape),
 * aggiornato al resize/rotazione. Usato per decidere se la sidebar resta
 * sempre aperta (landscape/desktop) o diventa un pannello a scomparsa
 * (portrait/mobile) - vedi <Sidebar>.
 */
export function useIsLandscape(): boolean {
  const [isLandscape, setIsLandscape] = useState(true);

  useEffect(() => {
    const update = () => setIsLandscape(window.innerWidth >= window.innerHeight);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  return isLandscape;
}
