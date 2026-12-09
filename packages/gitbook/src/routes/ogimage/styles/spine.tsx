import { withAlpha } from './colors';
import { Description, Eyebrow, type StyledOGImageProps, Title, getTitleSize } from './parts';

const SPINE_WIDTH = 136;
const SPINE_LABEL_LENGTH = 440;

/**
 * A band of the primary color along the left edge, with the site icon and name, like the spine of a book.
 */
export function SpineTemplate(props: StyledOGImageProps) {
    const { colors } = props;
    const { page } = colors;

    return (
        <div
            style={{
                display: 'flex',
                width: '100%',
                height: '100%',
                background: page.background,
                color: page.text,
                fontFamily: props.fontFamily,
            }}
        >
            <div
                style={{
                    position: 'relative',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    flexShrink: 0,
                    width: SPINE_WIDTH,
                    height: '100%',
                    paddingTop: 56,
                    background: colors.primary,
                    // Light on the outer edge and shade toward the page, like a bound cover
                    backgroundImage: `linear-gradient(to right, ${withAlpha('#ffffff', 0.16)}, ${withAlpha('#ffffff', 0)} 18%, ${withAlpha('#000000', 0)} 78%, ${withAlpha('#000000', 0.22)})`,
                }}
            >
                {props.renderIcon(64)}
                {/* Rotated around its center, so it is placed as if it were already upright */}
                <div
                    style={{
                        position: 'absolute',
                        left: SPINE_WIDTH / 2 - SPINE_LABEL_LENGTH / 2,
                        bottom: 56 + SPINE_LABEL_LENGTH / 2 - 18,
                        width: SPINE_LABEL_LENGTH,
                        height: 36,
                        display: 'flex',
                        alignItems: 'center',
                        transform: 'rotate(-90deg)',
                        fontSize: 26,
                        fontWeight: 700,
                        letterSpacing: '0.12em',
                        textTransform: 'uppercase',
                        color: colors.onPrimary,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                    }}
                >
                    {props.siteTitle}
                </div>
            </div>
            <div
                style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    padding: '72px 80px 64px 80px',
                }}
            >
                <div style={{ flex: 1 }} />
                <Eyebrow breadcrumb={props.breadcrumb} color={page.accent} />
                <Title title={props.title} color={page.text} size={getTitleSize(props.title)} />
                <Description description={props.description} color={page.muted} width="92%" />
                <div style={{ flex: 1 }} />
                <div style={{ display: 'flex', fontSize: 26, color: page.muted }}>
                    {props.siteHost}
                </div>
            </div>
        </div>
    );
}
