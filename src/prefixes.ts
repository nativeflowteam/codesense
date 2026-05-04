import { metadata as rawMetadata } from './metadata';

/** Escape for safe inclusion in RegExp sources */
export function escapeRegExp(ident: string): string {
    return ident.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Longest identifiers first avoids accidental partial matches inside alternations */
export function sortPrefixesLongestFirst(prefixes: Iterable<string>): string[] {
    return [...new Set(prefixes)].sort((a, b) => b.length - a.length);
}

/**
 * Builds alternation-ready source for prefixes (underscore is word char in `\b`).
 */
export function buildPrefixAlternationSource(prefixKeys: Iterable<string>): string {
    const sorted = sortPrefixesLongestFirst(prefixKeys);
    return sorted.map(escapeRegExp).join('|');
}

export function unifiedRuntimePrefixes(
    metadataPrefixes: readonly string[],
    specPrefixes: Iterable<string>
): string[] {
    return sortPrefixesLongestFirst([...metadataPrefixes, ...specPrefixes]);
}

export function dotCompletionLineSuffixRegex(alternationSource: string): RegExp {
    return new RegExp(`(\\b(${alternationSource}))\\.$`);
}

export function hoverTokenGlobRegex(alternationSource: string): RegExp {
    return new RegExp(`\\b(${alternationSource})\\.([\\w]+)(?:\\(([^)]*)\\))?`, 'g');
}

export const metadataPrefixes: string[] = [...rawMetadata.prefixes];
