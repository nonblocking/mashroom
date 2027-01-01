
import {isAbsolute, relative, sep} from 'path';

/**
 * Check if the path is the given folder or within.
 * Just comparing the prefix is not sufficient, because /plugins would also match /plugins-prod.
 */
export const isWithinFolder = (folder: string, path: string): boolean => {
    const relativePath = relative(folder, path);
    return relativePath !== '..' && !relativePath.startsWith(`..${sep}`) && !isAbsolute(relativePath);
};
