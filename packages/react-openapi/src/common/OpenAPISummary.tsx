import type { OpenAPIContext } from '../context';
import { OpenAPIPath } from '../OpenAPIPath';
import type { OpenAPIOperationData, OpenAPIWebhookData } from '../types';
import { getOperationTitle } from '../utils';
import { OpenAPIBadge, getOperationBadges } from './OpenAPIBadge';
import { OpenAPIMcpBadge } from './OpenAPIMcpBadge';
import { OpenAPIStability, hasStabilityBadge } from './OpenAPIStability';

export function OpenAPISummary(props: {
    data: OpenAPIOperationData | OpenAPIWebhookData;
    context: OpenAPIContext;
}) {
    const { data, context } = props;
    const { operation } = data;

    const title = getOperationTitle(data);
    const badges = getOperationBadges(operation);
    const hasTags =
        operation.deprecated ||
        hasStabilityBadge(operation['x-stability']) ||
        operation['x-gitbook-mcp'] ||
        badges.length > 0;

    return (
        <div
            className="openapi-summary"
            id={!context.headless && operation.summary ? undefined : context.id}
        >
            {hasTags && (
                <div className="openapi-summary-tags">
                    {operation.deprecated && <div className="openapi-deprecated">Deprecated</div>}
                    {operation['x-stability'] && (
                        <OpenAPIStability stability={operation['x-stability']} />
                    )}
                    {operation['x-gitbook-mcp'] && (
                        <OpenAPIMcpBadge url={operation['x-gitbook-mcp-url']} context={context} />
                    )}
                    {badges.map((badge, index) => (
                        <OpenAPIBadge key={index} badge={badge} />
                    ))}
                </div>
            )}
            {!context.headless && title
                ? context.renderHeading({
                      deprecated: operation.deprecated ?? false,
                      stability: operation['x-stability'],
                      title,
                  })
                : null}
            {'path' in data ? <OpenAPIPath data={data} context={context} /> : null}
        </div>
    );
}
