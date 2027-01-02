'use client';

import { useTheme } from 'next-themes';
import React from 'react';

import type { IconName } from '@gitbook/icons';

import { Button, ButtonGroup } from '../primitives';
import { tString, useLanguage } from '@/intl/client';

type ThemeMode = 'light' | 'system' | 'dark';

/**
 * Buttons to toggle between light/system/dark modes.
 */
export function ThemeToggler() {
    const language = useLanguage();

    const [mounted, setMounted] = React.useState(false);
    const { theme, setTheme } = useTheme();

    React.useEffect(() => {
        setMounted(true);
    }, []);

    const onSwitchMode = (to: ThemeMode) => {
        setTheme(to);
    };

    return (
        <ButtonGroup className="gap-2" combinedShape={false}>
            <ThemeButton
                active={mounted && theme === 'light'}
                icon="sun-bright"
                onClick={() => onSwitchMode('light')}
                title={tString(language, 'switch_to_light_theme')}
            />
            <ThemeButton
                active={mounted && theme === 'system'}
                icon="desktop"
                onClick={() => onSwitchMode('system')}
                title={tString(language, 'switch_to_system_theme')}
            />
            <ThemeButton
                active={mounted && theme === 'dark'}
                icon="moon"
                onClick={() => onSwitchMode('dark')}
                title={tString(language, 'switch_to_dark_theme')}
            />
        </ButtonGroup>
    );
}

function ThemeButton(props: {
    icon: IconName;
    onClick: () => void;
    title: string;
    active: boolean;
}) {
    const { icon, onClick, title, active } = props;
    return (
        <Button
            type="button"
            onClick={onClick}
            label={title}
            variant="blank"
            size="small"
            active={active}
            // Colour alone doesn't mark the selected theme with enough contrast (WCAG 1.4.11).
            className={active ? 'ring-1 ring-inset ring-primary-11' : undefined}
            icon={icon}
            iconOnly
        />
    );
}
