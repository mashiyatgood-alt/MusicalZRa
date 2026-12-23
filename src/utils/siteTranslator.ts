import { WorldLanguage } from '../data/worldLanguages';

interface TextRecord {
  original: string;
  lastApplied: string;
}

type AttrName = 'placeholder' | 'title' | 'aria-label';
const TRANSLATABLE_ATTRS: AttrName[] = ['placeholder', 'title', 'aria-label'];

const textNodeRecords = new WeakMap<Text, TextRecord>();
const attrNodeRecords = new WeakMap<Element, Partial<Record<AttrName, TextRecord>>>();

const memoryDictionaries = new Map<string, Map<string, string>>();
const inFlightStrings = new Map<string, Set<string>>();

const STORAGE_PREFIX = 'globalbeat_i18n_v1_';
const MAX_CACHED_ENTRIES = 1800;
const BATCH_CHUNK_SIZE = 50;
const MAX_CONCURRENT_CHUNKS = 3;

const COMMON_UI_SEED_STRINGS = [
  'Discover',
  'Search',
  'Top Charts',
  'Your Library',
  'Profile',
  'Cinema Stage',
  'Lyrics',
  'Liked Songs',
  'Playlists',
  'Offline Vault',
  'Sign In',
  'Continue with Google',
  'Driving Mode',
  'Share',
];

let activeEpoch = 0;

function getDict(langCode: string): Map<string, string> {
  let dict = memoryDictionaries.get(langCode);
  if (dict) return dict;

  dict = new Map<string, string>();
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${langCode}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (typeof v === 'string' && v.trim()) {
            dict.set(k, v);
          }
        }
      }
    }
  } catch {
    // ignore storage read errors
  }
  memoryDictionaries.set(langCode, dict);
  return dict;
}

function saveDict(langCode: string, dict: Map<string, string>) {
  try {
    const entries = Array.from(dict.entries());
    const trimmed =
      entries.length > MAX_CACHED_ENTRIES
        ? entries.slice(entries.length - MAX_CACHED_ENTRIES)
        : entries;
    localStorage.setItem(`${STORAGE_PREFIX}${langCode}`, JSON.stringify(Object.fromEntries(trimmed)));
  } catch {
    // ignore storage quota errors
  }
}

function isElementExcluded(el: Element | null): boolean {
  if (!el) return true;
  if (
    el.closest(
      '[data-no-translate="true"], [translate="no"], script, style, code, pre, noscript, svg, textarea[data-no-translate="true"]'
    )
  ) {
    return true;
  }
  return false;
}

export function shouldSkipTranslation(trimmed: string, targetLangCode: string): boolean {
  if (!trimmed || trimmed.length < 2) return true;
  if (trimmed.length > 500) return true;
  if (/^(ZUNELORA|GlobalBeat)$/i.test(trimmed)) return true;
  if (/^(https?:\/\/|www\.)\S+$/i.test(trimmed)) return true;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
  if (/^#[0-9a-f]{3,8}$/i.test(trimmed)) return true;
  // Numbers, durations (03:45), dB/Hz specs, pure symbols/emojis
  if (/^[\d\s.,:/+\-–—%()[\]•·|°]+$/i.test(trimmed)) return true;
  if (/^[+-]?\d+(?:\.\d+)?\s*(?:dB|Hz|kHz|ms|s|m|h|kbps|MB|GB)$/i.test(trimmed)) return true;
  if (/^(?:Jam\s*·\s*)?[A-Z0-9]{4,8}$/.test(trimmed)) return true;
  if (/^[\p{Emoji}\p{Symbol}\p{Punctuation}\s]+$/u.test(trimmed)) return true;

  // Keep native hand-written Bengali intact when Bengali is selected
  if (targetLangCode === 'bn' && /[\u0980-\u09FF]/.test(trimmed)) {
    return true;
  }

  return false;
}

function splitWhitespace(raw: string): { leading: string; trimmed: string; trailing: string } {
  const match = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
  if (!match) return { leading: '', trimmed: raw.trim(), trailing: '' };
  return { leading: match[1], trimmed: match[2], trailing: match[3] };
}

function collectAndApply(
  root: HTMLElement,
  targetLang: WorldLanguage,
  isApplyingRef: { current: boolean }
): string[] {
  const missingSet = new Set<string>();
  const isEnglish = targetLang.code === 'en';
  const dict = isEnglish ? null : getDict(targetLang.code);

  isApplyingRef.current = true;
  try {
    // 1. Walk Text nodes
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let current = walker.nextNode();
    while (current) {
      const textNode = current as Text;
      current = walker.nextNode();

      const parent = textNode.parentElement;
      if (isElementExcluded(parent)) continue;

      const raw = textNode.nodeValue ?? '';
      let rec = textNodeRecords.get(textNode);
      if (!rec) {
        rec = { original: raw, lastApplied: raw };
        textNodeRecords.set(textNode, rec);
      } else if (raw !== rec.lastApplied) {
        // React or user code updated this text node cleanly
        rec.original = raw;
        rec.lastApplied = raw;
      }

      if (isEnglish) {
        if (textNode.nodeValue !== rec.original) {
          textNode.nodeValue = rec.original;
          rec.lastApplied = rec.original;
        }
        continue;
      }

      const { leading, trimmed, trailing } = splitWhitespace(rec.original);
      if (shouldSkipTranslation(trimmed, targetLang.code)) {
        if (textNode.nodeValue !== rec.original) {
          textNode.nodeValue = rec.original;
          rec.lastApplied = rec.original;
        }
        continue;
      }

      const translated = dict?.get(trimmed);
      if (translated) {
        const nextVal = `${leading}${translated}${trailing}`;
        if (textNode.nodeValue !== nextVal) {
          textNode.nodeValue = nextVal;
        }
        rec.lastApplied = nextVal;
      } else {
        missingSet.add(trimmed);
      }
    }

    // 2. Walk translatable UI attributes (placeholders, tooltips, aria-labels)
    const attrSelector = '[placeholder], [title], [aria-label]';
    const elements = root.querySelectorAll(attrSelector);
    elements.forEach((el) => {
      if (isElementExcluded(el)) return;

      let elMap = attrNodeRecords.get(el);
      if (!elMap) {
        elMap = {};
        attrNodeRecords.set(el, elMap);
      }

      for (const attr of TRANSLATABLE_ATTRS) {
        if (!el.hasAttribute(attr)) continue;
        // Never translate password/email input values or hidden technical attributes; placeholders are safe
        if (attr === 'placeholder' && el.tagName === 'INPUT') {
          const inputType = (el as HTMLInputElement).type;
          if (inputType === 'password') continue;
        }

        const raw = el.getAttribute(attr) ?? '';
        let rec = elMap[attr];
        if (!rec) {
          rec = { original: raw, lastApplied: raw };
          elMap[attr] = rec;
        } else if (raw !== rec.lastApplied) {
          rec.original = raw;
          rec.lastApplied = raw;
        }

        if (isEnglish) {
          if (el.getAttribute(attr) !== rec.original) {
            el.setAttribute(attr, rec.original);
            rec.lastApplied = rec.original;
          }
          continue;
        }

        const trimmed = rec.original.trim();
        if (shouldSkipTranslation(trimmed, targetLang.code)) {
          if (el.getAttribute(attr) !== rec.original) {
            el.setAttribute(attr, rec.original);
            rec.lastApplied = rec.original;
          }
          continue;
        }

        const translated = dict?.get(trimmed);
        if (translated) {
          if (el.getAttribute(attr) !== translated) {
            el.setAttribute(attr, translated);
          }
          rec.lastApplied = translated;
        } else {
          missingSet.add(trimmed);
        }
      }
    });
  } finally {
    isApplyingRef.current = false;
  }

  return Array.from(missingSet);
}

async function fetchMissingTranslations(
  missing: string[],
  targetLang: WorldLanguage,
  epoch: number,
  onBatchApplied: () => void,
  onBusyChange?: (busy: boolean) => void
) {
  if (missing.length === 0 || targetLang.code === 'en') return;

  let flight = inFlightStrings.get(targetLang.code);
  if (!flight) {
    flight = new Set<string>();
    inFlightStrings.set(targetLang.code, flight);
  }

  const toFetch = missing.filter((s) => !flight!.has(s));
  if (toFetch.length === 0) return;

  toFetch.forEach((s) => flight!.add(s));
  onBusyChange?.(true);

  const chunks: string[][] = [];
  for (let i = 0; i < toFetch.length; i += BATCH_CHUNK_SIZE) {
    chunks.push(toFetch.slice(i, i + BATCH_CHUNK_SIZE));
  }

  let cursor = 0;
  const dict = getDict(targetLang.code);

  const worker = async () => {
    while (cursor < chunks.length) {
      if (epoch !== activeEpoch) return;
      const chunk = chunks[cursor++];
      try {
        const res = await fetch('/api/translate-batch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            targetLangCode: targetLang.code,
            targetLangName: targetLang.name,
            texts: chunk,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          const translations: unknown = data?.translations;
          if (Array.isArray(translations) && translations.length === chunk.length) {
            let changed = false;
            for (let i = 0; i < chunk.length; i++) {
              const t = typeof translations[i] === 'string' ? translations[i].trim() : '';
              if (t) {
                dict.set(chunk[i], t);
                changed = true;
              }
            }
            if (changed) {
              saveDict(targetLang.code, dict);
              if (epoch === activeEpoch) {
                onBatchApplied();
              }
            }
          }
        }
      } catch {
        // leave untranslated strings in original language gracefully
      } finally {
        chunk.forEach((s) => flight?.delete(s));
      }
    }
  };

  try {
    const workerCount = Math.min(MAX_CONCURRENT_CHUNKS, chunks.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  } finally {
    toFetch.forEach((s) => flight?.delete(s));
    if (epoch === activeEpoch) {
      onBusyChange?.(false);
    }
  }
}

export function prewarmCommonSiteTranslations(
  targetLang: WorldLanguage,
  epoch: number
) {
  if (targetLang.code === 'en') return;
  const dict = getDict(targetLang.code);
  const missingSeeds = COMMON_UI_SEED_STRINGS.filter((s) => !dict.has(s));
  if (missingSeeds.length === 0) return;
  void fetchMissingTranslations(missingSeeds, targetLang, epoch, () => {});
}

export function applyLiveSiteTranslation(
  targetLang: WorldLanguage,
  onTranslatingChange?: (busy: boolean) => void
): () => void {
  activeEpoch += 1;
  const myEpoch = activeEpoch;

  if (typeof document === 'undefined') {
    return () => {};
  }

  document.documentElement.lang = targetLang.code;
  document.documentElement.dir = targetLang.rtl ? 'rtl' : 'ltr';

  const root = document.getElementById('root') || document.body;
  if (!root) return () => {};

  const isApplyingRef = { current: false };
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  if (targetLang.code !== 'en') {
    prewarmCommonSiteTranslations(targetLang, myEpoch);
  }

  const runPass = () => {
    if (disposed || myEpoch !== activeEpoch) return;
    const missing = collectAndApply(root, targetLang, isApplyingRef);
    if (missing.length > 0 && targetLang.code !== 'en') {
      void fetchMissingTranslations(
        missing,
        targetLang,
        myEpoch,
        () => {
          if (!disposed && myEpoch === activeEpoch) {
            window.requestAnimationFrame(() => {
              if (!disposed && myEpoch === activeEpoch) {
                collectAndApply(root, targetLang, isApplyingRef);
              }
            });
          }
        },
        onTranslatingChange
      );
    } else if (targetLang.code === 'en') {
      onTranslatingChange?.(false);
    }
  };

  const schedulePass = () => {
    if (disposed || isApplyingRef.current) return;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(runPass, 55);
  };

  // Run initial sweep right after paint
  const rafId = window.requestAnimationFrame(runPass);

  const observer = new MutationObserver(() => {
    if (!isApplyingRef.current) {
      schedulePass();
    }
  });

  observer.observe(root, {
    childList: true,
    subtree: true,
    characterData: true,
  });

  return () => {
    disposed = true;
    window.cancelAnimationFrame(rafId);
    if (debounceTimer) clearTimeout(debounceTimer);
    observer.disconnect();
  };
}
