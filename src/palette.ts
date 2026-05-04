import { metadata as rawMetadata } from './metadata';

/** Shared palette keyed by Tailwind-aligned token suffix (e.g. slate_500) */
export const paletteColors = rawMetadata.colors as Record<string, string>;

const COLOR_TOKEN_PREFIXES = [
    'color_',
    'b_color_',
    'l_color_',
    'r_color_',
    't_color_',
    's_color_',
    'e_color_',
    'bg_color_',
    'tint_',
    'overlay_',
    'shadow_color_'
];

/**
 * Maps a NativeFlow utility key like `bg_color_slate_500` → palette suffix `slate_500`.
 */
export function extractPaletteSuffixFromToken(token: string): string | undefined {
    for (const p of COLOR_TOKEN_PREFIXES) {
        if (token.startsWith(p)) {
            const key = token.slice(p.length);
            return key.length > 0 ? key : undefined;
        }
    }

    return undefined;
}

/** Hex lookup for gutter swatches / document colors (no `#` normalization for keys) */
export function getHexFromPalette(hexMap: Record<string, string>, colorKey?: string): string | undefined {
    if (!colorKey) {
        return undefined;
    }
    return hexMap[colorKey];
}
