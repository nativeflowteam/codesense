import { findNamedImportFromModule } from './mergeNativeFlowImportCore';

/** Prefer whichever configured module specifier already appears in the file */
export function resolveEffectivePackageSpecifier(
    documentText: string,
    configuredPackageNames: readonly string[]
): string | undefined {
    if (configuredPackageNames.length === 0) {
        return undefined;
    }
    for (const name of configuredPackageNames) {
        const hit = findNamedImportFromModule(documentText, name);
        if (hit) {
            return name;
        }
    }
    return configuredPackageNames[0];
}
