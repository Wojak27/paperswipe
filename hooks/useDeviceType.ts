import { useMediaQuery } from './useMediaQuery';

export function useDeviceType() {
  const isTablet = useMediaQuery('(min-width: 768px) and (max-width: 1023px)');
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const isPhone = !isTablet && !isDesktop;
  const hasTouch = typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

  return { isPhone, isTablet, isDesktop, hasTouch };
}
