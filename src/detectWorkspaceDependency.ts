import * as fs from 'fs';
import * as path from 'path';

const LOCKFILE_HEAD_BYTES = 65_536;

const LOCKFILENAMES = ['yarn.lock', 'package-lock.json', 'pnpm-lock.yaml', 'pnpm-lock.yml'];

function mergeDeps(root: Record<string, unknown>): Set<string> {
    const keys = new Set<string>();
    for (const field of [
        'dependencies',
        'devDependencies',
        'peerDependencies',
        'optionalDependencies'
    ] as const) {
        const block = root[field];
        if (block && typeof block === 'object' && !Array.isArray(block)) {
            Object.keys(block as Record<string, unknown>).forEach((k) => keys.add(k));
        }
    }
    return keys;
}

function depsJsonReferencesPackage(depKeys: Iterable<string>, packageNames: Set<string>): boolean {
    for (const name of depKeys) {
        if (packageNames.has(name)) {
            return true;
        }
    }
    return false;
}

/** First N bytes / valid UTF-8 slice for lockfile prefix scan */
function readFileHeadUtf8(filePath: string, maxBytes: number): string | undefined {
    try {
        const buf = Buffer.allocUnsafe(maxBytes);
        const fd = fs.openSync(filePath, 'r');
        try {
            const read = fs.readSync(fd, buf, 0, maxBytes, 0);
            return buf.slice(0, read).toString('utf8');
        } finally {
            fs.closeSync(fd);
        }
    } catch {
        return undefined;
    }
}

/** True if capped lockfile snippet references any configured package name */
export function lockfileHeadReferencesPackages(head: string, packageNames: string[]): boolean {
    if (!head.length) {
        return false;
    }

    const names = [...new Set(packageNames.filter(Boolean))];
    if (names.length === 0) {
        return false;
    }

    const escapedNames = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    /**
     * package-lock v2+: "packages": { "" : { dependencies: "nativeflowcss": {... } } }}
     * also: resolved line, name field
     * yarn berry: nativeflowcss@npm:..., "nativeflowcss@workspace:..."
     * pnpm: dependency path includes nativeflowcss
     */
    const patterns = escapedNames.flatMap((n) => [
        new RegExp(`["']${n}["']\\s*:`),
        new RegExp(`(?:^|[\\s])${n}\\s*:`),
        new RegExp(`${n}@`),
        new RegExp(`/${n}/`)
    ]);

    const sample = head;
    return patterns.some((re) => re.test(sample));
}

/**
 * Reads package.json deps from a workspace folder root if present.
 */
export function detectNativeFlowCssInPackageJson(workspaceRootFsPath: string, packageNames: string[]): boolean {
    const pkgPath = path.join(workspaceRootFsPath, 'package.json');
    if (!fs.existsSync(pkgPath)) {
        return false;
    }

    let raw: unknown;
    try {
        raw = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    } catch {
        return false;
    }

    const root = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : null;
    if (!root) {
        return false;
    }

    const deps = mergeDeps(root);
    const pkgSet = new Set(packageNames);
    return depsJsonReferencesPackage(deps, pkgSet);
}

/**
 * Scans lockfile headers under workspace root only (not recursive).
 */
export function detectNativeFlowCssInLockfiles(workspaceRootFsPath: string, packageNames: string[]): boolean {
    for (const name of LOCKFILENAMES) {
        const full = path.join(workspaceRootFsPath, name);
        if (!fs.existsSync(full)) {
            continue;
        }
        const head = readFileHeadUtf8(full, LOCKFILE_HEAD_BYTES);
        if (head !== undefined && lockfileHeadReferencesPackages(head, packageNames)) {
            return true;
        }
    }
    return false;
}

/** True when any detection strategy succeeds for one workspace root folder */
export function detectNativeFlowCssWorkspaceFolder(workspaceRootFsPath: string, packageNames: string[]): boolean {
    if (!packageNames.length) {
        return false;
    }
    return (
        detectNativeFlowCssInPackageJson(workspaceRootFsPath, packageNames) ||
        detectNativeFlowCssInLockfiles(workspaceRootFsPath, packageNames)
    );
}
