
import {resolve} from 'path';
import cpy from 'cpy';

async function copy() {
    const targetThemeFolder = resolve('..', '..', 'plugin-packages', process.argv[2]);

    console.info('Copying default theme from:', targetThemeFolder);

    await cpy(`${targetThemeFolder}/dist/**/*`, `${import.meta.dirname}/dist`);
    await cpy(`${targetThemeFolder}/views/**/*`, `${import.meta.dirname}/views`);
}

copy();
