import * as vscode from 'vscode';
import { metadataPrefixes } from '../prefixes';

export type NativeFlowSpecs = Record<string, Record<string, unknown>>;

const specCache = new Map<string, NativeFlowSpecs | null>();

function cacheKey(workspaceFolderFsPath: string, packageNames: string[]): string {
    return `${workspaceFolderFsPath}\0${packageNames.join('\0')}`;
}

export function clearNativeFlowSpecCache(): void {
    specCache.clear();
}

export function resolvePackageModule(workspaceFolderFsPath: string, packageNames: string[]): Record<string, unknown> | undefined {
    for (const name of packageNames) {
        if (!name.trim()) {
            continue;
        }
        try {
            const resolvedPath = require.resolve(name, {
                paths: [workspaceFolderFsPath]
            });
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            const moduleExports = require(resolvedPath) as unknown;
            const nativeflow =
                typeof moduleExports === 'object' && moduleExports !== null
                    ? (moduleExports as { default?: Record<string, unknown> }).default ??
                      (moduleExports as Record<string, unknown>)
                    : null;
            if (nativeflow && typeof nativeflow === 'object') {
                return nativeflow as Record<string, unknown>;
            }
        } catch {
            continue;
        }
    }
    return undefined;
}

/**
 * Loads style maps grouped by NativeFlow prefixes for a workspace folder root.
 */
export function loadNativeFlowSpecsFromFolder(
    workspaceFolderFsPath: string,
    packageNames: string[]
): NativeFlowSpecs | null {
    const names = packageNames.length > 0 ? packageNames : ['nativeflowcss'];
    const ck = cacheKey(workspaceFolderFsPath, names);
    const hit = specCache.get(ck);
    if (hit !== undefined) {
        return hit;
    }

    const resolvedModule = resolvePackageModule(workspaceFolderFsPath, names);
    if (!resolvedModule) {
        specCache.set(ck, null);
        return null;
    }

    const specs: NativeFlowSpecs = {};
    for (const prefix of metadataPrefixes) {
        const group = resolvedModule[prefix];
        if (group && typeof group === 'object') {
            specs[prefix] = group as Record<string, unknown>;
        }
    }

    const result = Object.keys(specs).length > 0 ? specs : null;
    specCache.set(ck, result);
    return result;
}

/** Resolve order: owning workspace folder first, then remainder */
export function orderedWorkspaceFolders(
    documentUri: vscode.Uri,
    workspaceFolders: readonly vscode.WorkspaceFolder[]
): vscode.WorkspaceFolder[] {
    const preferred = vscode.workspace.getWorkspaceFolder(documentUri);
    const out: vscode.WorkspaceFolder[] = [];
    const seen = new Set<string>();

    if (preferred) {
        out.push(preferred);
        seen.add(preferred.uri.toString());
    }
    for (const folder of workspaceFolders) {
        if (!seen.has(folder.uri.toString())) {
            out.push(folder);
            seen.add(folder.uri.toString());
        }
    }
    return out;
}

/** Resolve packageNames from folder-scoped config with global fallback */
function packageNamesForFolder(
    folder: vscode.WorkspaceFolder,
    fallbackNames: readonly string[]
): string[] {
    const configured = vscode.workspace.getConfiguration('nativeflowcss', folder).get<string[]>('packageNames');
    return configured?.length ? configured : [...fallbackNames];
}

/**
 * Loads NativeFlow specs for the document workspace package (supports monorepos).
 */
export function loadNativeFlowSpecsForDocument(
    documentUri: vscode.Uri,
    workspaceFolders: readonly vscode.WorkspaceFolder[],
    fallbackPackageNames: string[]
): NativeFlowSpecs | null {
    if (workspaceFolders.length === 0) {
        return null;
    }

    const ordered = orderedWorkspaceFolders(documentUri, workspaceFolders);
    const globals = vscode.workspace.getConfiguration('nativeflowcss').get<string[]>('packageNames');
    const defaultNames =
        globals && globals.length > 0
            ? globals
            : fallbackPackageNames.length > 0
              ? [...fallbackPackageNames]
              : ['nativeflowcss'];

    for (const folder of ordered) {
        const names = packageNamesForFolder(folder, defaultNames);
        const specs = loadNativeFlowSpecsFromFolder(folder.uri.fsPath, names);
        if (specs) {
            return specs;
        }
    }
    return null;
}
