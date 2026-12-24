import { describe, expect, it } from 'bun:test';

import { parseOpenAPI } from '@gitbook/openapi-parser';

import { resolveOpenAPIWebhook } from './resolveOpenAPIWebhook';

describe('#resolveOpenAPIWebhook', () => {
    it('should resolve to null for webhook keys that are not HTTP methods or non-object operations', async () => {
        const { filesystem } = await parseOpenAPI({
            value: JSON.stringify({
                openapi: '3.2.0',
                info: { title: 'Records API', version: '1.0.0' },
                webhooks: {
                    recordUpdated: {
                        description: 'Fires when a record changes.',
                        post: {
                            summary: 'Record updated',
                            responses: { '200': { description: 'OK' } },
                        },
                        query: {
                            summary: 'Record queried',
                            responses: { '200': { description: 'OK' } },
                        },
                    },
                    malformedWebhook: {
                        post: 'not an operation object',
                    },
                },
            }),
            rootURL: 'memory://spec.json',
        });

        const invalidResults = await Promise.all(
            ['description', 'constructor', '__proto__'].map((method) =>
                resolveOpenAPIWebhook(filesystem, { name: 'recordUpdated', method })
            )
        );
        expect(invalidResults).toEqual([null, null, null]);

        expect(
            await resolveOpenAPIWebhook(filesystem, { name: 'malformedWebhook', method: 'post' })
        ).toBe(null);
        expect(
            await resolveOpenAPIWebhook(filesystem, { name: 'recordUpdated', method: 'post' })
        ).toMatchObject({ operation: { summary: 'Record updated' } });
        expect(
            await resolveOpenAPIWebhook(filesystem, { name: 'recordUpdated', method: 'query' })
        ).toMatchObject({ operation: { summary: 'Record queried' } });
    });
});
