import { redactConsole, redactErrorPage } from '@/lib/redact-logs';

export async function register(): Promise<void> {
    redactErrorPage();
    if (process.env.NEXT_RUNTIME === 'nodejs') {
        const { format } = await import('node:util');
        redactConsole(format);
    } else {
        redactConsole();
    }
}
