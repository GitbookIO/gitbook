import { describe, expect, it } from 'bun:test';

import { getIconStyle } from './getIconStyle';
import { ORGANIZATION_ICON_STYLE } from './organizationIcons';
import { type IconName, IconStyle } from './types';
import { validateIconName } from './validateIconName';

describe('organization icons', () => {
    it('are valid icons', () => {
        expect(validateIconName('custom-acme')).toBe(true);
        expect(validateIconName('custom-acme-2')).toBe(true);
    });

    it('have a lowercase kebab-case name', () => {
        for (const icon of ['custom-', 'custom-Acme', 'custom-acme--2', 'custom-acme"', 'acme']) {
            expect(validateIconName(icon)).toBe(false);
        }
    });

    it('have the same style whatever the one of the site', () => {
        const icon: IconName = 'custom-acme';
        expect(getIconStyle(IconStyle.Regular, icon)).toEqual([ORGANIZATION_ICON_STYLE, icon]);
        expect(getIconStyle(IconStyle.Duotone, icon)).toEqual([ORGANIZATION_ICON_STYLE, icon]);
    });
});
