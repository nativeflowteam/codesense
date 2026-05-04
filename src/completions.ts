import * as vscode from 'vscode';
import { metadata } from './metadata';
import type { NativeFlowSpecs } from './specs/loadNativeFlowSpecs';
import { extractPaletteSuffixFromToken, paletteColors } from './palette';

function embellishPaletteCompletionItem(label: string, item: vscode.CompletionItem): void {
    const colorKey = extractPaletteSuffixFromToken(label);
    if (!colorKey) {
        return;
    }
    const color = paletteColors[colorKey];
    if (!color) {
        return;
    }
    item.kind = vscode.CompletionItemKind.Color;
    item.detail = `Color: ${color}`;
    item.documentation = color;
}

function pushSyntheticCompletionsForPrefix(prefix: string, seen: Set<string>, out: vscode.CompletionItem[]): void {
    const pushUnique = (
        label: string,
        kind: vscode.CompletionItemKind,
        opts?: { detail?: string; documentation?: string | vscode.MarkdownString }
    ) => {
        if (seen.has(label)) {
            return;
        }
        seen.add(label);
        const item = new vscode.CompletionItem(label, kind);
        if (opts?.detail !== undefined) {
            item.detail = opts.detail;
        }
        if (opts?.documentation !== undefined) {
            item.documentation = opts.documentation;
        }
        embellishPaletteCompletionItem(label, item);
        out.push(item);
    };

    switch (prefix) {
        case 'p':
        case 'm': {
            const spacingTypes =
                prefix === 'p'
                    ? ['p', 'px', 'py', 'pt', 'pr', 'pb', 'pl', 'ps', 'pe']
                    : ['m', 'mx', 'my', 'mt', 'mr', 'mb', 'ml', 'ms', 'me'];
            for (const type of spacingTypes) {
                for (const key of Object.keys(metadata.spacing)) {
                    const label = `${type}_${key}`;
                    pushUnique(label, vscode.CompletionItemKind.Property, {
                        detail: prefix === 'p' ? 'NativeFlow Padding' : 'NativeFlow Margin',
                        documentation: new vscode.MarkdownString(`Value: ${metadata.spacing[key]}px`)
                    });
                }
                pushUnique(`${type}_`, vscode.CompletionItemKind.Function, undefined);
            }
            break;
        }
        case 'bdr':
            for (const colorKey of Object.keys(metadata.colors)) {
                for (const type of ['color', 'b_color', 'l_color', 'r_color', 't_color', 's_color', 'e_color']) {
                    pushUnique(`${type}_${colorKey}`, vscode.CompletionItemKind.Color, {
                        detail: `Border Color: ${metadata.colors[colorKey]}`,
                        documentation: metadata.colors[colorKey]
                    });
                }
            }
            for (const type of ['w', 'b_w', 'l_w', 'r_w', 't_w', 's_w', 'e_w']) {
                for (const w of [1, 2, 3, 4, 5]) {
                    pushUnique(`${type}_${w}`, vscode.CompletionItemKind.Property);
                }
                pushUnique(`${type}_`, vscode.CompletionItemKind.Function, undefined);
            }
            {
                const roundedTypes = [
                    'rounded',
                    'rounded_s',
                    'rounded_e',
                    'rounded_t',
                    'rounded_r',
                    'rounded_b',
                    'rounded_l',
                    'rounded_ss',
                    'rounded_se',
                    'rounded_ee',
                    'rounded_es',
                    'rounded_tl',
                    'rounded_tr',
                    'rounded_br',
                    'rounded_bl'
                ];
                const roundedSizes = ['none', 'sm', '', 'md', 'lg', 'xl', '2xl', '3xl', 'full'];
                for (const type of roundedTypes) {
                    for (const size of roundedSizes) {
                        const label = size ? `${type}_${size}` : type;
                        pushUnique(label, vscode.CompletionItemKind.Property);
                    }
                    pushUnique(`${type}_`, vscode.CompletionItemKind.Function, undefined);
                }
            }
            break;
        case 'text':
            for (const colorKey of Object.keys(metadata.colors)) {
                pushUnique(`color_${colorKey}`, vscode.CompletionItemKind.Color, {
                    documentation: metadata.colors[colorKey]
                });
            }
            for (const size of ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl']) {
                pushUnique(`fs_${size}`, vscode.CompletionItemKind.Property);
            }
            for (const weight of [
                'thin',
                'extralight',
                'light',
                'normal',
                'medium',
                'semibold',
                'bold',
                'extrabold',
                'black'
            ]) {
                pushUnique(`weight_${weight}`, vscode.CompletionItemKind.Property);
            }
            break;
        case 'flex':
            for (const f of [
                'f_1',
                'row',
                'col',
                'row_reverse',
                'col_reverse',
                'wrap',
                'nowrap',
                'wrap_reverse',
                'grow',
                'grow_0',
                'shrink',
                'shrink_0'
            ]) {
                pushUnique(f, vscode.CompletionItemKind.Property);
            }
            break;
        case 'justify':
            for (const j of ['center', 'start', 'end', 'between', 'around', 'evenly']) {
                pushUnique(j, vscode.CompletionItemKind.Property);
            }
            break;
        case 'align':
            for (const a of [
                'center',
                'start',
                'end',
                'stretch',
                'baseline',
                'items_center',
                'items_start',
                'items_end',
                'items_stretch',
                'items_baseline',
                'self_auto',
                'self_start',
                'self_end',
                'self_center',
                'self_stretch',
                'self_baseline'
            ]) {
                pushUnique(a, vscode.CompletionItemKind.Property);
            }
            break;
        default:
            break;
    }
}

/** Library-first completions augmented with synthesized tokens when overlapping keys are sparse */
export function getCompletionsForPrefix(prefix: string, specs: NativeFlowSpecs | null): vscode.CompletionItem[] {
    const items: vscode.CompletionItem[] = [];
    const seen = new Set<string>();

    const specGroup = specs?.[prefix];
    if (specGroup) {
        for (const [key, value] of Object.entries(specGroup)) {
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            const isFunction = typeof value === 'function';
            const colorKey = extractPaletteSuffixFromToken(key);
            const kind = isFunction
                ? vscode.CompletionItemKind.Function
                : colorKey && paletteColors[colorKey]
                  ? vscode.CompletionItemKind.Color
                  : vscode.CompletionItemKind.Property;

            const item = new vscode.CompletionItem(key, kind);
            if (colorKey && paletteColors[colorKey]) {
                item.detail = `Color: ${paletteColors[colorKey]}`;
                item.documentation = paletteColors[colorKey];
            }

            items.push(item);
        }
    }

    const beforeSynth = seen.size;
    pushSyntheticCompletionsForPrefix(prefix, seen, items);
    void beforeSynth;

    return items;
}
