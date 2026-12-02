import type { DocumentBlock } from '@gitbook/api';

import type { BlockProps } from '../Block';
import { LinkPicker, SelectPicker } from './PickerClient';
import { resolvePickerOptions } from './resolveOptions';
import type { DocumentBlockPickerShim } from './types';
import { SelectGroupStyle } from '@/components/Select';
import { resolveContentRefFallback, resolveContentRefInDocument } from '@/lib/references';

export async function Picker(
    props: Omit<BlockProps<DocumentBlock>, 'block'> & { block: DocumentBlockPickerShim }
) {
    const { block, document, context, style } = props;

    // A choice can't be made on paper.
    if (context.mode === 'print') {
        return null;
    }

    const label = block.data?.label || undefined;
    const resolved = resolvePickerOptions(block.nodes);
    if (!resolved.options.length) {
        return null;
    }

    if (resolved.kind === 'link') {
        const options = await Promise.all(
            resolved.options.map(async (option) => {
                const target = context.contentContext
                    ? await resolveContentRefInDocument(
                          document,
                          option.ref,
                          context.contentContext
                      )
                    : null;
                return {
                    label: option.label,
                    ref: option.ref,
                    href: (target ?? resolveContentRefFallback(option.ref))?.href,
                    active: target?.active ?? false,
                };
            })
        );
        return <LinkPicker label={label} options={options} className={style} />;
    }

    return (
        <>
            <SelectGroupStyle slugs={resolved.options.map((option) => option.slug)} />
            <SelectPicker
                label={label}
                selectKey={resolved.selectKey}
                options={resolved.options}
                className={style}
            />
        </>
    );
}
