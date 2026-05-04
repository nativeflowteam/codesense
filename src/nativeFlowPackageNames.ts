import * as vscode from 'vscode';

export function defaultPackageNamesFromConfig(workspaceFolder?: vscode.WorkspaceFolder): string[] {
    const names = vscode.workspace.getConfiguration('nativeflowcss', workspaceFolder).get<string[]>('packageNames');
    return names && names.length > 0 ? names : ['nativeflowcss'];
}
