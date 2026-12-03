import { createContext, useContext } from 'react';

import type { SocialApiError } from './api';

export interface FeedbackValue {
  /** Runs a write. Returns the result, or null when it was refused (and the fan has been told). */
  run: <T>(action: () => Promise<T>, opts?: { onInline?: (error: SocialApiError) => void }) => Promise<T | null>;
  /** True when there's a token for writes; otherwise opens sign-in and returns false. */
  ensureCanWrite: () => Promise<boolean>;
}

export const FeedbackContext = createContext<FeedbackValue | null>(null);

export function useSocialFeedback(): FeedbackValue {
  const value = useContext(FeedbackContext);
  if (!value) throw new Error('useSocialFeedback must be used inside SocialFeedbackProvider');
  return value;
}
