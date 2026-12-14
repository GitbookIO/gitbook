'use client';

import type { OpenAPIClientContext } from '../context';
import { tString } from '../translate';
import type { TryItExtraParameter } from './request';
import { TryItAddButton, TryItCloseButton } from './TryItButtons';

let nextId = 0;

/** Headers and query parameters the reader adds, which the spec doesn't declare. */
export function TryItExtraParameters(props: {
    location: 'header' | 'query';
    extras: TryItExtraParameter[];
    addLabel: React.ReactNode;
    context: OpenAPIClientContext;
    onChange: (extras: TryItExtraParameter[]) => void;
}) {
    const { location, extras, addLabel, context, onChange } = props;
    const update = (args: { index: number; patch: Partial<TryItExtraParameter> }) =>
        onChange(
            extras.map((item, position) =>
                position === args.index ? { ...item, ...args.patch } : item
            )
        );

    return (
        <>
            {extras.map((item, index) =>
                item.in === location ? (
                    <TryItPairRow
                        key={item.id ?? `extra-${index}`}
                        name={item.name}
                        context={context}
                        onNameChange={(name) => update({ index, patch: { name } })}
                        onRemove={() =>
                            onChange(extras.filter((_, position) => position !== index))
                        }
                    >
                        <input
                            className="openapi-tryit-input"
                            aria-label={tString(context.translation, 'value')}
                            placeholder={tString(context.translation, 'value')}
                            spellCheck={false}
                            autoComplete="off"
                            value={item.value}
                            onChange={(event) =>
                                update({ index, patch: { value: event.target.value } })
                            }
                        />
                    </TryItPairRow>
                ) : null
            )}
            <TryItAddButton
                context={context}
                onClick={() =>
                    onChange([...extras, { id: nextId++, in: location, name: '', value: '' }])
                }
            >
                {addLabel}
            </TryItAddButton>
        </>
    );
}

/** A name, a value and a remove button: for added parameters and map keys. */
export function TryItPairRow(props: {
    name: string;
    context: OpenAPIClientContext;
    onNameChange: (name: string) => void;
    onRemove: () => void;
    children: React.ReactNode;
}) {
    const { translation } = props.context;
    return (
        <div className="openapi-tryit-pair">
            <input
                className="openapi-tryit-input"
                aria-label={tString(translation, 'name')}
                placeholder={tString(translation, 'name')}
                spellCheck={false}
                autoComplete="off"
                value={props.name}
                onChange={(event) => props.onNameChange(event.target.value)}
            />
            <div className="openapi-tryit-pair-value">
                {props.children}
                <TryItCloseButton
                    label={tString(translation, 'tryit_remove')}
                    onClick={props.onRemove}
                />
            </div>
        </div>
    );
}
