import * as vscode from 'vscode';
import { collectPaletteColorInformation } from './colors/documentColors';
import { registerNativeFlowColorDecorations } from './colors/nativeFlowColorDecorations';
import { registerNativeFlowHoverHighlight } from './colors/nativeFlowHoverHighlight';
import { registerNativeFlowQuickFixes } from './codeActions/nativeFlowQuickFix';
import {
    NATIVE_FLOW_COMPLETION_TRIGGERS,
    provideNativeFlowCompletions,
    resolveAlternationSourceForDoc,
    resolveSpecsForDoc
} from './completion/nativeFlowCompletion';
import { anyWorkspaceFolderUsesNativeFlow } from './detectWorkspaceVscode';
import { getNativeFlowHoverAtCharacter } from './hover/nativeFlowHover';
import { registerNativeFlowDiagnostics } from './validation/nativeFlowDiagnostics';
import { JSX_LIKE_LANGUAGE_IDS } from './supportedJsxLanguages';

export function activate(context: vscode.ExtensionContext): void {
    const workspaces = vscode.workspace.workspaceFolders ?? [];
    if (workspaces.length === 0) {
        return;
    }

    const enabled = vscode.workspace.getConfiguration('nativeflowcss').get<boolean>('enabled', true);
    if (!enabled) {
        return;
    }

    const packageNames =
        vscode.workspace.getConfiguration('nativeflowcss').get<string[]>('packageNames') ?? ['nativeflowcss'];

    const usesNativeFlow = anyWorkspaceFolderUsesNativeFlow(workspaces, packageNames);
    if (!usesNativeFlow) {
        return;
    }

    console.log('[nativeflowcss] IntelliSense activated for workspace');

    const completionProvider = vscode.languages.registerCompletionItemProvider(
        JSX_LIKE_LANGUAGE_IDS,
        {
            provideCompletionItems(
                document: vscode.TextDocument,
                position: vscode.Position,
                _token: vscode.CancellationToken,
                context: vscode.CompletionContext
            ): vscode.ProviderResult<vscode.CompletionItem[]> {
                void _token;
                const folders = vscode.workspace.workspaceFolders ?? [];
                return provideNativeFlowCompletions(document, position, context, folders);
            }
        },
        ...NATIVE_FLOW_COMPLETION_TRIGGERS
    );

    const hoverProvider = vscode.languages.registerHoverProvider(JSX_LIKE_LANGUAGE_IDS, {
        provideHover(document: vscode.TextDocument, position: vscode.Position): vscode.ProviderResult<vscode.Hover> {
            const folders = vscode.workspace.workspaceFolders ?? [];
            const specs = resolveSpecsForDoc(document, folders);
            const alternationSource = resolveAlternationSourceForDoc(document, folders);
            const line = document.lineAt(position.line).text;
            return getNativeFlowHoverAtCharacter(line, position.character, specs, alternationSource, document.uri);
        }
    });

    const colorProvider = vscode.languages.registerColorProvider(JSX_LIKE_LANGUAGE_IDS, {
        provideDocumentColors(document: vscode.TextDocument): vscode.ProviderResult<vscode.ColorInformation[]> {
            return collectPaletteColorInformation(document);
        },
        provideColorPresentations(): vscode.ColorPresentation[] {
            return [];
        }
    });

    registerNativeFlowDiagnostics(context);
    registerNativeFlowQuickFixes(context);
    registerNativeFlowColorDecorations(context);
    registerNativeFlowHoverHighlight(context, (document) => {
        const folders = vscode.workspace.workspaceFolders ?? [];
        return resolveAlternationSourceForDoc(document, folders);
    });

    context.subscriptions.push(completionProvider, hoverProvider, colorProvider);
}

export function deactivate(): void {
    /* empty */
}
