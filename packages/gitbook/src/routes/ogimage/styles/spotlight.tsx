import { hexToRgba } from '@gitbook/colors';

import { shiftColor } from './colors';
import {
    Description,
    SiteHost,
    SiteMark,
    type StyledOGImageProps,
    Title,
    getTitleSize,
} from './parts';

const TILE = 156;
const TILE_TOP = 84;
const TILE_CENTER = TILE_TOP + TILE / 2;

/**
 * The page's emoji, or the site's icon, on a glossy tile in a spotlight, above the centered title.
 */
export function SpotlightTemplate(props: StyledOGImageProps) {
    const { colors } = props;
    // The header falls back to the page colors when it isn't branded
    const surface = colors.header;
    const { primary, dark, brandedHeader } = colors;
    const glow = brandedHeader ? '#ffffff' : primary;
    const clear = hexToRgba(glow, 0);
    const ring = brandedHeader
        ? hexToRgba(surface.text, 0.3)
        : hexToRgba(primary, dark ? 0.5 : 0.32);

    return (
        <div
            style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: '100%',
                height: '100%',
                background: surface.background,
                color: surface.text,
                fontFamily: props.fontFamily,
                overflow: 'hidden',
            }}
        >
            {/* The spotlight falling on the tile */}
            <div
                style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: `radial-gradient(ellipse 42% 62% at 50% 0%, ${hexToRgba(glow, brandedHeader ? 0.28 : dark ? 0.4 : 0.22)}, ${clear})`,
                }}
            />
            {/* A halo around the tile, and rings spreading from it and fading out */}
            <div
                style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: `radial-gradient(circle at 50% ${TILE_CENTER}px, ${hexToRgba(glow, brandedHeader ? 0.22 : dark ? 0.3 : 0.18)}, ${clear} 280px)`,
                }}
            />
            <div
                style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: `repeating-radial-gradient(circle at 50% ${TILE_CENTER}px, ${clear} 0px, ${clear} 54px, ${ring} 55px, ${ring} 56.5px, ${clear} 57.5px, ${clear} 60px)`,
                    maskImage: `radial-gradient(circle at 50% ${TILE_CENTER}px, black 10%, transparent 58%)`,
                }}
            />
            <Tile {...props} />
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    width: 1000,
                    marginTop: 44,
                }}
            >
                <Title
                    title={props.title}
                    color={surface.text}
                    size={getTitleSize(props.title, [84, 72, 58, 50])}
                    lines={2}
                    align="center"
                />
                <Description
                    description={props.description}
                    color={surface.muted}
                    width={860}
                    size={28}
                    lines={props.title.length > 32 ? 1 : 2}
                    align="center"
                    marginTop={18}
                />
            </div>
            <div style={{ flex: 1 }} />
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 20,
                    marginBottom: 52,
                }}
            >
                <SiteMark
                    siteTitle={props.siteTitle}
                    logo={props.logo}
                    renderIcon={props.renderIcon}
                    surface={surface}
                    header={colors.header}
                    size={36}
                />
                <div
                    style={{
                        width: 5,
                        height: 5,
                        borderRadius: 3,
                        background: hexToRgba(surface.text, 0.35),
                    }}
                />
                <SiteHost host={props.siteHost} color={surface.muted} maxWidth={480} />
            </div>
        </div>
    );
}

function Tile(props: StyledOGImageProps) {
    const { colors } = props;
    const { primary } = colors;
    const box = {
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: TILE,
        height: TILE,
        marginTop: TILE_TOP,
        flexShrink: 0,
        // Corner radius follows the site's corners, scaled to the tile
        borderRadius: Math.min((props.radius * TILE) / 40, TILE / 2),
    } as const;
    const bevel = [
        'inset 0 2px 1px rgba(255, 255, 255, 0.55)',
        'inset 0 -6px 14px rgba(0, 0, 0, 0.22)',
        '0 1px 2px rgba(0, 0, 0, 0.2)',
    ];
    const drop = (alpha: number) => `0 28px 56px -16px ${shiftColor(primary, { alpha })}`;

    // On a brand-colored background, the tile is frosted glass instead of more of the same color
    if (colors.brandedHeader) {
        return (
            <div
                style={{
                    ...box,
                    backgroundImage: `linear-gradient(160deg, ${hexToRgba('#ffffff', 0.38)}, ${hexToRgba('#ffffff', 0.12)})`,
                    border: `1.5px solid ${hexToRgba('#ffffff', 0.45)}`,
                    boxShadow: [
                        'inset 0 2px 1px rgba(255, 255, 255, 0.5)',
                        '0 28px 56px -18px rgba(0, 0, 0, 0.35)',
                    ].join(', '),
                    fontSize: 88,
                    lineHeight: 1,
                }}
            >
                {props.emoji ?? props.renderIcon(88)}
            </div>
        );
    }

    if (props.emoji) {
        return (
            <div
                style={{
                    ...box,
                    position: 'relative',
                    backgroundImage: `linear-gradient(160deg, ${shiftColor(primary, { lightness: 0.14, hue: -14 })}, ${primary} 55%, ${shiftColor(primary, { lightness: -0.12, hue: 12 })})`,
                    boxShadow: [...bevel, drop(0.75)].join(', '),
                    fontSize: 84,
                    lineHeight: 1,
                }}
            >
                {/* Gloss on the upper half */}
                <div
                    style={{
                        position: 'absolute',
                        left: 0,
                        right: 0,
                        top: 0,
                        height: TILE / 2,
                        borderRadius: `${box.borderRadius}px ${box.borderRadius}px 0 0`,
                        backgroundImage:
                            'linear-gradient(to bottom, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0))',
                    }}
                />
                <div
                    style={{
                        display: 'flex',
                        filter: 'drop-shadow(0 6px 10px rgba(0, 0, 0, 0.25))',
                    }}
                >
                    {props.emoji}
                </div>
            </div>
        );
    }

    return (
        <div
            style={{
                ...box,
                background: colors.dark
                    ? shiftColor(colors.page.background, { lightness: 0.06 })
                    : '#ffffff',
                border: `1px solid ${hexToRgba(colors.page.text, 0.1)}`,
                boxShadow: [...bevel, drop(colors.dark ? 0.6 : 0.45)].join(', '),
            }}
        >
            {props.renderIcon(88)}
        </div>
    );
}
