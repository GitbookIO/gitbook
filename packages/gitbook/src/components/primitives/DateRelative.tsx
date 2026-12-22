'use client';

import React from 'react';

import { Tooltip } from './Tooltip';
import { formatDateTime, formatRelative } from '@/components/utils/dates';
import { useLanguage } from '@/intl/client';

/**
 * Display a date as a relative time.
 */
export function DateRelative(props: { value: string }) {
    const { value } = props;
    const language = useLanguage();
    const [now, setNow] = React.useState<number>(Date.now());

    React.useEffect(() => {
        const interval = setInterval(
            () => {
                setNow(Date.now());
            },
            30 * 60 * 1000
        );

        return () => {
            clearInterval(interval);
        };
    }, []);

    const date = new Date(value);
    return (
        <Tooltip label={formatDateTime(date, language.locale)}>
            <time data-visual-test="transparent" suppressHydrationWarning={true} dateTime={value}>
                {formatRelative(language.locale, now - date.getTime())}
            </time>
        </Tooltip>
    );
}
