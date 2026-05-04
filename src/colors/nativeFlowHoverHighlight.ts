import * as vscode from 'vscode';
import { getNativeFlowTokenRangeInDocument } from '../hover/nativeFlowToken';
import { jsxLikeLanguageIds } from '../supportedJsxLanguages';

export function registerNativeFlowHoverHighlight(
    context: vscode.ExtensionContext,
    resolveAlternationSource: (document: vscode.TextDocument) => string
): void {
    const highlightDecoration = vscode.window.createTextEditorDecorationType({
        light: {
            backgroundColor: 'rgba(169, 196, 255, 0.14)',
            border: '1px solid rgba(130, 145, 170, 0.45)'
        },
        dark: {
            backgroundColor: 'rgba(153, 185, 255, 0.13)',
            border: '1px solid rgba(205, 220, 255, 0.35)'
        },
        rangeBehavior: vscode.DecorationRangeBehavior.ClosedClosed
    });
    context.subscriptions.push(highlightDecoration);

    const clearAll = () => {
        for (const editor of vscode.window.visibleTextEditors) {
            editor.setDecorations(highlightDecoration, []);
        }
    };

    const refreshEditor = (editor?: vscode.TextEditor) => {
        if (!editor) {
            clearAll();
            return;
        }

        if (!jsxLikeLanguageIds.has(editor.document.languageId)) {
            editor.setDecorations(highlightDecoration, []);
            return;
        }

        const cfg = vscode.workspace.getConfiguration('nativeflowcss', editor.document.uri);
        const enabled = cfg.get<boolean>('hoverHighlightEnabled', true);
        if (!enabled) {
            editor.setDecorations(highlightDecoration, []);
            return;
        }

        const sel = editor.selection.active;
        const alternationSource = resolveAlternationSource(editor.document);
        const token = getNativeFlowTokenRangeInDocument(editor.document, sel, alternationSource);
        if (!token) {
            editor.setDecorations(highlightDecoration, []);
            return;
        }

        editor.setDecorations(highlightDecoration, [{ range: token.range }]);
    };

    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor((editor) => {
            refreshEditor(editor);
        })
    );

    context.subscriptions.push(
        vscode.window.onDidChangeTextEditorSelection((event) => {
            refreshEditor(event.textEditor);
        })
    );

    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument((event) => {
            const editor = vscode.window.visibleTextEditors.find(
                (te) => te.document.uri.toString() === event.document.uri.toString()
            );
            if (editor) {
                refreshEditor(editor);
            }
        })
    );

    refreshEditor(vscode.window.activeTextEditor);
}
