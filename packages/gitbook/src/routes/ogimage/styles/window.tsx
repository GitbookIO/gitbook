import { hexToRgba } from '@gitbook/colors';

import { type SurfaceColors, onBrand, shiftColor } from './colors';
import {
    Description,
    Eyebrow,
    SiteHost,
    SiteMark,
    type StyledOGImageProps,
    Title,
    getTitleSize,
} from './parts';

const SIDEBAR = [112, 84, 128, 96, 72, 118, 90, 104];
const ACTIVE_ITEM = 3;

/**
 * The page title on a canvas in the brand color, next to a glimpse of the docs site it belongs to.
 */
export function WindowTemplate(props: StyledOGImageProps) {
    const { colors } = props;
    const { page, header } = colors;
    const canvas = colors.brandedHeader ? header : onBrand(colors.primary);
    const brand = canvas.background;
    // A lighter tone in the top left corner and a darker one in the bottom right, each fading out
    const light = (alpha: number) => shiftColor(brand, { lightness: 0.12, hue: -12, alpha });
    const shade = (alpha: number) => shiftColor(brand, { lightness: -0.14, hue: 18, alpha });
    // A window radius follows the site's corners, scaled to the window
    const radius = Math.max(props.radius * 1.5, 8);

    return (
        <div
            style={{
                position: 'relative',
                display: 'flex',
                width: '100%',
                height: '100%',
                background: brand,
                backgroundImage: [
                    `radial-gradient(ellipse 70% 90% at 0% 0%, ${light(0.85)}, ${light(0)})`,
                    `radial-gradient(ellipse 60% 80% at 100% 100%, ${shade(0.9)}, ${shade(0)})`,
                ].join(', '),
                color: canvas.text,
                fontFamily: props.fontFamily,
                overflow: 'hidden',
            }}
        >
            <div
                style={{
                    position: 'absolute',
                    left: 72,
                    top: 64,
                    bottom: 60,
                    width: 520,
                    display: 'flex',
                    flexDirection: 'column',
                }}
            >
                <SiteMark
                    siteTitle={props.siteTitle}
                    logo={colors.brandedHeader ? props.logo : null}
                    renderIcon={props.renderIcon}
                    surface={canvas}
                    header={colors.header}
                    size={40}
                />
                <div style={{ flex: 1 }} />
                <Eyebrow breadcrumb={props.breadcrumb} color={canvas.muted} marginBottom={18} />
                <Title
                    title={props.title}
                    color={canvas.text}
                    size={getTitleSize(props.title, [80, 68, 56, 48])}
                    lines={4}
                />
                <Description
                    description={props.description}
                    color={canvas.muted}
                    size={26}
                    lines={props.title.length > 40 ? 2 : 3}
                />
                <div style={{ flex: 1 }} />
                <SiteHost host={props.siteHost} color={canvas.muted} maxWidth={520} />
            </div>
            {/* A glass bezel around the window, open past the right and bottom edges */}
            <div
                style={{
                    position: 'absolute',
                    left: 652,
                    top: 104,
                    width: 640,
                    height: 620,
                    display: 'flex',
                    padding: 10,
                    borderRadius: radius + 10,
                    background: canvas.tint,
                    border: `1px solid ${canvas.line}`,
                    boxShadow: '0 40px 80px -24px rgba(0, 0, 0, 0.45)',
                }}
            >
                <div
                    style={{
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                        borderRadius: radius,
                        overflow: 'hidden',
                        background: page.background,
                        boxShadow: '0 2px 10px rgba(0, 0, 0, 0.18)',
                    }}
                >
                    <WindowHeader {...props} />
                    <div style={{ flex: 1, display: 'flex' }}>
                        <Sidebar page={page} accent={colors.primary} />
                        <Content
                            page={page}
                            primary={colors.primary}
                            dark={colors.dark}
                            radius={radius}
                        />
                    </div>
                </div>
            </div>
        </div>
    );
}

function WindowHeader(props: StyledOGImageProps) {
    const { colors } = props;
    const { header } = colors;

    return (
        <div
            style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                height: 76,
                flexShrink: 0,
                padding: '0 28px',
                background: header.background,
                borderBottom: `1px solid ${colors.brandedHeader ? header.background : colors.page.line}`,
            }}
        >
            <SiteMark
                siteTitle={props.siteTitle}
                logo={props.logo}
                renderIcon={props.renderIcon}
                surface={header}
                header={colors.header}
                size={30}
            />
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    width: 200,
                    height: 38,
                    padding: '0 14px',
                    borderRadius: 19,
                    background: header.tint,
                    border: `1px solid ${header.line}`,
                }}
            >
                <div
                    style={{
                        width: 14,
                        height: 14,
                        borderRadius: 7,
                        border: `2px solid ${header.muted}`,
                    }}
                />
                <Bar width={80} height={8} color={hexToRgba(header.text, 0.25)} />
            </div>
        </div>
    );
}

function Sidebar(props: { page: SurfaceColors; accent: string }) {
    const { page } = props;
    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                width: 196,
                flexShrink: 0,
                padding: '26px 14px',
                borderRight: `1px solid ${page.line}`,
            }}
        >
            {SIDEBAR.map((width, index) => (
                <div
                    key={index}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        height: 30,
                        padding: '0 12px',
                        borderRadius: 8,
                        background:
                            index === ACTIVE_ITEM ? hexToRgba(props.accent, 0.12) : undefined,
                    }}
                >
                    <Bar
                        width={width}
                        height={9}
                        color={index === ACTIVE_ITEM ? props.accent : page.line}
                    />
                </div>
            ))}
        </div>
    );
}

function Content(props: { page: SurfaceColors; primary: string; dark: boolean; radius: number }) {
    const { page, primary } = props;
    const codeBackground = props.dark ? hexToRgba('#000000', 0.35) : '#0f1117';
    // Lines of code, as the width and color of each token
    const code: [number, string][][] = [
        [
            [60, shiftColor(primary, { lightness: 0.2, hue: 40 })],
            [140, '#d1d5db'],
        ],
        [
            [36, '#6b7280'],
            [96, shiftColor(primary, { lightness: 0.25 })],
            [70, '#d1d5db'],
        ],
        [
            [36, '#6b7280'],
            [120, shiftColor(primary, { lightness: 0.2, hue: -50 })],
        ],
    ];
    return (
        <div
            style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                padding: '34px 36px',
                gap: 14,
            }}
        >
            <Bar width={96} height={9} color={page.accent} />
            <Bar width={300} height={22} color={hexToRgba(page.text, 0.85)} marginTop={6} />
            <Bar width={190} height={22} color={hexToRgba(page.text, 0.85)} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
                {[340, 320, 352, 210].map((width, index) => (
                    <Bar key={index} width={width} height={9} color={page.line} />
                ))}
            </div>
            {/* A hint block, in the primary color like on the site */}
            <div
                style={{
                    display: 'flex',
                    gap: 14,
                    marginTop: 10,
                    padding: '16px 18px',
                    borderRadius: Math.min(props.radius, 14),
                    background: hexToRgba(primary, 0.1),
                    border: `1px solid ${hexToRgba(primary, 0.25)}`,
                }}
            >
                <div
                    style={{
                        width: 20,
                        height: 20,
                        flexShrink: 0,
                        borderRadius: 10,
                        background: primary,
                    }}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 5 }}>
                    <Bar width={250} height={9} color={hexToRgba(primary, 0.55)} />
                    <Bar width={170} height={9} color={hexToRgba(primary, 0.55)} />
                </div>
            </div>
            <div
                style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 11,
                    marginTop: 6,
                    padding: '18px 20px',
                    borderRadius: Math.min(props.radius, 14),
                    background: codeBackground,
                }}
            >
                {code.map((tokens, index) => (
                    <div key={index} style={{ display: 'flex', gap: 10 }}>
                        {tokens.map(([width, color], tokenIndex) => (
                            <Bar key={tokenIndex} width={width} height={9} color={color} />
                        ))}
                    </div>
                ))}
            </div>
        </div>
    );
}

function Bar(props: { width: number; height: number; color: string; marginTop?: number }) {
    return (
        <div
            style={{
                width: props.width,
                height: props.height,
                flexShrink: 0,
                marginTop: props.marginTop,
                borderRadius: props.height / 2,
                background: props.color,
            }}
        />
    );
}
