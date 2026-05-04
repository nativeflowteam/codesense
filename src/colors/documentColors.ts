import * as vscode from 'vscode';
import { extractPaletteSuffixFromToken, paletteColors } from '../palette';

const COLOR_HINT_PREFIX_SOURCES = '\\b(?:text|bdr|fx|shadow|decoration)\\.([\\w_]+)\\b';

/**
 * Parses #RRGGBB or ##RRGGBB into display color channels.
 */
export function parseHexToColor(hexInput: string): vscode.Color | undefined {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hexInput);
    return result
        ? new vscode.Color(
              parseInt(result[1], 16) / 255,
              parseInt(result[2], 16) / 255,
              parseInt(result[3], 16) / 255,
              1
          )
        : undefined;
}

/**
 * Palette-backed color spans (static tokens only — excludes `*_(` dynamic calls).
 */
export function collectPaletteColorInformation(document: vscode.TextDocument): vscode.ColorInformation[] {
    const colors: vscode.ColorInformation[] = [];
    const text = document.getText();
    const re = new RegExp(COLOR_HINT_PREFIX_SOURCES, 'g');
    let match: RegExpExecArray | null;
    while ((match = re.exec(text))) {
        const spanEndIdx = match.index + match[0].length;
        if (spanEndIdx < text.length && text.charAt(spanEndIdx) === '(') {
            continue;
        }

        const token = match[1];
        const paletteKey = extractPaletteSuffixFromToken(token);
        const hex = paletteColors[paletteKey ?? ''];
        if (!hex) {
            continue;
        }

        const startPos = document.positionAt(match.index);
        const endPos = document.positionAt(match.index + match[0].length);
        const color = parseHexToColor(hex);
        if (!color) {
            continue;
        }
        colors.push(new vscode.ColorInformation(new vscode.Range(startPos, endPos), color));
    }
    return colors;
}
