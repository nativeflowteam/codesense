/**
 * String-only helpers for NativeFlow import merging (no vscode dependency — unit-testable).
 */

export function identifierFromUnresolvedIdentifierMessage(message: string): string | undefined {
    const m =
        /^Cannot\s+find\s+name\s+['"]([^'"]+)['"]/i.exec(message) ??
        /^['"]([^'"]+)['"]\s+/i.exec(message);
    return m?.[1];
}

export function stripImportsBodyComments(inner: string): string {
    let out = '';
    let i = 0;
    let inLineComment = false;
    let blockDepth = 0;
    while (i < inner.length) {
        if (inLineComment) {
            if (inner[i] === '\n') {
                inLineComment = false;
                out += '\n';
            }
            i += 1;
            continue;
        }
        if (blockDepth > 0) {
            if (inner[i] === '/' && inner[i + 1] === '*') {
                blockDepth += 1;
                i += 2;
                continue;
            }
            if (inner[i] === '*' && inner[i + 1] === '/') {
                blockDepth -= 1;
                i += 2;
                continue;
            }
            i += 1;
            continue;
        }
        if (inner[i] === '/' && inner[i + 1] === '/') {
            inLineComment = true;
            i += 2;
            continue;
        }
        if (inner[i] === '/' && inner[i + 1] === '*') {
            blockDepth = 1;
            i += 2;
            continue;
        }
        out += inner[i];
        i += 1;
    }
    return out;
}

/**
 * Parses specifier local names from an import specifier list `{ a, type B }`.
 */
export function parseNamedImportIdentifiers(importBodyInner: string): string[] {
    const stripped = stripImportsBodyComments(importBodyInner);
    const identifiers: string[] = [];
    for (let raw of stripped.split(',')) {
        raw = raw.trim().replace(/^type\s+/u, '');
        if (!raw || raw.startsWith('type ')) {
            continue;
        }
        const asMatch = raw.match(/^(.+)\s+as\s+([A-Za-z_$][\w]*)$/su);
        if (asMatch) {
            identifiers.push(asMatch[2].trim());
            continue;
        }
        const nm = /^[A-Za-z_$][\w]*$/u.exec(raw);
        if (nm?.[0]) {
            identifiers.push(nm[0]);
            continue;
        }
        const simple = /\b(?:type\s+)?([A-Za-z_$][\w]*)\b/u.exec(raw);
        if (simple?.[1]) {
            identifiers.push(simple[1]);
        }
    }
    return identifiers;
}

export interface NamedImportMatch {
    packageName: string;
    statementStartOffset: number;
    statementEndOffset: number;
    braceOpenOffset: number;
    braceInnerStartOffset: number;
    braceInnerEndOffset: number;
}

/** Find first `import { … } from 'module'` spanning balanced braces */
export function findNamedImportFromModule(source: string, packageName: string): NamedImportMatch | undefined {
    let searchStart = 0;
    while (searchStart < source.length) {
        const importIdx = source.indexOf('import', searchStart);
        if (importIdx === -1) {
            return undefined;
        }
        const prev = importIdx > 0 ? source[importIdx - 1] : ' ';
        if (/[a-zA-Z0-9_$]/.test(prev)) {
            searchStart = importIdx + 6;
            continue;
        }

        const afterImport = source.slice(importIdx + 6);
        const trimmed = afterImport.trimStart();
        let cursor = importIdx + 6 + (afterImport.length - trimmed.length);
        let restSlice = trimmed;
        if (restSlice.startsWith('type')) {
            const nt = /^type\s+/.exec(restSlice);
            if (nt?.[0]) {
                cursor += nt[0].length;
                restSlice = restSlice.slice(nt[0].length);
            }
        }
        if (!restSlice.trimStart().startsWith('{')) {
            searchStart = importIdx + 6;
            continue;
        }

        const ws = restSlice.length - restSlice.trimStart().length;
        cursor += ws;
        const openRel = restSlice.indexOf('{');
        cursor += openRel;

        let depth = 0;
        let j = cursor;
        while (j < source.length) {
            const ch = source[j];
            if (ch === '{') {
                depth += 1;
            } else if (ch === '}') {
                depth -= 1;
                if (depth === 0) {
                    const innerStart = cursor + 1;
                    const innerEnd = j;

                    let k = j + 1;
                    while (k < source.length && /\s/.test(source[k])) {
                        k += 1;
                    }
                    const fromRest = source.slice(k);
                    const fromM = /^from\s*(['"])([^'"\n\r]*)\1/.exec(fromRest);
                    if (!fromM?.[2]) {
                        searchStart = importIdx + 6;
                        break;
                    }
                    const importedModule = fromM[2];
                    if (importedModule !== packageName) {
                        searchStart = importIdx + 6;
                        break;
                    }

                    let end = k + fromM[0].length;
                    while (end < source.length && source[end] === ' ') {
                        end += 1;
                    }
                    if (source[end] === ';') {
                        end += 1;
                    }

                    return {
                        packageName: importedModule,
                        statementStartOffset: importIdx,
                        statementEndOffset: end,
                        braceOpenOffset: cursor,
                        braceInnerStartOffset: innerStart,
                        braceInnerEndOffset: innerEnd
                    };
                }
            }
            j += 1;
        }

        searchStart = importIdx + 6;
    }
    return undefined;
}

export function findSyntheticImportInsertionOffset(source: string): number {
    let pos = 0;
    if (source.charCodeAt(0) === 0xfeff) {
        pos = 1;
    }

    const len = source.length;
    if (source.startsWith('#!', pos)) {
        const nl = source.indexOf('\n', pos);
        pos = nl === -1 ? len : nl + 1;
    }

    while (pos < len) {
        const rest = source.slice(pos);
        if (rest.startsWith('//')) {
            const nl = source.indexOf('\n', pos);
            pos = nl === -1 ? len : nl + 1;
            continue;
        }
        if (rest.startsWith('/*')) {
            const close = source.indexOf('*/', pos + 2);
            pos = close === -1 ? len : close + 2;
            continue;
        }
        const useStrict = /^['"]use\s+strict['"]\s*;?\s*/u.exec(rest);
        if (useStrict?.[0]) {
            pos += useStrict[0].length;
            continue;
        }
        break;
    }

    while (pos < len && source[pos] === '\n') {
        pos += 1;
    }
    return pos;
}

export function listsEqualNormalized(a: string[], b: string[]): boolean {
    const sa = [...a].sort();
    const sb = [...b].sort();
    return sa.length === sb.length && sa.every((v, i) => v === sb[i]);
}
