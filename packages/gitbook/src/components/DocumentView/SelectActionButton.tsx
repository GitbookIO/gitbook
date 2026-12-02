'use client';

import { Button, type ButtonProps } from '../primitives';
import { useSelect } from '@/components/Select';
import { slugifySelectValue } from '@/lib/select';
import { getVisitorSelectURL } from '@/lib/visitor-select';

/**
 * Renders a "Select" button action: clicking it activates the slug derived from `value`, so any
 * block containing that slug (tabs, and future consumers) switches to it. This is what turns cards
 * into content switchers. With a `selectKey`, the choice is also saved as the visitor's claim and
 * the page reloads to adapt to it.
 */
export function SelectActionButton(props: {
    value: string;
    selectKey: string | undefined;
    buttonProps: ButtonProps;
}) {
    const { value, selectKey, buttonProps } = props;
    const { activate } = useSelect();
    const slug = slugifySelectValue(value);
    const label = `Select "${slug}"`;
    return (
        <Button
            {...buttonProps}
            disabled={!slug}
            onClick={() => {
                activate(slug);
                if (selectKey) {
                    window.location.assign(
                        getVisitorSelectURL(window.location.href, selectKey, slug)
                    );
                }
            }}
            label={label}
        >
            {label !== buttonProps.label ? buttonProps.label : null}
        </Button>
    );
}
