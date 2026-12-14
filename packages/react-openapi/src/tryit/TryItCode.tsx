'use client';

import { useDeferredValue, useMemo } from 'react';

import {
    type CodeSampleGenerator,
    codeSampleGenerators,
    readCustomCodeSamples,
} from '../code-samples';
import type { OpenAPIClientContext, OpenAPIContext } from '../context';
import { OpenAPICopyButton } from '../OpenAPICopyButton';
import { OpenAPISelect, type OpenAPISelectItem, useSelectState } from '../OpenAPISelect';
import { StaticSection } from '../StaticSection';
import { tString } from '../translate';
import type { OpenAPIOperationData } from '../types';
import { type TryItRequest, maskSecrets, toCodeSampleInput } from './request';
import type { TryItMediaType } from './types';

type TryItCodeSample = OpenAPISelectItem & { syntax: string } & (
        | { generate: CodeSampleGenerator['generate'] }
        | { source: string }
    );

/** The reader's request as code, in the language selected in the docs' code sample. */
export function TryItCodePanel(props: {
    request: TryItRequest;
    mediaType: TryItMediaType | undefined;
    operation: OpenAPIOperationData['operation'];
    context: OpenAPIClientContext;
    renderCodeBlock: OpenAPIContext['renderCodeBlock'];
}) {
    const { operation, context, renderCodeBlock } = props;
    const { translation } = context;
    // Highlighting the new code is the slow part, so typing doesn't wait for it.
    const request = useDeferredValue(props.request);
    const mediaType = useDeferredValue(props.mediaType);
    const samples = useMemo<TryItCodeSample[]>(() => {
        const custom = readCustomCodeSamples(operation) ?? [];
        return [
            ...codeSampleGenerators.map((generator) => ({
                key: `default-${generator.id}`,
                label: generator.label,
                group: custom.length > 0 ? tString(translation, 'tryit_your_request') : undefined,
                syntax: generator.syntax,
                generate: generator.generate,
            })),
            ...custom.map((sample) => ({
                key: sample.key,
                label: sample.label,
                group: tString(translation, 'tryit_from_the_docs'),
                syntax: sample.lang,
                source: sample.source,
            })),
        ];
    }, [operation, translation]);
    const state = useSelectState('codesample', samples[0]?.key);
    const selected = samples.find((sample) => sample.key === state.key) ?? samples[0];

    const code = useMemo(() => {
        if (!selected) {
            return '';
        }
        if ('source' in selected) {
            return selected.source;
        }
        try {
            return selected.generate(toCodeSampleInput({ request, mediaType }));
        } catch {
            // Without an absolute URL (a server variable left empty), there is no code to show.
            return '';
        }
    }, [selected, request, mediaType]);
    const syntax = selected?.syntax ?? '';
    const block = useMemo(
        () =>
            renderCodeBlock({
                code: maskSecrets({ text: code, secrets: request.secrets }),
                syntax,
                embedded: true,
            }),
        [renderCodeBlock, code, syntax, request.secrets]
    );

    return (
        <StaticSection
            className="openapi-codesample"
            header={
                <>
                    <OpenAPISelect
                        stateKey="codesample"
                        items={samples}
                        icon={context.icons.chevronDown}
                        placement="bottom start"
                    >
                        {(item) => item.label}
                    </OpenAPISelect>
                    <OpenAPICopyButton
                        value={code}
                        label={tString(translation, 'copy_to_clipboard')}
                        context={context}
                        className="openapi-tryit-icon-button"
                    >
                        {context.icons.copy}
                    </OpenAPICopyButton>
                </>
            }
        >
            <div className="openapi-codesample-panel">{code ? block : null}</div>
        </StaticSection>
    );
}
