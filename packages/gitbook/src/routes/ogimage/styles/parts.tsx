import type * as React from 'react';

import type { OGImageColors } from './colors';

export type OGImageLogo = { src: string; width?: number; height?: number };

export type StyledOGImageProps = {
    siteTitle: string;
    /** Host and base path of the site, e.g. `docs.example.com/guides`. */
    siteHost: string;
    title: string;
    description: string;
    /** Titles of the closest parent pages and groups. */
    breadcrumb: string[];
    emoji: string | null;
    logo: OGImageLogo | null;
    renderIcon: (size: number) => React.ReactNode;
    /** Corner radius matching the site's corner style, for a 48px element. */
    radius: number;
    fontFamily: string;
    colors: OGImageColors;
};

export type StyledTemplate = (props: StyledOGImageProps) => React.ReactElement;

/**
 * Pick a title size that fits its length, so short titles fill the space and long ones stay legible.
 */
export function getTitleSize(title: string, max = 108) {
    const length = title.length;
    const size = length <= 18 ? 108 : length <= 32 ? 92 : length <= 56 ? 76 : 64;
    return Math.min(size, max);
}

export function Eyebrow(props: { breadcrumb: string[]; color: string }) {
    if (!props.breadcrumb.length) {
        return null;
    }

    return (
        <div
            style={{
                display: 'flex',
                marginBottom: 20,
                fontSize: 24,
                fontWeight: 700,
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: props.color,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
            }}
        >
            {props.breadcrumb.join('  /  ')}
        </div>
    );
}

export function Title(props: { title: string; color: string; size: number }) {
    return (
        <div
            style={{
                fontSize: props.size,
                fontWeight: 700,
                letterSpacing: '-0.03em',
                lineHeight: 1.04,
                color: props.color,
                lineClamp: 3,
                textWrap: 'balance',
            }}
        >
            {props.title}
        </div>
    );
}

export function Description(props: { description: string; color: string; width: string }) {
    if (!props.description) {
        return null;
    }

    return (
        <div
            style={{
                width: props.width,
                marginTop: 24,
                fontSize: 32,
                lineHeight: 1.38,
                color: props.color,
                lineClamp: 2,
            }}
        >
            {props.description}
        </div>
    );
}

/**
 * The site icon next to its name, or the logo when the site has one.
 */
export function SiteMark(props: {
    siteTitle: string;
    logo: OGImageLogo | null;
    renderIcon: (size: number) => React.ReactNode;
    color: string;
}) {
    if (props.logo) {
        return <img src={props.logo.src} alt="" style={{ height: 56 }} />;
    }

    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
            {props.renderIcon(52)}
            <div style={{ fontSize: 32, fontWeight: 700, color: props.color }}>
                {props.siteTitle}
            </div>
        </div>
    );
}
