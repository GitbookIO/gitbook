'use client';

import clsx from 'classnames';
import { useState } from 'react';

import type { OpenAPIV3 } from '@gitbook/openapi-parser';

import type { OpenAPIClientContext } from '../context';
import { OpenAPICopyButton } from '../OpenAPICopyButton';
import { OpenAPISelect } from '../OpenAPISelect';
import { t, tString } from '../translate';
import { getFields, getInputKind, getVariants } from './schema';
import { NO_ANCESTORS, ROOT_PATH, TryItFieldList, TryItObjectContent } from './TryItFieldList';
import { TryItCodeEditor } from './TryItInputs';
import { TryItSection, type TryItSectionState } from './TryItSection';
import type { TryItMediaType, TryItOperation } from './types';
import type { TryItBodyState } from './useTryItForm';

type View = 'form' | 'json';

export function TryItBody(
    props: TryItSectionState & {
        body: NonNullable<TryItOperation['body']>;
        mediaTypeIndex: number;
        state: TryItBodyState;
        fields: Record<string, unknown>;
        invalid: boolean;
        onMediaTypeChange: (index: number) => void;
        onTextChange: (text: string) => void;
        onFiles: (files: File[]) => void;
    }
) {
    const {
        body,
        mediaTypeIndex,
        state,
        fields,
        invalid,
        onMediaTypeChange,
        onTextChange,
        onFiles,
        ...section
    } = props;
    const { context } = section;
    const { translation } = context;
    const mediaType = body.mediaTypes[mediaTypeIndex];
    const hasForm = Boolean(mediaType && hasFormView(mediaType));
    const [view, setView] = useState<View>(hasForm ? 'form' : 'json');
    if (!mediaType) {
        return null;
    }

    return (
        <TryItSection
            {...section}
            title={t(translation, 'body')}
            controls={
                <>
                    {body.mediaTypes.length > 1 ? (
                        <OpenAPISelect
                            stateKey="tryit-media-type"
                            items={body.mediaTypes.map((item, index) => ({
                                key: index,
                                label: item.mediaType,
                            }))}
                            value={mediaTypeIndex}
                            onChange={(key) => {
                                const next = body.mediaTypes[Number(key)];
                                onMediaTypeChange(Number(key));
                                setView(next && hasFormView(next) ? 'form' : 'json');
                            }}
                            icon={context.icons.chevronDown}
                            placement="bottom end"
                        >
                            {(item) => item.label}
                        </OpenAPISelect>
                    ) : (
                        <span className="openapi-tryit-media-type">{mediaType.mediaType}</span>
                    )}
                    {hasForm ? (
                        <OpenAPISelect
                            stateKey="tryit-body-view"
                            items={[
                                { key: 'form', label: tString(translation, 'tryit_form') },
                                { key: 'json', label: 'JSON' },
                            ]}
                            value={view}
                            onChange={(key) => setView(key as View)}
                            icon={context.icons.chevronDown}
                            placement="bottom end"
                        >
                            {(item) => item.label}
                        </OpenAPISelect>
                    ) : null}
                </>
            }
        >
            {mediaType.examples.length > 1 ? (
                <TryItExampleSelect
                    mediaType={mediaType}
                    text={state.text}
                    context={context}
                    onChange={onTextChange}
                />
            ) : null}
            <TryItBodyInput
                mediaType={mediaType}
                showForm={hasForm && view === 'form'}
                state={state}
                fields={fields}
                invalid={invalid}
                context={context}
                onTextChange={onTextChange}
                onFiles={onFiles}
                onEditJSON={() => setView('json')}
            />
        </TryItSection>
    );
}

function TryItBodyInput(props: {
    mediaType: TryItMediaType;
    showForm: boolean;
    state: TryItBodyState;
    fields: Record<string, unknown>;
    invalid: boolean;
    context: OpenAPIClientContext;
    onTextChange: (text: string) => void;
    onFiles: (files: File[]) => void;
    onEditJSON: () => void;
}) {
    const { mediaType, showForm, state, fields, invalid, context } = props;
    const { translation } = context;

    if (mediaType.kind === 'binary') {
        return (
            <input
                type="file"
                className={clsx('openapi-tryit-file', invalid && 'openapi-tryit-invalid')}
                aria-label={tString(translation, 'body')}
                onChange={(event) => props.onFiles(Array.from(event.target.files ?? []))}
            />
        );
    }
    if ((mediaType.kind === 'form' || mediaType.kind === 'multipart') && mediaType.schema) {
        return (
            <TryItFieldList
                location="body"
                path={ROOT_PATH}
                items={getFields({ schema: mediaType.schema }).map((field) => ({
                    ...field,
                    value: fields[field.name],
                }))}
                depth={0}
                ancestors={NO_ANCESTORS}
            />
        );
    }
    if (showForm && mediaType.schema) {
        return state.error === null ? (
            <TryItObjectContent
                location="body"
                path={ROOT_PATH}
                schema={mediaType.schema}
                value={state.value}
                depth={0}
                ancestors={NO_ANCESTORS}
                withVariantSelect
            />
        ) : (
            <p className="openapi-tryit-hint">
                {t(translation, 'tryit_form_invalid_json')}{' '}
                <button type="button" className="openapi-tryit-link" onClick={props.onEditJSON}>
                    {t(translation, 'tryit_edit_json')}
                </button>
            </p>
        );
    }
    return (
        <TryItCodeEditor
            value={state.text}
            label={tString(translation, 'body')}
            invalid={invalid}
            error={state.error}
            lineNumbers
            context={context}
            onChange={props.onTextChange}
            toolbar={
                <>
                    {mediaType.kind === 'json' ? (
                        <button
                            type="button"
                            className="openapi-tryit-action"
                            disabled={state.value === undefined}
                            onClick={() => props.onTextChange(JSON.stringify(state.value, null, 2))}
                        >
                            {t(translation, 'tryit_format')}
                        </button>
                    ) : null}
                    <OpenAPICopyButton
                        value={state.text}
                        label={tString(translation, 'copy_to_clipboard')}
                        context={context}
                        className="openapi-tryit-action"
                    >
                        {context.icons.copy}
                    </OpenAPICopyButton>
                </>
            }
        />
    );
}

function hasFormView(mediaType: TryItMediaType) {
    const schema: OpenAPIV3.SchemaObject | undefined =
        mediaType.kind === 'json' ? mediaType.schema : undefined;
    if (!schema) {
        return false;
    }
    const kind = getInputKind(schema);
    return Boolean(getVariants(schema)) || kind === 'object' || kind === 'items';
}

/** Replaces the body with one of the docs' examples; "Edited" once the reader changes it. */
function TryItExampleSelect(props: {
    mediaType: TryItMediaType;
    text: string;
    context: OpenAPIClientContext;
    onChange: (text: string) => void;
}) {
    const { mediaType, text, context, onChange } = props;
    const current = mediaType.examples.findIndex((example) => example.value === text);
    return (
        <div className="openapi-tryit-example">
            <span>{t(context.translation, 'tryit_example')}</span>
            <OpenAPISelect
                stateKey="tryit-body-example"
                items={[
                    ...(current === -1
                        ? [{ key: -1, label: tString(context.translation, 'tryit_edited') }]
                        : []),
                    ...mediaType.examples.map((example, index) => ({
                        key: index,
                        label: example.label,
                    })),
                ]}
                value={current}
                onChange={(key) => {
                    const example = mediaType.examples[Number(key)];
                    if (example) {
                        onChange(example.value);
                    }
                }}
                icon={context.icons.chevronDown}
            >
                {(item) => item.label}
            </OpenAPISelect>
        </div>
    );
}
