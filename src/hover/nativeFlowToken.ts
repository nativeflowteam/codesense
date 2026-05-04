import * as vscode from 'vscode';
import { hoverTokenGlobRegex } from '../prefixes';

export interface NativeFlowTokenMatch {
    prefix: string;
    key: string;
    argsText?: string;
    start: number;
    end: number;
    fullText: string;
}

export function getNativeFlowTokenAtPosition(
    line: string,
    character: number,
    alternationSource: string
): NativeFlowTokenMatch | undefined {
    const regex = hoverTokenGlobRegex(alternationSource);
    regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line))) {
        const start = match.index;
        const end = start + match[0].length;
        if (character >= start && character <= end) {
            return {
                prefix: match[1],
                key: match[2],
                argsText: match[3],
                start,
                end,
                fullText: match[0]
            };
        }
    }

    return undefined;
}

export function getNativeFlowTokenRangeInDocument(
    document: vscode.TextDocument,
    position: vscode.Position,
    alternationSource: string
): { token: NativeFlowTokenMatch; range: vscode.Range } | undefined {
    const line = document.lineAt(position.line).text;
    const token = getNativeFlowTokenAtPosition(line, position.character, alternationSource);
    if (!token) {
        return undefined;
    }
    return {
        token,
        range: new vscode.Range(
            new vscode.Position(position.line, token.start),
            new vscode.Position(position.line, token.end)
        )
    };
}
