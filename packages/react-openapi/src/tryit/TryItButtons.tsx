import type { OpenAPIClientContext } from '../context';

export function TryItCloseButton(props: { label: string; onClick: () => void }) {
    return (
        <button
            type="button"
            className="openapi-tryit-icon-button"
            aria-label={props.label}
            onClick={props.onClick}
        >
            <svg aria-hidden="true" viewBox="0 0 16 16" fill="none">
                <path
                    d="M4 4l8 8M12 4l-8 8"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                />
            </svg>
        </button>
    );
}

export function TryItAddButton(props: {
    disabled?: boolean;
    context: OpenAPIClientContext;
    onClick: () => void;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            className="openapi-tryit-add"
            disabled={props.disabled}
            onClick={props.onClick}
        >
            {props.context.icons.plus}
            {props.children}
        </button>
    );
}
