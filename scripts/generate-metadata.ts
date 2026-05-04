import * as fs from 'fs';
import * as path from 'path';
import type { NativeFlowMetadata } from '../src/nativeFlowMetadata';

const projectRoot = process.cwd();
const nativeFlowSrcPath = path.join(projectRoot, '..', 'nativeflowcss', 'src');

function extractColors(): Record<string, string> {
    const filePath = path.join(nativeFlowSrcPath, 'utils', 'colorList.ts');
    const content = fs.readFileSync(filePath, 'utf8');
    const match = content.match(/const colorList: { \[key: string\]: string } = ({[\s\S]+?});/);
    if (match) {
        const objStr = match[1]
            .replace(/(\w+):/g, '"$1":')
            .replace(/'/g, '"')
            .replace(/,(\s*})/g, '$1')
            .replace(/\/\/.*$/gm, '');
        try {
            return JSON.parse(objStr) as Record<string, string>;
        } catch (e) {
            console.error('Failed to parse colors', e);
            return {};
        }
    }
    return {};
}

function extractSpacing(): Record<string, number> {
    const filePath = path.join(nativeFlowSrcPath, 'spacing', 'padding.ts');
    const content = fs.readFileSync(filePath, 'utf8');
    const match = content.match(/const paddingValues: { \[key: string\]: number } = ({[\s\S]+?});/);
    if (match) {
        const objStr = match[1]
            .replace(/'(\w+)'/g, '"$1"')
            .replace(/,(\s*})/g, '$1')
            .replace(/\/\/.*$/gm, '');
        try {
            return JSON.parse(objStr) as Record<string, number>;
        } catch (e) {
            console.error('Failed to parse spacing', e);
            return {};
        }
    }
    return {};
}

const PREFIXES: readonly string[] = [
    'p',
    'm',
    'aspect',
    'object_fit',
    'display',
    'direction',
    'pos',
    'z',
    'overflow',
    'flex',
    'align',
    'justify',
    'place',
    'bdr',
    'fx',
    'shadow',
    'h',
    'w',
    'size',
    'text',
    'decoration'
];

const colors = extractColors();
const spacing = extractSpacing();

const metadata: NativeFlowMetadata = {
    colors,
    spacing,
    prefixes: [...PREFIXES]
};

const outPath = path.join(projectRoot, 'src', 'metadata.ts');
const body = JSON.stringify(metadata, null, 2);
const fileContents = `import type { NativeFlowMetadata } from './nativeFlowMetadata';

export const metadata: NativeFlowMetadata = ${body};
`;

fs.writeFileSync(outPath, fileContents);
console.log('Metadata generated!');
