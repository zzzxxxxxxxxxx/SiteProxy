/**
 * Shared Scramjet shell path detection.
 */

export function isScramjetShellPath(pathname, tokenPrefix) {
    if (!pathname.startsWith(tokenPrefix)) {
        return false;
    }
    const rest = pathname.slice(tokenPrefix.length);
    return /^https?\/[^/]+(?:\/|$)/i.test(rest);
}
