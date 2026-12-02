import type { ContentRef } from '@gitbook/api';

import type { DocumentBlockPickerOptionShim } from './types';
import { slugifySelectValue } from '@/lib/select';
import { isVisitorSelectKey } from '@/lib/visitor-select';

export type PickerSelectOption = { label: string; slug: string };

/**
 * What a picker offers: links, or slugs to select, optionally saved as the visitor's `key` choice.
 * A picker holds one kind of option; the first option with a target decides it, and options of the
 * other kind, or without a target, are left out.
 */
export type PickerOptions =
    | { kind: 'link'; options: { label: string; ref: ContentRef }[] }
    | { kind: 'select'; selectKey: string | undefined; options: PickerSelectOption[] };

/**
 * Resolve a picker's options. Select options sharing a slug would do the same thing, so only the
 * first is kept, and an option whose slug resolves to nothing is dropped.
 */
export function resolvePickerOptions(nodes: DocumentBlockPickerOptionShim[]): PickerOptions {
    const first = nodes.find(({ data }) => 'ref' in data || 'action' in data)?.data;
    if (first && 'ref' in first) {
        return {
            kind: 'link',
            options: nodes.flatMap(({ data }) =>
                'ref' in data ? [{ label: data.label, ref: data.ref }] : []
            ),
        };
    }

    const selectKey =
        first && 'action' in first && isVisitorSelectKey(first.action.key)
            ? first.action.key
            : undefined;
    const seen = new Set<string>();
    const options: PickerSelectOption[] = [];
    for (const { data } of nodes) {
        if (!('action' in data) || data.action.action !== 'select') {
            continue;
        }
        const slug = slugifySelectValue(data.action.slug);
        if (!slug || seen.has(slug)) {
            continue;
        }
        seen.add(slug);
        options.push({ label: data.label, slug });
    }
    return { kind: 'select', selectKey, options };
}
