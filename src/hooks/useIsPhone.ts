import { useSyncExternalStore } from 'react';

/** Below this width the page shows the list of sections instead of the board. */
const PHONE_QUERY = '(width < 40rem)';

const subscribePhone = (onChange: () => void) => {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener('change', onChange);

  return () => query.removeEventListener('change', onChange);
};

/** True on a phone-width screen; false while rendering on the server. */
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    subscribePhone,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false
  );
}
