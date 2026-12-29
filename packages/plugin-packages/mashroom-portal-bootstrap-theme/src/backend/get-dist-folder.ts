import {resolve} from 'path';

export default () => {
    if (process.env.NODE_ENV === 'test') {
        return resolve(__dirname, '../..', 'dist');
    }
    return __dirname;
};
