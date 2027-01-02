/**
 * Name of an icon that an organization added to its own set, such as `custom-acme`.
 */
export type OrganizationIconName = `custom-${string}`;

/**
 * Style of the icons of an organization. The library has no file for them, so they only render from
 * the `iconSources` of the provider.
 */
export const ORGANIZATION_ICON_STYLE = 'organization';

const organizationIconNamePattern = /^custom-[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Check if an icon belongs to an organization. The organization may have deleted it.
 */
export function isOrganizationIconName(icon: string): icon is OrganizationIconName {
    return organizationIconNamePattern.test(icon);
}
