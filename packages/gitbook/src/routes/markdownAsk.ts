import { isAIEnabled } from '@/components/utils/isAIChatEnabled';
import { renderAskSourcesMarkdown, streamSiteAskAnswer } from '@/lib/ask';
import type { AskVisitorAgent } from '@/lib/ask-visitor';
import type { GitBookSiteContext } from '@/lib/context';
import { linkerWithMarkdownPages } from '@/lib/links';
import { fromPageMarkdown, toPageMarkdown } from '@/lib/markdownPage';
import { serveMarkdown } from '@/routes/markdownPage';

/**
 * Options to steer the AI answer served as markdown.
 */
export interface ServeAskMarkdownOptions {
    /**
     * The end goal the calling agent is trying to accomplish on behalf of the user,
     * passed via the `?goal=` search parameter. Used by the backend to steer the answer.
     */
    goal?: string;

    /**
     * Headers of the visitor asking the question, forwarded to the backend to classify the asker.
     */
    visitorAgent?: AskVisitorAgent;
}

/**
 * Serve an AI answer as markdown for a page.
 */
export async function serveAskMarkdown(
    context: GitBookSiteContext,
    rawQuestion: string,
    options: ServeAskMarkdownOptions = {}
) {
    if (!isAIEnabled(context.customization.ai.mode)) {
        return new Response('Not Found', { status: 404 });
    }

    return serveMarkdown(async () => {
        const question = rawQuestion.trim();
        const goal = options.goal?.trim() || undefined;

        if (
            !question ||
            // Some crawlers just follows the example URL
            question === '<question>' ||
            question === '<question'
        ) {
            return 'You forgot to pass a question in the `?ask=` parameter. Append a question to the URL in the `?ask=<question>` search parameter to get a complete answer and associated sources.';
        }

        const latestAnswer = await streamSiteAskAnswer(context, question, {
            goal,
            visitorAgent: options.visitorAgent,
        });

        if (!latestAnswer || !latestAnswer.answer || !('markdown' in latestAnswer.answer)) {
            return `We couldn't answer this question.`;
        }

        const markdownLinker = linkerWithMarkdownPages(context.linker);
        const answerMarkdown = toPageMarkdown(
            await fromPageMarkdown(
                {
                    ...context,
                    linker: markdownLinker,
                },
                {
                    markdown: latestAnswer.answer.markdown,
                    pagePath: '',
                }
            )
        );
        const sourcesMarkdown = await renderAskSourcesMarkdown(
            context,
            latestAnswer?.sources ?? [],
            { markdownLinks: true }
        );

        let result = `# Answer\n\nQuestion asked:\n\n${toMarkdownCodeBlock(question)}\n\n`;
        result += answerMarkdown.trim();
        result += '\n\n';

        if (sourcesMarkdown) {
            result += '# Sources:\n\n';
            result += sourcesMarkdown;
            result += '\n\n';
        }

        return result;
    });
}

/**
 * Wrap untrusted text in a fenced code block so it renders verbatim and cannot
 * start new markdown blocks. The fence is longer than any backtick run in the
 * text, so the text cannot close it.
 */
export function toMarkdownCodeBlock(text: string): string {
    const longestBacktickRun = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
    const fence = '`'.repeat(Math.max(3, longestBacktickRun + 1));
    return `${fence}\n${text}\n${fence}`;
}
