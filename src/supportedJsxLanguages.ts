export const JSX_LIKE_LANGUAGE_IDS = [
    'javascript',
    'typescript',
    'javascriptreact',
    'typescriptreact'
] as const;

export const jsxLikeLanguageIds = new Set<string>(JSX_LIKE_LANGUAGE_IDS);

export function isJsxLikeLanguageId(languageId: string): boolean {
    return jsxLikeLanguageIds.has(languageId);
}
