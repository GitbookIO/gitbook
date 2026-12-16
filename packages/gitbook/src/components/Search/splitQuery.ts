export const QUERY_QUOTE_REGEX = /["“”]/;

/**
 * Split a search query into lowercased quoted phrases and whitespace-separated words.
 */
export function splitQuery(text: string): string[] {
    const phrases: string[] = [];
    const words: string[] = [];

    for (const [index, part] of text.toLowerCase().split(QUERY_QUOTE_REGEX).entries()) {
        if (index % 2 === 1) {
            const phrase = part.trim();
            if (phrase.length > 0) {
                phrases.push(phrase);
            }
            continue;
        }
        for (const word of part.split(/\s+/)) {
            if (word.length > 0) {
                words.push(word);
            }
        }
    }

    return [...phrases, ...words];
}
