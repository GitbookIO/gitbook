import {
    Description,
    Eyebrow,
    SiteMark,
    type StyledOGImageProps,
    Title,
    getTitleSize,
} from './parts';

/**
 * The page's emoji, or the site's initial when it has none, drawn large in the corner.
 */
export function PageIconTemplate(props: StyledOGImageProps) {
    const { colors } = props;
    const surface = colors.header;
    // A light tint of the primary color sets the light theme apart from a blank page
    const background = colors.brandedHeader
        ? surface.background
        : colors.dark
          ? colors.page.background
          : colors.scale[1];

    return (
        <div
            style={{
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                width: '100%',
                height: '100%',
                padding: '72px 80px',
                background,
                color: surface.text,
                fontFamily: props.fontFamily,
            }}
        >
            <div
                style={{
                    position: 'absolute',
                    right: -90,
                    bottom: -150,
                    width: 520,
                    height: 520,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transform: 'rotate(-12deg)',
                    fontSize: props.emoji ? 380 : 560,
                    fontWeight: 700,
                    lineHeight: 1,
                    color: surface.tint,
                }}
            >
                {props.emoji ?? props.siteTitle.slice(0, 1).toUpperCase()}
            </div>
            <SiteMark
                siteTitle={props.siteTitle}
                logo={props.logo}
                renderIcon={props.renderIcon}
                color={surface.text}
            />
            <div style={{ flex: 1 }} />
            <div style={{ display: 'flex', flexDirection: 'column', width: 740 }}>
                <Eyebrow breadcrumb={props.breadcrumb} color={surface.accent} />
                <Title
                    title={props.title}
                    color={surface.text}
                    size={props.title.length > 56 ? 52 : getTitleSize(props.title, 88)}
                />
                <Description description={props.description} color={surface.muted} width="100%" />
            </div>
        </div>
    );
}
