'use client';

import { useId, useMemo } from 'react';

import type { CustomizationThemedCodeTheme } from '@gitbook/api';

import type { DocumentContext } from '../DocumentView';
import type { InlineExpressionVariables } from '../InlineExpression/types';
import { ClientCodeBlock } from './ClientCodeBlock';
import type { RenderedInline } from './highlight-tokens';
import { convertCodeStringToBlock } from './utils';

const EMPTY_INLINES: RenderedInline[] = [];
const EMPTY_INLINE_EXPR_VARIABLES: InlineExpressionVariables = {};

// Client counterpart of `PlainCodeBlock`, for callers that build code from client state and so
// cannot go through the async server `CodeBlock`.
export function ClientPlainCodeBlock(props: {
    code: string;
    syntax: string;
    mode?: DocumentContext['mode'];
    themes?: CustomizationThemedCodeTheme;
    staticAssetsURL: string;
}) {
    const { code, syntax, mode = 'default', themes, staticAssetsURL } = props;
    const id = useId();

    const block = useMemo(
        () => convertCodeStringToBlock({ key: id, code, syntax }),
        [id, code, syntax]
    );

    return (
        <ClientCodeBlock
            block={block}
            inlines={EMPTY_INLINES}
            inlineExprVariables={EMPTY_INLINE_EXPR_VARIABLES}
            mode={mode}
            themes={themes}
            staticAssetsURL={staticAssetsURL}
        />
    );
}
