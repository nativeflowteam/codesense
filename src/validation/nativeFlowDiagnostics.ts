import * as vscode from 'vscode';
import { buildPrefixAlternationSource, metadataPrefixes, unifiedRuntimePrefixes } from '../prefixes';
import { parseNativeFlowArgs, resolveNativeFlowStyle } from '../styleResolve';
import { resolveSpecsForDoc } from '../completion/nativeFlowCompletion';
import { jsxLikeLanguageIds } from '../supportedJsxLanguages';

const DIAGNOSTIC_OWNER = 'nativeflowcss-validation';

const DEBOUNCE_MS = 250;

function diagnosticRange(document: vscode.TextDocument, startOff: number, endOff: number): vscode.Range {
    const a = Math.min(startOff, endOff);
    const b = Math.max(startOff, endOff);
    return new vscode.Range(document.positionAt(a), document.positionAt(b));
}

/**
 * Parses `utility` / `utility(args)` fragment at start of `textSlice` (already offset after `'PREFIX.'`).
 */
function parsePostDotFragment(textSlice: string): {
    utilityKey: string;
    argsText?: string;
    fullLen: number;
} | undefined {
    const keyM = /^([\w]+)/.exec(textSlice);
    if (!keyM) {
        return undefined;
    }
    const utilityKey = keyM[1];
    let consumed = utilityKey.length;
    let argsText: string | undefined;

    const restAfterKey = textSlice.slice(consumed);
    if (restAfterKey.startsWith('(')) {
        const close = textSlice.indexOf(')', consumed);
        if (close === -1) {
            /** Unclosed '(' — skip reporting unknown key to avoid arguing while typing */
            return undefined;
        }
        argsText = textSlice.slice(consumed + 1, close);
        consumed = close + 1;
    }

    return { utilityKey, argsText, fullLen: consumed };
}

/** Collect diagnostics for incomplete / unknown NativeFlow `prefix.key` usages */
export function registerNativeFlowDiagnostics(context: vscode.ExtensionContext): vscode.DiagnosticCollection {
    const diagnostics = vscode.languages.createDiagnosticCollection(DIAGNOSTIC_OWNER);

    let timer: NodeJS.Timeout | undefined;

    const disposeTimer = () => {
        if (timer !== undefined) {
            clearTimeout(timer);
            timer = undefined;
        }
    };

    const runPass = (): void => {
        timer = undefined;
        if (!vscode.workspace.getConfiguration('nativeflowcss').get<boolean>('validationEnabled', true)) {
            diagnostics.clear();
            return;
        }

        for (const editor of vscode.window.visibleTextEditors) {
            if (!jsxLikeLanguageIds.has(editor.document.languageId)) {
                diagnostics.delete(editor.document.uri);
                continue;
            }

            try {
                validateDocument(editor.document, diagnostics);
            } catch {
                diagnostics.delete(editor.document.uri);
            }
        }
    };

    const scheduleDiagnostics = (): void => {
        if (!vscode.workspace.getConfiguration('nativeflowcss').get<boolean>('validationEnabled', true)) {
            diagnostics.clear();
            return;
        }
        disposeTimer();
        timer = setTimeout(runPass, DEBOUNCE_MS);
    };

    context.subscriptions.push(diagnostics);
    context.subscriptions.push(new vscode.Disposable(disposeTimer));

    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument((ev) => {
            if (!jsxLikeLanguageIds.has(ev.document.languageId)) {
                return;
            }
            scheduleDiagnostics();
        })
    );

    context.subscriptions.push(
        vscode.workspace.onDidOpenTextDocument((document) => {
            if (!jsxLikeLanguageIds.has(document.languageId)) {
                return;
            }
            scheduleDiagnostics();
        })
    );

    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration((event) => {
            if (
                event.affectsConfiguration('nativeflowcss.validationEnabled') ||
                event.affectsConfiguration('nativeflowcss.packageNames')
            ) {
                disposeTimer();
                runPass();
            }
        })
    );

    context.subscriptions.push(vscode.window.onDidChangeVisibleTextEditors(() => scheduleDiagnostics()));

    runPass();

    return diagnostics;
}

function validateDocument(document: vscode.TextDocument, collection: vscode.DiagnosticCollection): void {
    const folders = vscode.workspace.workspaceFolders ?? [];
    if (
        folders.length === 0 ||
        document.lineCount > 4000 ||
        document.getText().length > 750_000 ||
        !jsxLikeLanguageIds.has(document.languageId)
    ) {
        collection.delete(document.uri);
        return;
    }

    const text = document.getText();
    const specs = resolveSpecsForDoc(document, folders);
    const specKeys = specs ? Object.keys(specs) : [];
    const allPrefixes = unifiedRuntimePrefixes(metadataPrefixes, specKeys);
    const alt = buildPrefixAlternationSource(allPrefixes);

    const diags: vscode.Diagnostic[] = [];
    const re = new RegExp(`\\b(?:(${alt}))\\.`, 'g');

    let match: RegExpExecArray | null;
    while ((match = re.exec(text))) {
        const prefix = match[1];
        /** Index immediately after `'PREFIX.'` */
        const idxAfterDot = match.index + match[0].length;
        const nextChar = idxAfterDot < text.length ? text.charAt(idxAfterDot) : '';

        if (!/[a-zA-Z0-9_]/.test(nextChar)) {
            const inc = new vscode.Diagnostic(
                diagnosticRange(document, idxAfterDot - 1, idxAfterDot),
                `Incomplete NativeFlow property — add a utility key after '${prefix}'.`,
                vscode.DiagnosticSeverity.Error
            );
            inc.source = DIAGNOSTIC_OWNER;
            diags.push(inc);
            continue;
        }

        const tail = text.slice(idxAfterDot);
        const parsed = parsePostDotFragment(tail);
        if (!parsed) {
            const inc2 = new vscode.Diagnostic(
                diagnosticRange(document, idxAfterDot - 1, idxAfterDot),
                `Incomplete NativeFlow property — add a utility key after '${prefix}'.`,
                vscode.DiagnosticSeverity.Error
            );
            inc2.source = DIAGNOSTIC_OWNER;
            diags.push(inc2);
            continue;
        }

        const args = parsed.argsText !== undefined ? parseNativeFlowArgs(parsed.argsText) : [];
        const style = resolveNativeFlowStyle(prefix, parsed.utilityKey, args, specs);
        if (!style) {
            const tokEnd = idxAfterDot + parsed.fullLen;
            const unk = new vscode.Diagnostic(
                diagnosticRange(document, match.index, tokEnd),
                `Unknown NativeFlow utility '${prefix}.${parsed.utilityKey}'.`,
                vscode.DiagnosticSeverity.Error
            );
            unk.source = DIAGNOSTIC_OWNER;
            diags.push(unk);
        }
    }

    collection.set(document.uri, diags);
}
