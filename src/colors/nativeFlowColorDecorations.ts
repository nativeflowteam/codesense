import * as vscode from 'vscode';
import { extractPaletteSuffixFromToken, paletteColors } from '../palette';
import { isJsxLikeLanguageId } from '../supportedJsxLanguages';

const STATIC_TOKEN_AFTER_DOT = /\b(?:text|bdr|fx|shadow|decoration)\.([\w_]+)/g;

/** Optional gutter-ish swatches for static palette literals (skipped for large buffers) */
export function registerNativeFlowColorDecorations(context: vscode.ExtensionContext): void {
    const decorationType = vscode.window.createTextEditorDecorationType({});
    context.subscriptions.push(decorationType);

    const throttleByDoc = new Map<string, ReturnType<typeof setTimeout>>();

    context.subscriptions.push(
        new vscode.Disposable(() => {
            throttleByDoc.forEach((t) => clearTimeout(t));
            throttleByDoc.clear();
        })
    );

    function refreshEditor(editor?: vscode.TextEditor): void {
        if (!editor) {
            for (const te of vscode.window.visibleTextEditors) {
                applyDecorations(te, decorationType);
            }
            return;
        }
        applyDecorations(editor, decorationType);
    }

    function scheduleRefresh(uri: vscode.Uri): void {
        const key = uri.toString();
        const prev = throttleByDoc.get(key);
        if (prev !== undefined) {
            clearTimeout(prev);
        }

        throttleByDoc.set(
            key,
            setTimeout(() => {
                throttleByDoc.delete(key);
                const editor =
                    vscode.window.visibleTextEditors.find((e) => e.document.uri.toString() === key) ??
                    vscode.window.activeTextEditor;
                if (!editor || editor.document.uri.toString() !== key) {
                    return;
                }
                applyDecorations(editor, decorationType);
            }, 200)
        );
    }

    refreshEditor(vscode.window.activeTextEditor ?? undefined);

    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor((ed) => {
            refreshEditor(ed ?? undefined);
        })
    );

    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument((ev) => {
            if (isJsxLikeLanguageId(ev.document.languageId)) {
                scheduleRefresh(ev.document.uri);
            }
        })
    );

    for (const editor of vscode.window.visibleTextEditors) {
        applyDecorations(editor, decorationType);
    }
}

function applyDecorations(editor: vscode.TextEditor, decoType: vscode.TextEditorDecorationType): void {
    const doc = editor.document;

    if (doc.lineCount > 2500 || doc.getText().length > 400_000) {
        editor.setDecorations(decoType, []);
        return;
    }

    const text = doc.getText();
    STATIC_TOKEN_AFTER_DOT.lastIndex = 0;
    let m: RegExpExecArray | null;
    const options: vscode.DecorationOptions[] = [];

    while ((m = STATIC_TOKEN_AFTER_DOT.exec(text))) {
        const spanStart = m.index;

        /** Skip probable dynamic factories `fx.bg_color_(...)` */
        const afterIdx = spanStart + m[0].length;
        if (text.charAt(afterIdx) === '(') {
            continue;
        }

        const token = m[1];
        const paletteKey = extractPaletteSuffixFromToken(token);
        const hexRaw = paletteKey ? paletteColors[paletteKey] : undefined;
        const hexOpaque = hexRaw?.replace(/^#/u, '') ?? '';
        if (hexOpaque.length !== 6) {
            continue;
        }
        const r = Number.parseInt(hexOpaque.slice(0, 2), 16);
        const g = Number.parseInt(hexOpaque.slice(2, 4), 16);
        const b = Number.parseInt(hexOpaque.slice(4, 6), 16);
        if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) {
            continue;
        }

        const backdrop = `rgba(${r},${g},${b},0.18)`;
        const startPos = doc.positionAt(spanStart);
        const endPos = doc.positionAt(spanStart + m[0].length);
        const range = new vscode.Range(startPos, endPos);

        options.push({
            range,
            renderOptions: {
                light: {
                    before: {
                        width: '0.55em',
                        height: '0.55em',
                        border: '1px solid rgba(0,0,0,.25)',
                        backgroundColor: backdrop,
                        margin: '0.15em 0.25em 0 0'
                    }
                },
                dark: {
                    before: {
                        width: '0.55em',
                        height: '0.55em',
                        border: '1px solid rgba(255,255,255,.28)',
                        backgroundColor: backdrop,
                        margin: '0.15em 0.25em 0 0'
                    }
                }
            }
        });
    }

    editor.setDecorations(decoType, options);
}
