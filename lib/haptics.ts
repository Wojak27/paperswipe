type HapticType = 'light' | 'medium' | 'heavy' | 'success' | 'error';

const patterns: Record<HapticType, number | number[]> = {
  light: 10,
  medium: 20,
  heavy: 40,
  success: [10, 50, 20],
  error: [30, 50, 30, 50, 30],
};

export function hapticFeedback(type: HapticType) {
  if (typeof navigator === 'undefined' || !navigator.vibrate) return;

  try {
    navigator.vibrate(patterns[type]);
  } catch {
    // Silently fail on unsupported devices (e.g., iOS Safari)
  }
}
