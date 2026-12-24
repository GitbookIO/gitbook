import { jsXml } from 'json-xml-parse';

/** Keys of an object for the nodes that aren't elements. */
export const XML_ATTRIBUTES_KEY = '@';
export const XML_CONTENT_KEY = '#';
export const XML_TEXT_KEY = '#text';
export const XML_CDATA_KEY = '#cdata';

const ENTITIES: Record<string, string> = {
    '&lt;': '<',
    '&gt;': '>',
    '&apos;': "'",
    '&quot;': '"',
    '&amp;': '&',
};

/**
 * This function converts an object to XML.
 */
export function json2xml(data: Record<string, any>) {
    // The library has no text or CDATA nodes next to elements, so they are written as elements first.
    return jsXml
        .toXmlString(data, { beautify: true })
        .replace(/\s*<#text>([\s\S]*?)<\/#text>\s*/g, '$1')
        .replace(
            /\s*<#cdata>([\s\S]*?)<\/#cdata>\s*/g,
            (_match: string, content: string) =>
                `<![CDATA[${content.replace(/&(lt|gt|apos|quot|amp);/g, (entity) => ENTITIES[entity] ?? entity)}]]>`
        );
}
