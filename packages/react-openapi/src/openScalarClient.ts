import '@scalar/api-client/style.css';
import type { ApiClientModal, createApiClientModal } from '@scalar/api-client/modal';
import type { WorkspaceStore, createWorkspaceStore } from '@scalar/workspace-store/client';

import { isOperationMethod } from '@gitbook/openapi-parser/operations';

import type { PrefillInputContextData } from './OpenAPIPrefillContextProvider';
import type { OpenAPIOperationData } from './types';
import { createProxyFetch } from './util/proxy-fetch';
import { resolveTryItPrefillForOperation } from './util/tryit-prefill';

/** What the module served at `scalarRuntimeURL` exports. */
export type ScalarRuntime = {
    createApiClientModal: typeof createApiClientModal;
    createWorkspaceStore: typeof createWorkspaceStore;
};

type ScalarClient = {
    modal: ApiClientModal;
    store: WorkspaceStore;
    /** Loaded documents, by URL. */
    documents: Map<string, Promise<boolean>>;
};

let client: ScalarClient | null = null;

/** Open the Scalar API Client on an operation once its document is loaded, until the signal aborts. */
export async function openScalarClient(args: {
    runtime: ScalarRuntime;
    operation: Pick<OpenAPIOperationData, 'method' | 'path' | 'securities' | 'servers'>;
    specUrl: string;
    proxyUrl: string | undefined;
    prefillInputContext: PrefillInputContextData | null;
    signal: AbortSignal;
}): Promise<void> {
    const { runtime, operation, specUrl, proxyUrl, prefillInputContext, signal } = args;

    client ??= createScalarClient(runtime);
    const { modal, store, documents } = client;

    // The client is shared by every operation of the page, so its options are replaced each time.
    modal.updateOptions(
        {
            ...resolveTryItPrefillForOperation({ operation, prefillInputContext }),
            proxyUrl,
            customFetch: createProxyFetch(proxyUrl),
        },
        true
    );
    // The client only follows its `proxyUrl` option on the next tick, too late for the document.
    store.update('x-scalar-active-proxy', proxyUrl);

    const loading = documents.get(specUrl) ?? store.addDocument({ name: specUrl, url: specUrl });
    documents.set(specUrl, loading);
    if (!(await loading)) {
        documents.delete(specUrl);
    }
    if (signal.aborted) {
        return;
    }
    signal.addEventListener('abort', () => modal.modalState.hide(), { once: true });

    const { path, method } = operation;
    modal.open({
        documentSlug: specUrl,
        path,
        method: isOperationMethod(method) ? method.toLowerCase() : method,
    });
}

function createScalarClient(runtime: ScalarRuntime): ScalarClient {
    const el = document.createElement('div');
    el.className = 'scalar-app';
    document.body.append(el);

    const store = runtime.createWorkspaceStore();
    return {
        modal: runtime.createApiClientModal({ el, workspaceStore: store }),
        store,
        documents: new Map(),
    };
}
