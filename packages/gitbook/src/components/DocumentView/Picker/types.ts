import type { ContentRef, DocumentBlock } from '@gitbook/api';

/**
 * TODO Delete this file once a `@gitbook/api` release carrying `DocumentBlockPicker` is published,
 * and import the generated types instead. The shapes below mirror `DocumentBlockPicker.yaml` and
 * `DocumentBlockPickerOption.yaml` in the gitbook-x spec.
 */
export type DocumentBlockPickerOptionShim = {
    object: 'block';
    type: 'picker-option';
    key?: string;
    isVoid?: true;
    data:
        // Markdown can write an option without a target, which offers nothing.
        | { label: string }
        | { label: string; ref: ContentRef }
        | { label: string; action: { action: 'select'; slug: string; key?: string } };
};

export type DocumentBlockPickerShim = {
    object: 'block';
    type: 'picker';
    key?: string;
    nodes: DocumentBlockPickerOptionShim[];
    isVoid?: false;
    data?: { label?: string };
};

/**
 * Narrow a block to a picker. `DocumentBlock` does not carry the type yet, so this cannot be a real
 * type guard.
 */
export function asPickerBlock(block: DocumentBlock): DocumentBlockPickerShim | null {
    return (block as { type: string }).type === 'picker'
        ? (block as unknown as DocumentBlockPickerShim)
        : null;
}
