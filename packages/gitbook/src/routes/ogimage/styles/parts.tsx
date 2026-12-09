import type * as React from 'react';

import type { OGImageColors, SurfaceColors } from './colors';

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
 * Pick a title size from its length, so short titles fill the space and long ones stay legible.
 */
export function getTitleSize(title: string, sizes: [number, number, number, number]) {
    const length = title.length;
    return length <= 18 ? sizes[0] : length <= 32 ? sizes[1] : length <= 56 ? sizes[2] : sizes[3];
}

export function Eyebrow(props: { breadcrumb: string[]; color: string; marginBottom?: number }) {
    if (!props.breadcrumb.length) {
        return null;
    }

    return (
        <div
            style={{
                marginBottom: props.marginBottom ?? 22,
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: props.color,
                lineClamp: 1,
            }}
        >
            {props.breadcrumb.join('  ›  ')}
        </div>
    );
}

export function Title(props: {
    title: string;
    color: string;
    size: number;
    lines?: number;
    align?: 'left' | 'center';
}) {
    return (
        <div
            style={{
                fontSize: props.size,
                fontWeight: 700,
                letterSpacing: props.size >= 72 ? '-0.035em' : '-0.025em',
                lineHeight: 1.04,
                color: props.color,
                textAlign: props.align,
                lineClamp: props.lines ?? 3,
                textWrap: 'balance',
                // Keeps descenders of the last line inside the clamped box
                paddingBottom: '0.08em',
            }}
        >
            {props.title}
        </div>
    );
}

export function Description(props: {
    description: string;
    color: string;
    width?: string | number;
    lines?: number;
    size?: number;
    align?: 'left' | 'center';
    marginTop?: number;
}) {
    if (!props.description) {
        return null;
    }

    return (
        <div
            style={{
                width: props.width,
                marginTop: props.marginTop ?? 20,
                fontSize: props.size ?? 30,
                lineHeight: 1.4,
                color: props.color,
                textAlign: props.align,
                lineClamp: props.lines ?? 2,
                textWrap: 'pretty',
            }}
        >
            {props.description}
        </div>
    );
}

/**
 * The site's logo, or its icon next to its name.
 * A logo is drawn for the site header, so on another surface it sits on a chip of the header color.
 */
export function SiteMark(props: {
    siteTitle: string;
    logo: OGImageLogo | null;
    renderIcon: (size: number) => React.ReactNode;
    /** The surface the mark is drawn on. */
    surface: SurfaceColors;
    /** The site header's colors, which the logo is designed for. */
    header: SurfaceColors;
    size?: number;
}) {
    const size = props.size ?? 44;

    if (props.logo) {
        const logo = (
            <img
                src={props.logo.src}
                alt=""
                style={{ height: size * 1.05, maxWidth: size * 7, objectFit: 'contain' }}
            />
        );
        // A row keeps the logo and its chip at their own width inside a stretching column
        return (
            <div style={{ display: 'flex' }}>
                {props.surface.background === props.header.background ? (
                    logo
                ) : (
                    <div
                        style={{
                            display: 'flex',
                            padding: `${size * 0.32}px ${size * 0.5}px`,
                            borderRadius: size,
                            background: props.header.background,
                            boxShadow: `0 0 0 1px ${props.header.line}`,
                        }}
                    >
                        {logo}
                    </div>
                )}
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: size * 0.36 }}>
            {props.renderIcon(size)}
            <div
                style={{
                    fontSize: size * 0.62,
                    fontWeight: 700,
                    letterSpacing: '-0.01em',
                    color: props.surface.text,
                    maxWidth: size * 11,
                    lineClamp: 1,
                }}
            >
                {props.siteTitle}
            </div>
        </div>
    );
}

/**
 * The site's address on one line, cut with an ellipsis when it doesn't fit.
 */
export function SiteHost(props: { host: string; color: string; maxWidth: number }) {
    return (
        <div
            style={{
                maxWidth: props.maxWidth,
                fontSize: 22,
                letterSpacing: '0.01em',
                color: props.color,
                lineClamp: 1,
                wordBreak: 'break-all',
            }}
        >
            {props.host}
        </div>
    );
}
