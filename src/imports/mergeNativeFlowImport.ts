import * as vscode from 'vscode';
import {
    findNamedImportFromModule,
    findSyntheticImportInsertionOffset,
    identifierFromUnresolvedIdentifierMessage,
    listsEqualNormalized,
    parseNamedImportIdentifiers
} from './mergeNativeFlowImportCore';

export function identifierFromUnresolvedDiagnostic(diagnostic: vscode.Diagnostic): string | undefined {
    return identifierFromUnresolvedIdentifierMessage(diagnostic.message);
}

export { identifierFromUnresolvedIdentifierMessage } from './mergeNativeFlowImportCore';
export type { NamedImportMatch } from './mergeNativeFlowImportCore';
export { findNamedImportFromModule, parseNamedImportIdentifiers, findSyntheticImportInsertionOffset } from './mergeNativeFlowImportCore';

export function normalizeImportQuote(workspaceFolder?: vscode.WorkspaceFolder): "'" | '"' {
    const typescript = vscode.workspace.getConfiguration('typescript', workspaceFolder);
    const javascript = vscode.workspace.getConfiguration('javascript', workspaceFolder);
    const tq =
        typescript.get<string>('preferences.quoteStyle') ?? javascript.get<string>('preferences.quoteStyle');
    return tq === 'single' ? "'" : '"';
}

/** Text edits that ensure named symbols appear in a NativeFlow CSS import statement */
export function mergeNativeFlowImportEditsForDocument(
    document: vscode.TextDocument,
    symbolsToEnsure: readonly string[],
    packageName: string,
    quote: "'" | '"'
): vscode.TextEdit[] {
    const src = document.getText();
    const valid = [
        ...new Set(symbolsToEnsure.filter((s) => /^[a-zA-Z_$][a-zA-Z0-9_$]*$/u.test(s)))
    ];
    valid.sort();

    if (valid.length === 0) {
        return [];
    }

    const hit = findNamedImportFromModule(src, packageName);
    const eolChar = document.eol === vscode.EndOfLine.CRLF ? '\r\n' : '\n';

    if (!hit) {
        const insertOffset = findSyntheticImportInsertionOffset(src);
        const innerText = valid.map((s) => `  ${s},`).join(eolChar);
        const importBlock = [`import {`, innerText, `} from ${quote}${packageName}${quote};`, ``].join(eolChar);
        return [vscode.TextEdit.insert(document.positionAt(insertOffset), importBlock)];
    }

    const innerExisting =
        hit.braceInnerStartOffset <= hit.braceInnerEndOffset
            ? src.slice(hit.braceInnerStartOffset, hit.braceInnerEndOffset)
            : '';

    const existingIdentifiers = parseNamedImportIdentifiers(innerExisting);
    const merged = [...new Set([...existingIdentifiers, ...valid])].sort();

    if (listsEqualNormalized(merged, existingIdentifiers)) {
        return [];
    }

    const replacementInnerText = merged.map((s) => `  ${s},`).join(eolChar);

    return [
        vscode.TextEdit.replace(
            new vscode.Range(
                document.positionAt(hit.braceInnerStartOffset),
                document.positionAt(hit.braceInnerEndOffset)
            ),
            replacementInnerText
        )
    ];
}
