'use client';

import { useState } from 'react';

import type { OpenAPIClientContext, OpenAPIContext } from '../context';
import { OpenAPICopyButton } from '../OpenAPICopyButton';
import { OpenAPIEmptyExample } from '../OpenAPIExample';
import { OpenAPIResponseExampleContent } from '../OpenAPIResponseExampleContent';
import { OpenAPISelect } from '../OpenAPISelect';
import { OpenAPIStatusCode } from '../OpenAPIStatusCode';
import { StaticSection } from '../StaticSection';
import { t, tString } from '../translate';
import type { TranslationKey } from '../translations';
import { getSyntaxFromMediaType } from '../util/example';
import { getStatusCodeDefaultLabel } from '../utils';
import {
    type TryItResponse,
    type TryItResponseMeta,
    type TryItStreamEvent,
    MAX_DISPLAYED_BYTES,
    formatBytes,
} from './response';
import type { TryItResponseExample } from './types';

export type TryItCheck = 'auth' | 'path' | 'body';

export type TryItResponseState =
    | { type: 'idle' }
    | { type: 'sending' }
    | { type: 'error'; message: string }
    | { type: 'done'; response: TryItResponse }
    | {
          type: 'stream';
          meta: TryItResponseMeta;
          events: (TryItStreamEvent & { time: string })[];
          size: number;
          done: boolean;
      };

const PANEL = 'openapi-response-examples';
const CHECKS: Record<number, [TryItCheck, TranslationKey]> = {
    400: ['body', 'tryit_check_body'],
    401: ['auth', 'tryit_check_auth'],
    403: ['auth', 'tryit_check_auth'],
    404: ['path', 'tryit_check_path'],
    422: ['body', 'tryit_check_body'],
};

/** The response, in the docs' response example panel; before sending, the docs' examples. */
export function TryItResponsePanel(props: {
    state: TryItResponseState;
    examples: TryItResponseExample[];
    /** Sections a failed response can point to. */
    checks: TryItCheck[];
    host: string;
    context: OpenAPIClientContext;
    renderCodeBlock: OpenAPIContext['renderCodeBlock'];
    onCheck: (check: TryItCheck) => void;
    onStop: () => void;
}) {
    const { state, examples, context, renderCodeBlock } = props;
    const { translation } = context;
    const [part, setPart] = useState<'body' | 'headers'>('body');

    if (state.type === 'idle' && examples.length > 0) {
        return (
            <OpenAPIResponseExampleContent
                selectIcon={context.icons.chevronDown}
                aside={
                    <span className="openapi-tryit-response-note">
                        {t(translation, 'tryit_example_from_docs')}
                    </span>
                }
                items={examples.map((example) => ({
                    key: example.status,
                    label:
                        example.description || getStatusCodeDefaultLabel(example.status, context),
                    statusCode: example.status,
                    body: example.example ? (
                        renderCodeBlock({
                            code: example.example,
                            syntax: example.syntax ?? 'text',
                            embedded: true,
                        })
                    ) : (
                        <OpenAPIEmptyExample context={context} />
                    ),
                }))}
            />
        );
    }

    if (state.type === 'idle' || state.type === 'sending') {
        return (
            <StaticSection className={PANEL}>
                <div className="openapi-tryit-response-empty" aria-live="polite">
                    {state.type === 'sending' ? (
                        <span className="openapi-tryit-spinner" aria-hidden="true" />
                    ) : (
                        t(translation, 'tryit_no_response')
                    )}
                </div>
            </StaticSection>
        );
    }

    if (state.type === 'error') {
        return (
            <StaticSection
                className={PANEL}
                header={
                    <span className="openapi-tryit-failed">
                        {t(translation, 'tryit_request_failed_title')}
                    </span>
                }
            >
                <div className="openapi-tryit-network" aria-live="polite">
                    <p>{t(translation, 'tryit_request_failed', props.host)}</p>
                    <ul>
                        <li>{t(translation, 'tryit_cause_cors')}</li>
                        <li>{t(translation, 'tryit_cause_server')}</li>
                        <li>{t(translation, 'tryit_cause_offline')}</li>
                    </ul>
                    <details>
                        <summary>{t(translation, 'tryit_error_details')}</summary>
                        <pre className="openapi-tryit-pre">{state.message}</pre>
                    </details>
                </div>
            </StaticSection>
        );
    }

    const meta = state.type === 'done' ? state.response : state.meta;
    const size = state.type === 'done' ? state.response.size : state.size;
    const check = CHECKS[meta.status];
    const text = state.type === 'done' ? state.response.text : null;

    return (
        <StaticSection
            className={PANEL}
            header={
                <>
                    <OpenAPIStatusCode statusCode={meta.status} />
                    <span className="openapi-tryit-response-title">
                        {state.type === 'stream'
                            ? t(
                                  translation,
                                  state.done ? 'tryit_stream_ended' : 'tryit_stream_receiving',
                                  String(state.events.length)
                              )
                            : meta.statusText || getStatusCodeDefaultLabel(meta.status, context)}
                    </span>
                    <span className="openapi-tryit-response-actions">
                        {state.type === 'stream' && !state.done ? (
                            <button
                                type="button"
                                className="openapi-tryit-action"
                                onClick={props.onStop}
                            >
                                {t(translation, 'tryit_stop')}
                            </button>
                        ) : null}
                        <OpenAPISelect
                            stateKey="tryit-response-part"
                            items={[
                                { key: 'body', label: tString(translation, 'body') },
                                {
                                    key: 'headers',
                                    label: `${tString(translation, 'headers')} (${meta.headers.length})`,
                                },
                            ]}
                            value={part}
                            onChange={(key) => setPart(key === 'headers' ? 'headers' : 'body')}
                            icon={context.icons.chevronDown}
                            placement="bottom end"
                        >
                            {(item) => item.label}
                        </OpenAPISelect>
                        {text ? (
                            <OpenAPICopyButton
                                value={text}
                                context={context}
                                className="openapi-tryit-icon-button"
                            >
                                {context.icons.copy}
                            </OpenAPICopyButton>
                        ) : null}
                    </span>
                </>
            }
            footer={
                <span className="openapi-tryit-response-meta">
                    <span>{meta.durationMs} ms</span>
                    {size > 0 ? <span>{formatBytes(size)}</span> : null}
                    {meta.contentType ? <span>{meta.contentType.split(';')[0]}</span> : null}
                </span>
            }
        >
            {check && props.checks.includes(check[0]) ? (
                <div className="openapi-tryit-response-check">
                    <button
                        type="button"
                        className="openapi-tryit-link"
                        onClick={() => props.onCheck(check[0])}
                    >
                        {t(translation, check[1])}
                    </button>
                </div>
            ) : null}
            <div className="openapi-tryit-response-body" aria-live="polite">
                {part === 'headers' ? (
                    <dl className="openapi-tryit-headers">
                        {meta.headers.map(([name, value]) => (
                            <div key={name}>
                                <dt>{name}</dt>
                                <dd>{value}</dd>
                            </div>
                        ))}
                    </dl>
                ) : state.type === 'stream' ? (
                    <ol className="openapi-tryit-events">
                        {state.events.map((event, index) => (
                            <li key={index}>
                                <span className="openapi-tryit-event-time">{event.time}</span>
                                {event.event ? (
                                    <span className="openapi-tryit-event-name">{event.event}</span>
                                ) : null}
                                <code>{event.data}</code>
                            </li>
                        ))}
                    </ol>
                ) : state.response.blobUrl ? (
                    <div className="openapi-tryit-binary">
                        {state.response.isImage ? (
                            <img src={state.response.blobUrl} alt="" />
                        ) : null}
                        <p>
                            {t(translation, 'tryit_binary_response', formatBytes(size))}{' '}
                            <a href={state.response.blobUrl} download>
                                {t(translation, 'tryit_download')}
                            </a>
                        </p>
                    </div>
                ) : text ? (
                    <>
                        {state.response.truncated ? (
                            <p className="openapi-tryit-hint">
                                {t(
                                    translation,
                                    'tryit_truncated',
                                    formatBytes(MAX_DISPLAYED_BYTES)
                                )}
                            </p>
                        ) : null}
                        {renderCodeBlock({
                            code: text,
                            syntax: getSyntaxFromMediaType(meta.contentType),
                            embedded: true,
                        })}
                    </>
                ) : (
                    <OpenAPIEmptyExample context={context} />
                )}
            </div>
        </StaticSection>
    );
}
