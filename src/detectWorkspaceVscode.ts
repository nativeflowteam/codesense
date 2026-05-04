import * as vscode from 'vscode';
import { detectNativeFlowCssWorkspaceFolder } from './detectWorkspaceDependency';

export function anyWorkspaceFolderUsesNativeFlow(
    folders: readonly vscode.WorkspaceFolder[],
    packageNames: readonly string[]
): boolean {
    if (folders.length === 0) {
        return false;
    }
    const names = packageNames.filter((name) => name.trim().length > 0);

    /** Fall back keeps discovery working before settings contribute */
    const effective = names.length ? names.map((name) => name.trim()) : ['nativeflowcss'];

    return folders.some((f) => detectNativeFlowCssWorkspaceFolder(f.uri.fsPath, effective));
}
