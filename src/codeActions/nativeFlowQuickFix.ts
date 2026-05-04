import * as vscode from 'vscode';
import {
    identifierFromUnresolvedDiagnostic,
    mergeNativeFlowImportEditsForDocument,
    normalizeImportQuote
} from '../imports/mergeNativeFlowImport';
import { resolveEffectivePackageSpecifier } from '../imports/resolvePackageSpecifier';
import { metadataPrefixes } from '../prefixes';
import { defaultPackageNamesFromConfig } from '../nativeFlowPackageNames';
import { JSX_LIKE_LANGUAGE_IDS } from '../supportedJsxLanguages';

const NATIVE_FLOW_PREFIXES = new Set(metadataPrefixes);

const CANNOT_FIND_TS_CODES = new Set<number | string>([2304, 2552, '2304', '2552']);

function diagnosticCodeValue(code: vscode.Diagnostic['code']): string | number | undefined {
    if (typeof code === 'number' || typeof code === 'string') {
        return code;
    }
    if (code && typeof code === 'object' && 'value' in code) {
        const v = (code as { value: unknown }).value;
        if (typeof v === 'number' || typeof v === 'string') {
            return v;
        }
    }
    return undefined;
}

export function registerNativeFlowQuickFixes(context: vscode.ExtensionContext): void {
    const languages = JSX_LIKE_LANGUAGE_IDS;

    const provider: vscode.CodeActionProvider = {
        provideCodeActions(
            document: vscode.TextDocument,
            range: vscode.Range | vscode.Selection,
            context: vscode.CodeActionContext,
            token: vscode.CancellationToken
        ): vscode.ProviderResult<(vscode.Command | vscode.CodeAction)[]> {
            void token;
            void range;
            const result: vscode.CodeAction[] = [];
            const attached = new Set<string>();

            for (const diagnostic of context.diagnostics) {
                const codeVal = diagnosticCodeValue(diagnostic.code);
                if (codeVal === undefined || !CANNOT_FIND_TS_CODES.has(codeVal)) {
                    continue;
                }

                const name = identifierFromUnresolvedDiagnostic(diagnostic);
                if (!name || !NATIVE_FLOW_PREFIXES.has(name) || attached.has(name)) {
                    continue;
                }

                const folder = vscode.workspace.getWorkspaceFolder(document.uri);
                const configured = defaultPackageNamesFromConfig(folder);
                const specifier = resolveEffectivePackageSpecifier(document.getText(), configured);
                const packageName =
                    specifier ?? (configured.find((s) => s.length > 0) ?? 'nativeflowcss');
                const quote = normalizeImportQuote(folder ?? undefined);
                const edits = mergeNativeFlowImportEditsForDocument(document, [name], packageName, quote);

                if (edits.length === 0) {
                    continue;
                }

                const action = new vscode.CodeAction(
                    `Add "${name}" to nativeflowcss import`,
                    vscode.CodeActionKind.QuickFix
                );
                action.diagnostics = [diagnostic];
                action.edit = new vscode.WorkspaceEdit();
                action.edit.set(document.uri, edits);
                action.isPreferred = true;
                result.push(action);
                attached.add(name);
            }

            return result.length > 0 ? result : undefined;
        }
    };

    context.subscriptions.push(
        vscode.languages.registerCodeActionsProvider(languages, provider, {
            providedCodeActionKinds: [vscode.CodeActionKind.QuickFix]
        })
    );
}
