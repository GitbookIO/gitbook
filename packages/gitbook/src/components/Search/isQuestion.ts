const questionWords = new Set([
    'who',
    'what',
    'where',
    'when',
    'why',
    'how',
    'explain',
    'is',
    'are',
    'was',
    'were',
    'do',
    'does',
    'did',
    'which',
    'whom',
    'whose',
    'can',
    'have',
    'give',
    'tell',
    'show',
    'find',
]);

const MIN_QUESTION_WORDS = 3;

/**
 * Return true if an input query reads as a question rather than as keywords.
 * Kept strict: each match can start an AI answer.
 */
export function isQuestion(query: string): boolean {
    const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);

    if (words.length < MIN_QUESTION_WORDS) {
        return false;
    }

    return query.includes('?') || questionWords.has(words[0] ?? '');
}
