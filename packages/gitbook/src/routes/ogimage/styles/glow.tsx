import { shiftColor } from './colors';
import {
    Description,
    Eyebrow,
    SiteHost,
    SiteMark,
    type StyledOGImageProps,
    Title,
    getTitleSize,
} from './parts';

const ORB_RADIUS = 620;
// Below the bottom right corner, so the orb rises into the image without reaching the title
const ORB_CENTER = { x: 1260, y: 980 };

/**
 * The page title next to an orb in the primary color rising from the corner, lit at its rim.
 */
export function GlowTemplate(props: StyledOGImageProps) {
    const { colors } = props;
    const { page, primary, dark } = colors;
    const tone = (shift: { alpha?: number; hue?: number; lightness?: number }) =>
        shiftColor(primary, { ...shift, chroma: 0.02 });
    const at = `${ORB_CENTER.x}px ${ORB_CENTER.y}px`;

    return (
        <div
            style={{
                position: 'relative',
                display: 'flex',
                width: '100%',
                height: '100%',
                background: page.background,
                color: page.text,
                fontFamily: props.fontFamily,
                overflow: 'hidden',
            }}
        >
            {/* The glow around the orb, drifting to a neighboring hue as it fades */}
            <div
                style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: `radial-gradient(circle at ${at}, ${tone({ alpha: dark ? 0.55 : 0.35, hue: 30 })} ${ORB_RADIUS - 40}px, ${tone({ alpha: dark ? 0.18 : 0.1, hue: -30 })} ${ORB_RADIUS + 120}px, ${tone({ alpha: 0, hue: -30 })} ${ORB_RADIUS + 340}px)`,
                }}
            />
            <div
                style={{
                    position: 'absolute',
                    left: ORB_CENTER.x - ORB_RADIUS,
                    top: ORB_CENTER.y - ORB_RADIUS,
                    width: ORB_RADIUS * 2,
                    height: ORB_RADIUS * 2,
                    borderRadius: '50%',
                    // Lit from the top left, darker and warmer away from the light
                    backgroundImage: `radial-gradient(circle at 30% 20%, ${tone({ hue: -20, lightness: dark ? 0.02 : 0.08 })}, ${tone({ hue: 10, lightness: -0.08 })} 45%, ${tone({ hue: 25, lightness: -0.22 })} 75%)`,
                    border: `2px solid ${tone({ hue: -10, lightness: 0.25 })}`,
                    boxShadow: `0 0 40px 4px ${tone({ alpha: dark ? 0.8 : 0.55, lightness: 0.12 })}`,
                }}
            />
            <div
                style={{
                    position: 'absolute',
                    inset: 72,
                    display: 'flex',
                    flexDirection: 'column',
                }}
            >
                <SiteMark
                    siteTitle={props.siteTitle}
                    logo={props.logo}
                    renderIcon={props.renderIcon}
                    surface={page}
                    header={colors.header}
                />
                <div style={{ flex: 1, minHeight: 36 }} />
                <div style={{ display: 'flex', flexDirection: 'column', width: 720 }}>
                    <Eyebrow breadcrumb={props.breadcrumb} color={page.accent} />
                    <Title
                        title={props.title}
                        color={page.text}
                        size={getTitleSize(props.title, [104, 88, 70, 58])}
                        lines={3}
                    />
                    <Description
                        description={props.description}
                        color={page.muted}
                        lines={props.title.length > 32 ? 1 : 2}
                    />
                </div>
                <div style={{ flex: 1, minHeight: 36 }} />
                <SiteHost host={props.siteHost} color={page.muted} maxWidth={720} />
            </div>
        </div>
    );
}
