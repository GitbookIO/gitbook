import { onBrand, withAlpha } from './colors';
import {
    Description,
    Eyebrow,
    SiteMark,
    type StyledOGImageProps,
    Title,
    getTitleSize,
} from './parts';

/**
 * The page title on a sheet rising from the bottom of a background in the primary color.
 */
export function SheetTemplate(props: StyledOGImageProps) {
    const { colors } = props;
    const canvas = colors.brandedHeader ? colors.header : onBrand(colors.primary);
    const { page } = colors;
    // The logo goes where the site shows it: on the brand color for a branded header, on the page otherwise
    const logoOnCanvas = props.logo && colors.brandedHeader;
    const logoOnSheet = props.logo && !colors.brandedHeader;
    const radius = props.radius * 1.75;
    const sheet = {
        position: 'absolute',
        left: 72,
        right: 72,
        top: 132,
        bottom: -48,
        borderRadius: radius,
    } as const;

    return (
        <div
            style={{
                position: 'relative',
                display: 'flex',
                width: '100%',
                height: '100%',
                background: canvas.background,
                backgroundImage: `radial-gradient(ellipse 70% 120% at 100% 0%, ${withAlpha('#ffffff', 0.22)}, ${withAlpha('#ffffff', 0)} 70%)`,
                fontFamily: props.fontFamily,
            }}
        >
            <div
                style={{
                    position: 'absolute',
                    left: 72,
                    right: 72,
                    top: 40,
                    height: 56,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    color: canvas.text,
                }}
            >
                {logoOnSheet ? null : (
                    <SiteMark
                        siteTitle={props.siteTitle}
                        logo={logoOnCanvas ? props.logo : null}
                        renderIcon={props.renderIcon}
                        color={canvas.text}
                    />
                )}
                <div style={{ fontSize: 24, color: canvas.muted }}>{props.siteHost}</div>
            </div>
            <div
                style={{
                    ...sheet,
                    left: 112,
                    right: 32,
                    top: 112,
                    background: withAlpha(page.background, 0.3),
                }}
            />
            <div
                style={{
                    ...sheet,
                    left: 92,
                    right: 52,
                    top: 122,
                    background: withAlpha(page.background, 0.55),
                }}
            />
            <div
                style={{
                    ...sheet,
                    display: 'flex',
                    flexDirection: 'column',
                    padding: '56px 64px',
                    background: page.background,
                    boxShadow: '0 24px 60px rgba(0, 0, 0, 0.25)',
                    color: page.text,
                }}
            >
                {logoOnSheet ? (
                    <img src={props.logo!.src} alt="" style={{ height: 48, marginBottom: 32 }} />
                ) : null}
                <Eyebrow breadcrumb={props.breadcrumb} color={page.accent} />
                <Title title={props.title} color={page.text} size={getTitleSize(props.title, 84)} />
                <Description description={props.description} color={page.muted} width="88%" />
            </div>
        </div>
    );
}
