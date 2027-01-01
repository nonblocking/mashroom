
/*
 * Serialize a value for the use within an inline script.
 * Escapes <, otherwise a "</script>" in the data (e.g. in the username) would break out of the script element (XSS)
 */
// eslint-disable-next-line import/prefer-default-export
export const toInlineScriptJson = (value: unknown): string => {
    // JSON.stringify() returns undefined for undefined
    return String(JSON.stringify(value)).replace(/</g, '\\u003c');
};
