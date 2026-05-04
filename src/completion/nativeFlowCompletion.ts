import * as vscode from 'vscode';
import { getCompletionsForPrefix } from '../completions';
import { buildPrefixAlternationSource, escapeRegExp, metadataPrefixes, unifiedRuntimePrefixes } from '../prefixes';
import { mergeNativeFlowImportEditsForDocument, normalizeImportQuote } from '../imports/mergeNativeFlowImport';
import { resolveEffectivePackageSpecifier } from '../imports/resolvePackageSpecifier';
import { loadNativeFlowSpecsForDocument, type NativeFlowSpecs } from '../specs/loadNativeFlowSpecs';
import { defaultPackageNamesFromConfig } from '../nativeFlowPackageNames';

/** Fire completion while typing identifiers (not only after '.') */
export const NATIVE_FLOW_COMPLETION_TRIGGERS = [
    ...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_.'.split('')
];

const MAX_FLATTENED_SUGGESTIONS = 240;

const PER_PREFIX_CAP = 90;

export function attachImportEditsForPrefix(
    items: vscode.CompletionItem[],
    document: vscode.TextDocument,
    importSymbol: string
): vscode.CompletionItem[] {
    const folder = vscode.workspace.getWorkspaceFolder(document.uri);
    const configured = defaultPackageNamesFromConfig(folder);
    const specifier = resolveEffectivePackageSpecifier(document.getText(), configured);
    const packageName =
        specifier ?? (configured.find((s) => s.length > 0) ?? 'nativeflowcss');
    const quote = normalizeImportQuote(folder ?? undefined);

    const edits = mergeNativeFlowImportEditsForDocument(document, [importSymbol], packageName, quote);
    if (!edits.length) {
        return items;
    }

    for (const item of items) {
        item.additionalTextEdits = edits;
    }
    return items;
}

export function resolveSpecsForDoc(
    document: vscode.TextDocument,
    folders: readonly vscode.WorkspaceFolder[]
): NativeFlowSpecs | null {
    const cfg = vscode.workspace.getConfiguration('nativeflowcss');
    const globals = cfg.get<string[]>('packageNames');
    const fallback = globals?.length ? globals : ['nativeflowcss'];
    return loadNativeFlowSpecsForDocument(document.uri, folders, fallback);
}

export function resolveAlternationSourceForDoc(
    document: vscode.TextDocument,
    folders: readonly vscode.WorkspaceFolder[]
): string {
    const specs = resolveSpecsForDoc(document, folders);
    const specPrefixes = specs ? Object.keys(specs) : [];
    const prefixes = unifiedRuntimePrefixes(metadataPrefixes, specPrefixes);
    return buildPrefixAlternationSource(prefixes);
}

/** `beforeDot` ends with a whole NativeFlow prefix identifier (not `preflex`) */
function endsWithWholePrefix(beforeDot: string, prefix: string): boolean {
    return new RegExp(`(?:^|[^\\\\w.])${escapeRegExp(prefix)}$`).test(beforeDot);
}

function labelText(item: vscode.CompletionItem): string {
    const lab = item.label;
    return typeof lab === 'string' ? lab : lab.label;
}

function cloneItemWithInsert(
    base: vscode.CompletionItem,
    fullInsert: string,
    replaceRange: vscode.Range
): vscode.CompletionItem {
    const neo = new vscode.CompletionItem(fullInsert, base.kind);
    neo.detail = base.detail;
    neo.documentation = base.documentation;
    neo.sortText = fullInsert;
    neo.filterText = fullInsert;
    neo.textEdit = vscode.TextEdit.replace(replaceRange, fullInsert);
    return neo;
}

function cachedImportEdits(
    prefix: string,
    document: vscode.TextDocument,
    cache: Map<string, vscode.TextEdit[]>
): vscode.TextEdit[] {
    let hits = cache.get(prefix);
    if (!hits) {
        const raw =
            attachImportEditsForPrefix([new vscode.CompletionItem(prefix)], document, prefix)[0]
                ?.additionalTextEdits;
        hits = raw ? [...raw] : [];
        cache.set(prefix, hits);
    }
    return hits;
}

/** Build flattened `prefix.key` suggestions with a capped list */
function flattenedUtilityItems(
    document: vscode.TextDocument,
    prefixName: string,
    utilityPartial: string,
    specs: NativeFlowSpecs | null,
    replaceRange: vscode.Range
): vscode.CompletionItem[] {
    let baseItems = getCompletionsForPrefix(prefixName, specs);

    if (utilityPartial.length > 0) {
        baseItems = baseItems.filter((it) => labelText(it).startsWith(utilityPartial));
    }

    const limited = baseItems.slice(0, PER_PREFIX_CAP);
    const out: vscode.CompletionItem[] = [];
    const importCache = new Map<string, vscode.TextEdit[]>();

    for (const bi of limited) {
        const key = labelText(bi);
        const fullInsert = `${prefixName}.${key}`;
        const neo = cloneItemWithInsert(bi, fullInsert, replaceRange);
        const edits = cachedImportEdits(prefixName, document, importCache);
        if (edits.length) {
            neo.additionalTextEdits = edits;
        }
        out.push(neo);
    }

    return out;
}

/**
 * NativeFlow completions:
 * - Typing a prefix (`fl` → offers `flex.row`, …).
 * - After `prefix.` (`flex.` / `flex.ro` → filters utilities).
 */
export function provideNativeFlowCompletions(
    document: vscode.TextDocument,
    position: vscode.Position,
    _context: vscode.CompletionContext,
    workspaceFolders: readonly vscode.WorkspaceFolder[]
): vscode.ProviderResult<vscode.CompletionItem[]> | undefined {
    void _context;

    if (!vscode.workspace.getConfiguration('nativeflowcss').get<boolean>('completionsEnabled', true)) {
        return undefined;
    }

    const specs = resolveSpecsForDoc(document, workspaceFolders);
    const specPrefixes = specs ? Object.keys(specs) : [];
    const allPrefixes = unifiedRuntimePrefixes(metadataPrefixes, specPrefixes);
    const sortedLongestFirst = [...new Set(allPrefixes)].sort((a, b) => b.length - a.length);

    const line = document.lineAt(position.line).text;
    const linePrefix = line.slice(0, position.character);
    const lastDot = linePrefix.lastIndexOf('.');

    /** --- Case: `prefix.` or `prefix.util` (caret may be mid-utility) */
    if (lastDot >= 0) {
        const utilityPartial = linePrefix.slice(lastDot + 1);
        if (!/^[\w]*$/u.test(utilityPartial)) {
            return undefined;
        }

        const beforeDot = linePrefix.slice(0, lastDot);

        let matchedPrefix: string | undefined;
        for (const cand of sortedLongestFirst) {
            if (endsWithWholePrefix(beforeDot, cand)) {
                matchedPrefix = cand;
                break;
            }
        }
        if (!matchedPrefix) {
            return undefined;
        }

        const utilityStart = position.with({ character: lastDot + 1 });
        const replaceRange = new vscode.Range(utilityStart, position);

        return flattenedUtilityItems(document, matchedPrefix, utilityPartial, specs, replaceRange);
    }

    /** --- Case: incomplete prefix token (`fl`, `object_f`) */
    const segRe = /(?:^|[^\w.])([\w]*)$/u;
    const mr = segRe.exec(linePrefix);
    if (!mr?.[1] || mr[1].length === 0) {
        return undefined;
    }

    const segment = mr[1];
    /** Start column of `segment` characters (skip leading delimiter inside match) */
    const segmentStartChar = mr.index + (mr[0].length - segment.length);
    const segmentRange = new vscode.Range(
        position.with({ character: segmentStartChar }),
        position
    );

    const candidates = sortedLongestFirst.filter((p) => p.startsWith(segment) && p.length > segment.length);

    if (!candidates.length) {
        return undefined;
    }

    const outFlat: vscode.CompletionItem[] = [];
    const dedupe = new Set<string>();
    const importCache = new Map<string, vscode.TextEdit[]>();

    for (const candPrefix of candidates) {
        const baseItems = getCompletionsForPrefix(candPrefix, specs).slice(0, PER_PREFIX_CAP);

        for (const bi of baseItems) {
            const key = labelText(bi);
            const fullInsert = `${candPrefix}.${key}`;
            if (dedupe.has(fullInsert)) {
                continue;
            }
            dedupe.add(fullInsert);

            const neo = cloneItemWithInsert(bi, fullInsert, segmentRange);
            const edits = cachedImportEdits(candPrefix, document, importCache);
            if (edits.length) {
                neo.additionalTextEdits = edits;
            }
            outFlat.push(neo);

            if (outFlat.length >= MAX_FLATTENED_SUGGESTIONS) {
                break;
            }
        }

        if (outFlat.length >= MAX_FLATTENED_SUGGESTIONS) {
            break;
        }
    }

    if (!outFlat.length) {
        return undefined;
    }

    return outFlat;
}
