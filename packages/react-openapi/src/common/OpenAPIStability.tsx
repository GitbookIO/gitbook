import type { OpenAPIStability as OpenAPIStabilityType } from '@gitbook/openapi-parser';

const stabilityEnum: Record<OpenAPIStabilityType, string> = {
    experimental: 'Experimental',
    alpha: 'Alpha',
    beta: 'Beta',
} as const;

/**
 * Whether a badge exists for a stability level.
 */
export function hasStabilityBadge(stability: string | undefined) {
    return stability !== undefined && Object.hasOwn(stabilityEnum, stability);
}

export function OpenAPIStability(props: { stability: OpenAPIStabilityType }) {
    const { stability } = props;

    const foundStability = stabilityEnum[stability];

    if (!foundStability) {
        return null;
    }

    return (
        <div className={`openapi-stability openapi-stability-${foundStability.toLowerCase()}`}>
            {foundStability}
        </div>
    );
}
