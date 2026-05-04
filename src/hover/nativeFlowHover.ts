import * as vscode from 'vscode';
import { extractPaletteSuffixFromToken, paletteColors } from '../palette';
import type { NativeFlowSpecs } from '../specs/loadNativeFlowSpecs';
import { parseNativeFlowArgs, resolveNativeFlowStyle } from '../styleResolve';
import { getNativeFlowTokenAtPosition } from './nativeFlowToken';

const HOVER_FIXED_WIDTH_PX = 420;
const HEX_COLOR_RE = /^#?([a-f\d]{6})$/i;

function escapeHtml(input: string): string {
    return input
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normalizeHexColor(input: unknown): string | undefined {
    if (typeof input !== 'string') {
        return undefined;
    }
    const trimmed = input.trim();
    const match = HEX_COLOR_RE.exec(trimmed);
    if (!match?.[1]) {
        return undefined;
    }
    return `#${match[1].toLowerCase()}`;
}

function resolveHoverSwatchHex(tokenKey: string, style: Record<string, unknown>): string | undefined {
    const paletteKey = extractPaletteSuffixFromToken(tokenKey);
    const paletteHex = paletteKey ? paletteColors[paletteKey] : undefined;
    if (paletteHex) {
        return paletteHex;
    }

    const commonColorProps = [
        'color',
        'backgroundColor',
        'borderColor',
        'shadowColor',
        'textDecorationColor'
    ] as const;
    for (const prop of commonColorProps) {
        const hex = normalizeHexColor(style[prop]);
        if (hex) {
            return hex;
        }
    }

    return undefined;
}

function fixedWidthContainerStyle(): string {
    return [
        `width:${HOVER_FIXED_WIDTH_PX}px`,
        `min-width:${HOVER_FIXED_WIDTH_PX}px`,
        `max-width:${HOVER_FIXED_WIDTH_PX}px`,
        'box-sizing:border-box',
        'overflow-wrap:anywhere',
        'word-break:break-word'
    ].join(';');
}

export function getNativeFlowHoverAtCharacter(
    line: string,
    character: number,
    specs: NativeFlowSpecs | null,
    alternationSource: string,
    configurationScope?: vscode.ConfigurationScope
): vscode.Hover | undefined {
    const token = getNativeFlowTokenAtPosition(line, character, alternationSource);
    if (!token) {
        return undefined;
    }

    const args = parseNativeFlowArgs(token.argsText ?? '');
    const style = resolveNativeFlowStyle(token.prefix, token.key, args, specs);
    if (!style) {
        return undefined;
    }

    const styleJson = JSON.stringify(style, null, 2);
    const fullToken = `${token.prefix}.${token.key}`;
    const hex = resolveHoverSwatchHex(token.key, style);

    const hoverStyle =
        vscode.workspace
            .getConfiguration('nativeflowcss', configurationScope)
            .get<'pastel' | 'json'>('hoverTooltipStyle', 'pastel');

    if (hoverStyle === 'json') {
        const markdown = new vscode.MarkdownString(
            [
                `<div style="${fixedWidthContainerStyle()}">`,
                '<div style="margin-bottom:6px;opacity:.9;"><strong>NativeFlow Token</strong></div>',
                `<pre style="margin:0;white-space:pre-wrap;">${escapeHtml(styleJson)}</pre>`,
                '</div>'
            ].join('')
        );
        markdown.supportHtml = true;
        return new vscode.Hover(markdown);
    }

    const markdown = new vscode.MarkdownString(
        [
            `<div style="${fixedWidthContainerStyle()}">`,
            `<div style="margin-bottom:10px;opacity:.85;white-space:normal;line-height:1.45;"><code style="white-space:normal;overflow-wrap:anywhere;word-break:break-word;">/* nativeflow prop ${escapeHtml(
                fullToken
            )} which provides ${escapeHtml(token.key)} from ${escapeHtml(token.prefix)} */</code>${
                hex
                    ? ` <span style="display:inline-block;vertical-align:middle;width:12px;height:12px;background:${hex};border:1px solid rgba(127,127,127,.45);margin-left:6px;"></span>`
                    : ''
            }</div>`,
            '<hr />',
            `<pre style="margin:0;white-space:pre-wrap;">${escapeHtml(styleJson)}</pre>`,
            '</div>'
        ].join('')
    );
    markdown.supportHtml = true;

    return new vscode.Hover(markdown);
}
