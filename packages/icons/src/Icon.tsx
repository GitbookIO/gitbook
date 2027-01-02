'use client';

import * as React from 'react';

import { getIconStyle } from './getIconStyle';
import { getInlineIconSourceKey } from './IconSources';
import { getIconAssetURL, useIcons } from './IconsProvider';
import { ORGANIZATION_ICON_STYLE } from './organizationIcons';
import type { IconName, IconStyle } from './types';

/**
 * Props for the icon component.
 */
export type IconProps = React.SVGProps<SVGSVGElement> & {
    /**
     * Name of the icon to render.
     */
    icon: IconName;

    /**
     * Style of the icon to render. Defaults to the current icon style from the context.
     */
    iconStyle?: IconStyle;

    /**
     * Class name to apply to the icon.
     */
    className?: string;

    /**
     * Size of the icon.
     * If none is defined, the size should be defined using CSS / class name.
     */
    size?: number;
};

/**
 * Renders an icon component from the library.
 * The icon is loaded as a standalone image.
 */
export const Icon = React.forwardRef(function Icon(
    props: IconProps,
    ref: React.Ref<SVGSVGElement>
) {
    const context = useIcons();
    const {
        icon: propIcon,
        iconStyle: propIconStyle = context.iconStyle,
        className = '',
        size,
        ...rest
    } = props;

    const [iconStyle, icon] = getIconStyle(propIconStyle, propIcon);
    const source = context.iconSources?.[getInlineIconSourceKey(iconStyle, icon)];
    const isOrganizationIcon = iconStyle === ORGANIZATION_ICON_STYLE;
    const instanceId = React.useId();
    // Icons are decorative unless the caller names them; the control they sit in carries the name.
    const isDecorative = !rest['aria-label'] && !rest['aria-labelledby'] && !rest.role;

    if (source || isOrganizationIcon) {
        let markup = source?.markup ?? '';
        if (isOrganizationIcon) {
            // A page can show the icon several times, and browsers don't paint a gradient whose id
            // is first found in a hidden copy.
            markup = markup.replaceAll(`${icon}__`, `${icon}__${instanceId}__`);
        }

        return (
            <svg
                ref={ref}
                aria-hidden={isDecorative ? true : undefined}
                {...rest}
                viewBox={source?.viewBox}
                fill="currentColor"
                style={{
                    // Nothing checks that the icon of an organization draws inside its box.
                    ...(isOrganizationIcon ? {} : { overflow: 'visible' }),
                    ...(size ? { width: size, height: size } : {}),
                    ...rest.style,
                }}
                className={`gb-icon ${className}`}
                dangerouslySetInnerHTML={{ __html: markup }}
            />
        );
    }

    const url = getIconAssetURL(context, iconStyle, icon);

    return (
        <svg
            ref={ref}
            aria-hidden={isDecorative ? true : undefined}
            {...rest}
            style={{
                ...(size ? { width: size, height: size } : {}),
                ...rest.style,
            }}
            className={`gb-icon ${className}`}
        >
            <defs>
                <mask
                    id={instanceId}
                    style={{
                        maskType: 'alpha',
                    }}
                >
                    <image
                        data-testid="mask-image"
                        href={url}
                        width="100%"
                        height="100%"
                        preserveAspectRatio="xMidYMid meet"
                    />
                </mask>
            </defs>
            <rect width="100%" height="100%" fill="currentColor" mask={`url(#${instanceId})`} />
        </svg>
    );
});
