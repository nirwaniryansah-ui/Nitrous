import { useEffect, useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import {
  getCachedTranslation,
  requestAutoTranslation,
  subscribeAutoTranslate,
} from '../lib/autoTranslate';

/**
 * Automatically translates (ID <-> ZH) and detects/fixes typos in manually
 * entered database text using a cached, batched Gemini endpoint.
 */
export function useAutoTranslatedString(raw?: string | null): string {
  const { lang } = useLanguage();
  const safeRaw = (raw || '').trim();
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!safeRaw) return;
    requestAutoTranslation(safeRaw, lang);
    return subscribeAutoTranslate(() => {
      setTick((t) => t + 1);
    });
  }, [safeRaw, lang]);

  if (!safeRaw) return '';
  return getCachedTranslation(safeRaw, lang);
}

export function AutoText({
  text,
  fallback = '',
  className,
}: {
  text?: string | null;
  fallback?: string;
  className?: string;
}) {
  const translated = useAutoTranslatedString(text);
  const display = translated || fallback;
  if (className) {
    return <span className={className}>{display}</span>;
  }
  return <>{display}</>;
}
