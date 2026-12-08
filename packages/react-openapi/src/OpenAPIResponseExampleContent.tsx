'use client';

import type { Key } from './OpenAPISelect';
import { OpenAPISelect, type OpenAPISelectItem, useSelectState } from './OpenAPISelect';
import { OpenAPIStatusCode } from './OpenAPIStatusCode';
import { StaticSection } from './StaticSection';
import { createStateKey } from './utils';

type OpenAPIResponseExampleItem = OpenAPISelectItem & {
    statusCode: string;
    body: React.ReactNode;
};

/**
 * Get the state of the response examples select.
 */
export function useResponseExamplesState(initialKey: Key = 'default') {
    return useSelectState(getResponseExampleStateKey(), initialKey);
}

export function OpenAPIResponseExampleContent(props: {
    items: OpenAPIResponseExampleItem[];
    selectIcon?: React.ReactNode;
    /** Shown at the end of the header. */
    aside?: React.ReactNode;
}) {
    const { items, selectIcon, aside } = props;

    return (
        <StaticSection
            header={
                <>
                    <OpenAPIResponseExampleHeader selectIcon={selectIcon} items={items} />
                    {aside}
                </>
            }
            className="openapi-response-examples"
        >
            <OpenAPIResponseExampleBody items={items} />
        </StaticSection>
    );
}

function OpenAPIResponseExampleHeader(props: {
    items: OpenAPIResponseExampleItem[];
    selectIcon?: React.ReactNode;
}) {
    const { items, selectIcon } = props;

    if (items.length === 1) {
        const item = items[0];

        if (!item) {
            return null;
        }

        return (
            <span className="openapi-response-examples-statuscode-title">
                <OpenAPIResponseExampleItem item={item} />
            </span>
        );
    }

    return (
        <OpenAPISelect
            items={items}
            icon={selectIcon}
            stateKey={getResponseExampleStateKey()}
            placement="bottom start"
        >
            {(item) => <OpenAPIResponseExampleItem item={item} />}
        </OpenAPISelect>
    );
}

function OpenAPIResponseExampleItem(props: { item: OpenAPIResponseExampleItem }) {
    const { item } = props;
    return (
        <>
            <OpenAPIStatusCode
                statusCode={item.statusCode}
                className="openapi-response-examples-statuscode"
            />
            <span className="openapi-response-examples-statuscode-label">{item.label}</span>
        </>
    );
}

function OpenAPIResponseExampleBody(props: { items: OpenAPIResponseExampleItem[] }) {
    const { items } = props;
    const state = useResponseExamplesState(items[0]?.key);

    const selectedItem = items.find((item) => item.key === state.key) ?? items[0];

    if (!selectedItem) {
        return null;
    }

    return <div className="openapi-response-examples-panel">{selectedItem.body}</div>;
}

/**
 * Return the state key for the response examples. Not scoped to a block so the selected response
 * stays in sync across every operation on the page (like the code sample language selector).
 */
function getResponseExampleStateKey() {
    return createStateKey('openapi-responses');
}
