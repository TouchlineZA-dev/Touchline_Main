import { createContext, useContext } from 'react';

import type { SocialApiError } from '@/services/socialApi';

export interface FeedbackValue {
    /** Runs a write. Returns the result, or null when it was refused (and the fan has been told). */
    run: <T>(action: () => Promise<T>, opts?: { onInline?: (error: SocialApiError) => void }) => Promise<T | null>;
    /** True when a token is available for writes. */
    ensureCanWrite: () => Promise<boolean>;
}

export const FeedbackContext = createContext<FeedbackValue | null>(null);

export const useSocialFeedback = () => {
    const value = useContext(FeedbackContext);
    if (!value) throw new Error('useSocialFeedback must be used inside SocialFeedbackProvider');
    return value;
};
