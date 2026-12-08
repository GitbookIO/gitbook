'use client';

import { OpenAPISelect } from '../OpenAPISelect';
import { t, tString } from '../translate';
import { Field } from './TryItFields';
import { TryItSection, type TryItSectionState } from './TryItSection';
import type { TryItMediaType } from './types';
import type { TryItForm } from './useTryItForm';

export function TryItBody(
    props: TryItSectionState & {
        mediaTypes: TryItMediaType[];
        form: TryItForm;
        showMissing: boolean;
    }
) {
    const { mediaTypes, form, showMissing, ...section } = props;
    const { context } = section;
    const { translation } = context;
    const { mediaType, bodyText } = form;
    if (!mediaType) {
        return null;
    }

    return (
        <TryItSection
            {...section}
            title={t(translation, 'body')}
            controls={
                mediaTypes.length > 1 ? (
                    <OpenAPISelect
                        stateKey="tryit-media-type"
                        items={mediaTypes.map((item, index) => ({
                            key: index,
                            label: item.mediaType,
                        }))}
                        value={form.mediaTypeIndex}
                        onChange={(key) => form.selectMediaType(Number(key))}
                        icon={context.icons.chevronDown}
                        placement="bottom end"
                    >
                        {(item) => item.label}
                    </OpenAPISelect>
                ) : (
                    <span className="openapi-tryit-media-type">{mediaType.mediaType}</span>
                )
            }
        >
            {mediaType.kind === 'raw' ? (
                <>
                    {mediaType.examples.length > 1 ? (
                        <select
                            className="openapi-tryit-input openapi-tryit-input-small"
                            aria-label="Example"
                            key={form.mediaTypeIndex}
                            defaultValue=""
                            onChange={(event) => {
                                const example = mediaType.examples[Number(event.target.value)];
                                if (example) {
                                    form.setBodyText(example.value);
                                }
                            }}
                        >
                            <option value="" disabled>
                                Example
                            </option>
                            {mediaType.examples.map((example, index) => (
                                <option key={index} value={index}>
                                    {example.label}
                                </option>
                            ))}
                        </select>
                    ) : null}
                    <textarea
                        className="openapi-tryit-input openapi-tryit-code"
                        aria-label={tString(translation, 'body')}
                        spellCheck={false}
                        rows={Math.min(18, Math.max(4, bodyText.split('\n').length + 1))}
                        value={bodyText}
                        onChange={(event) => form.setBodyText(event.target.value)}
                    />
                </>
            ) : mediaType.kind === 'binary' ? (
                <input
                    type="file"
                    className="openapi-tryit-file"
                    aria-label={tString(translation, 'body')}
                    onChange={(event) =>
                        form.updateBodyFiles({
                            name: '',
                            files: Array.from(event.target.files ?? []),
                        })
                    }
                />
            ) : (
                mediaType.fields.map((field) => (
                    <Field
                        key={field.name}
                        field={field}
                        invalid={showMissing}
                        value={form.bodyFields[field.name] ?? ''}
                        onChange={(value) => form.updateBodyField({ name: field.name, value })}
                    >
                        {field.binary ? (
                            <input
                                type="file"
                                multiple
                                className="openapi-tryit-file"
                                onChange={(event) =>
                                    form.updateBodyFiles({
                                        name: field.name,
                                        files: Array.from(event.target.files ?? []),
                                    })
                                }
                            />
                        ) : undefined}
                    </Field>
                ))
            )}
        </TryItSection>
    );
}
