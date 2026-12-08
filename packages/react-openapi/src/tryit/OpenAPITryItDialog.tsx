'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';

import type { OpenAPIClientContext, OpenAPIContext } from '../context';
import { OpenAPIPortalContainer } from '../OpenAPIPortalContainer';
import { t, tString } from '../translate';
import type { OpenAPIOperationData } from '../types';
import { buildTryItOperation } from './buildTryItOperation';
import { TryItAuth } from './TryItAuth';
import { TryItBody } from './TryItBody';
import { TryItCodePanel } from './TryItCode';
import { TryItFormProvider } from './TryItFormContext';
import { TryItHeader } from './TryItHeader';
import { TryItParameterSection, TryItServerSection } from './TryItParameters';
import { type TryItCheck, TryItResponsePanel } from './TryItResponse';
import type { TryItSectionState } from './TryItSection';
import type { TryItParameterLocation } from './types';
import { useTryItForm } from './useTryItForm';
import { useTryItSend } from './useTryItSend';
import { findMissing } from './validation';

export interface OpenAPITryItDialogProps {
    data: OpenAPIOperationData;
    withProxy: boolean;
    context: OpenAPIClientContext;
    renderCodeBlock: OpenAPIContext['renderCodeBlock'];
    onClose: () => void;
}

type SectionName = 'server' | 'auth' | TryItParameterLocation | 'body';

const LOCATIONS: TryItParameterLocation[] = ['path', 'query', 'header', 'cookie'];

/** Loaded only after a reader opens Try it. */
export function OpenAPITryItDialog(props: OpenAPITryItDialogProps) {
    const { data, withProxy, context, renderCodeBlock, onClose } = props;
    const { translation } = context;
    const titleId = useId();
    const dialogRef = useRef<HTMLDialogElement>(null);
    // Popups of the docs' selects and tooltips render in the dialog, or they open behind it.
    const [portalContainer, setPortalContainer] = useState<HTMLDialogElement | null>(null);
    const pressedBackdropRef = useRef(false);
    const [operation] = useState(() => buildTryItOperation({ data, context }));
    const form = useTryItForm({ data, operation });
    const canSendCookies = Boolean(withProxy && context.proxyUrl);
    const response = useTryItSend({ proxyUrl: withProxy ? context.proxyUrl : undefined });
    // Checked on Send only; once a send is refused, the list follows what the reader fixes.
    const [showMissing, setShowMissing] = useState(false);
    const missing = useMemo(
        () =>
            showMissing
                ? findMissing({ operation, values: form.values, bodyValue: form.body.value })
                : [],
        [showMissing, operation, form.values, form.body.value]
    );
    const missingSet = useMemo(() => new Set(missing), [missing]);
    const [focus, setFocus] = useState<{ key: string; count: number } | null>(null);
    const [closed, setClosed] = useState<Partial<Record<SectionName, boolean>>>(() => ({
        query: !operation.parameters.some((parameter) => parameter.in === 'query'),
        header: !operation.parameters.some((parameter) => parameter.in === 'header'),
    }));
    const [revealed, setRevealed] = useState<{ name: SectionName; count: number } | null>(null);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) {
            dialog.showModal();
        }
        setPortalContainer(dialog);
    }, []);

    const section = (name: SectionName): TryItSectionState => ({
        open: !closed[name],
        onToggle: () => setClosed((current) => ({ ...current, [name]: !current[name] })),
        revealKey: revealed?.name === name ? revealed.count : 0,
        context,
    });
    const reveal = (name: SectionName) => {
        setClosed((current) => ({ ...current, [name]: false }));
        setRevealed((current) => ({ name, count: (current?.count ?? 0) + 1 }));
    };
    const jumpTo = (key: string) => {
        const name = (key === 'body' ? 'body' : key.split(':')[0]) as SectionName;
        setClosed((current) => ({ ...current, [name]: false }));
        setFocus((current) => ({ key, count: (current?.count ?? 0) + 1 }));
    };
    const checks: TryItCheck[] = [
        ...(operation.securityOptions.length ? (['auth'] as const) : []),
        ...(operation.parameters.some((parameter) => parameter.in === 'path')
            ? (['path'] as const)
            : []),
        ...(operation.body ? (['body'] as const) : []),
    ];

    return (
        <dialog
            ref={dialogRef}
            className="openapi-tryit"
            aria-labelledby={titleId}
            onClose={onClose}
            // A click on the backdrop lands on the dialog itself. Both ends must be there, so a
            // text selection dragged out of an input doesn't close the dialog.
            onPointerDown={(event) => {
                pressedBackdropRef.current = event.target === event.currentTarget;
            }}
            onClick={(event) => {
                if (pressedBackdropRef.current && event.target === event.currentTarget) {
                    dialogRef.current?.close();
                }
            }}
        >
            <OpenAPIPortalContainer.Provider value={portalContainer}>
                <form
                    className="openapi-tryit-layout"
                    onSubmit={(event) => {
                        event.preventDefault();
                        const refused =
                            findMissing({
                                operation,
                                values: form.values,
                                bodyValue: form.body.value,
                            }).length > 0;
                        setShowMissing(refused);
                        if (!refused) {
                            void response.send(form.request);
                        }
                    }}
                >
                    <TryItHeader
                        titleId={titleId}
                        operation={operation}
                        form={form}
                        busy={response.busy}
                        context={context}
                        onStop={response.stop}
                        onClose={() => dialogRef.current?.close()}
                    />
                    <div className="openapi-tryit-body">
                        <TryItFormProvider
                            context={context}
                            actions={form.actions}
                            missing={missingSet}
                            focus={focus}
                        >
                            <div className="openapi-tryit-request">
                                {operation.deprecated ? (
                                    <p className="openapi-tryit-deprecated">
                                        {t(translation, 'tryit_deprecated')}
                                    </p>
                                ) : null}
                                {missing.length > 0 ? (
                                    <p className="openapi-tryit-alert" role="alert">
                                        {t(
                                            translation,
                                            'tryit_missing_required',
                                            missing.map((key) => (
                                                <button
                                                    key={key}
                                                    type="button"
                                                    className="openapi-tryit-link"
                                                    onClick={() => jumpTo(key)}
                                                >
                                                    {key === 'body'
                                                        ? tString(translation, 'body')
                                                        : key.slice(key.indexOf(':') + 1)}
                                                </button>
                                            ))
                                        )}
                                    </p>
                                ) : null}
                                <TryItServerSection
                                    {...section('server')}
                                    server={form.values.server}
                                    values={form.values.serverVariables}
                                />
                                {operation.securityOptions.length > 0 ? (
                                    <TryItAuth
                                        {...section('auth')}
                                        options={operation.securityOptions}
                                        optionIndex={form.securityIndex}
                                        schemes={form.values.schemes}
                                        values={form.values.auth}
                                        onOptionChange={form.setSecurityIndex}
                                        onChange={form.updateAuth}
                                    />
                                ) : null}
                                {LOCATIONS.map((location) => (
                                    <TryItParameterSection
                                        key={location}
                                        {...section(location)}
                                        location={location}
                                        parameters={operation.parameters.filter(
                                            (parameter) => parameter.in === location
                                        )}
                                        values={form.values.parameters}
                                        extras={form.values.extraParameters}
                                        canSendCookies={canSendCookies}
                                        onExtrasChange={form.setExtraParameters}
                                    />
                                ))}
                                {operation.body ? (
                                    <TryItBody
                                        {...section('body')}
                                        body={operation.body}
                                        mediaTypeIndex={form.mediaTypeIndex}
                                        state={form.body}
                                        fields={form.values.bodyFields}
                                        invalid={missingSet.has('body')}
                                        onMediaTypeChange={form.selectMediaType}
                                        onTextChange={form.setBodyText}
                                        onFiles={(files) =>
                                            form.actions.setFiles({ name: '', files })
                                        }
                                    />
                                ) : null}
                            </div>
                        </TryItFormProvider>
                        <div className="openapi-tryit-side">
                            <TryItCodePanel
                                request={form.request}
                                mediaType={form.values.mediaType}
                                operation={data.operation}
                                context={context}
                                renderCodeBlock={renderCodeBlock}
                            />
                            <TryItResponsePanel
                                state={response.state}
                                examples={operation.responses}
                                checks={checks}
                                host={form.serverURL.replace(/^https?:\/\//, '')}
                                context={context}
                                onCheck={reveal}
                                onStop={response.stop}
                            />
                        </div>
                    </div>
                </form>
            </OpenAPIPortalContainer.Provider>
        </dialog>
    );
}
