import { type ClassValue, tcls } from '@/lib/tailwind';

/**
 * Match a string against a query and render the matching text in bold.
 */
export function HighlightQuery(props: {
    /** Query to match in the `text` */
    query: string;
    /** Text input */
    text: string;
    /** Style to apply on matching parts (default to primary) */
    highlight?: ClassValue;
}): React.ReactElement {
    const {
        query,
        text,
        highlight = [
            '-z-1',
            'relative',
            'text-bold',
            'bg-primary',
            'text-contrast-primary',
            'px-0.5',
            '-mx-0.5',
            'py-0.5',
            'rounded-sm',
            'straight-corners:rounded-xs',
            'transition-colors',
            'group-hover:bg-primary-active',
            'group-hover:text-contrast-primary-active',
            'group-[.is-active]:bg-primary-active',
            'group-[.is-active]:text-contrast-primary-active',
        ],
    } = props;
    const matches = matchString(text, query);

    return (
        <span className={tcls('relative z-2 whitespace-break-spaces')}>
            {matches.map((entry, index) => (
                <span key={index} className={tcls(entry.match ? highlight : null)}>
                    {entry.text}
                </span>
            ))}
        </span>
    );
}

interface TextMatch {
    text: string;
    match?: string;
}

function matchString(text: string, query: string): TextMatch[] {
    const words = splitQuery(query);
    const initialParts = [{ text }];

    return words.reduce((parts, word) => matchWordInParts(parts, word), initialParts);
}

function matchWordInParts(parts: TextMatch[], word: string): TextMatch[] {
    return parts.reduce((result, part) => {
        if (part.match) {
            result.push(part);
            return result;
        }

        const { text } = part;
        const index = text.toLowerCase().indexOf(word);
        if (index >= 0) {
            const before = text.slice(0, index);
            const inner = text.slice(index, index + word.length);
            const after = text.slice(index + word.length);

            if (before.length > 0) result.push({ text: before });
            if (inner.length > 0) result.push({ text: inner, match: word });
            if (after.length > 0) result.push({ text: after });

            return result;
        }

        result.push({ text });
        return result;
    }, [] as TextMatch[]);
}

export function splitQuery(text: string): string[] {
    const phrases: string[] = [];
    const words: string[] = [];

    for (const [index, part] of text
        .toLowerCase()
        .split(/["“”]/)
        .entries()) {
        if (index % 2 === 1) {
            const phrase = part.trim();
            if (phrase.length > 0) {
                phrases.push(phrase);
            }
            continue;
        }
        for (const word of part.split(' ')) {
            if (word.length > 0) {
                words.push(word);
            }
        }
    }

    return [...phrases, ...words];
}
