import { metadata as rawMetadata } from './metadata';
import type { NativeFlowSpecs } from './specs/loadNativeFlowSpecs';

const metadata = rawMetadata as {
    colors: Record<string, string>;
    spacing: Record<string, number>;
    prefixes: string[];
};

export function parseNativeFlowArgs(argsText: string): Array<string | number> {
    const args: Array<string | number> = [];
    if (!argsText) {
        return args;
    }

    let current = '';
    let inQuote: '"' | '\'' | null = null;
    let escaping = false;

    const pushArg = () => {
        const trimmed = current.trim();
        current = '';
        if (trimmed.length === 0) {
            return;
        }

        const asNumber = Number(trimmed);
        if (!Number.isNaN(asNumber)) {
            args.push(asNumber);
            return;
        }

        args.push(trimmed);
    };

    for (let i = 0; i < argsText.length; i += 1) {
        const char = argsText[i];

        if (escaping) {
            current += char;
            escaping = false;
            continue;
        }

        if (inQuote) {
            if (char === '\\') {
                escaping = true;
                continue;
            }
            if (char === inQuote) {
                inQuote = null;
                continue;
            }
            current += char;
            continue;
        }

        if (char === '"' || char === '\'') {
            inQuote = char;
            continue;
        }

        if (char === ',') {
            pushArg();
            continue;
        }

        current += char;
    }

    pushArg();

    return args;
}

export function resolveNativeFlowStyle(
    prefix: string,
    key: string,
    args: Array<string | number>,
    specs: NativeFlowSpecs | null
): Record<string, unknown> | null {
    const specGroup = specs?.[prefix];
    if (specGroup) {
        const entry = specGroup[key];
        if (entry !== undefined) {
            if (typeof entry === 'function') {
                try {
                    return entry(...args) as Record<string, unknown>;
                } catch {
                    return null;
                }
            }

            if (typeof entry === 'object' && entry !== null) {
                return entry as Record<string, unknown>;
            }
        }
    }

    return getFallbackStylePreview(prefix, key, args);
}

function getFallbackStylePreview(
    prefix: string,
    key: string,
    args: Array<string | number>
): Record<string, unknown> | null {
    if (prefix === 'p' || prefix === 'm') {
        const type = key.endsWith('_') ? key.slice(0, -1) : key.split('_')[0];
        const suffixKey = key.endsWith('_') ? undefined : key.split('_')[1];
        const rawValue =
            suffixKey !== undefined
                ? metadata.spacing[suffixKey]
                : args.length > 0
                  ? resolveSpacingValue(args[0])
                  : undefined;

        if (rawValue !== undefined) {
            const prop = prefix === 'p' ? 'padding' : 'margin';
            if (type === prefix) return { [prop]: rawValue };
            if (type === `${prefix}x`) return { [`${prop}Horizontal`]: rawValue };
            if (type === `${prefix}y`) return { [`${prop}Vertical`]: rawValue };
            return { [`${prop}${type.slice(1).toUpperCase()}`]: rawValue };
        }
    }

    if (key.includes('color_')) {
        const colorKey = key.split('color_').pop();
        const color =
            typeof colorKey === 'string' && colorKey.length > 0
                ? metadata.colors[colorKey]
                : undefined;
        if (color) {
            if (prefix === 'text') return { color };
            if (prefix === 'bdr') return { borderColor: color };
        }
    }

    return null;
}

function resolveSpacingValue(value: string | number): number | undefined {
    if (typeof value === 'number') {
        return value;
    }

    const direct = metadata.spacing[value];
    if (direct !== undefined) {
        return direct;
    }

    const parsed = Number(value);
    if (!Number.isNaN(parsed)) {
        return parsed;
    }

    return undefined;
}
