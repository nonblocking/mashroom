
type Logger = {
    error(message: string, ...args: any[]): void;
}

const ENV_TEMPLATE_REGEX = /\${env\.([A-Za-z_][A-Za-z0-9_]*)}/g;
export const INVALID_PLUGIN_NAME_CHARACTERS = /[/?]/;

const isTemplate = (templateStr: string) => templateStr.indexOf('${') !== -1;

/**
 * Replaces ${env.NAME} by the value of the property NAME in context.env.
 * Other expressions are not supported, because templates can originate from untrusted sources (e.g. remote plugin definitions).
 * NOTE: Never evaluate templates as code, it's not possible to reliably detect malicious expressions.
 */
export const safeEvaluateStringTemplate = (templateStr: string, context: any): string => {
    if (!isTemplate(templateStr)) {
        return templateStr;
    }
    if (isTemplate(templateStr.replace(ENV_TEMPLATE_REGEX, ''))) {
        throw new Error(`Template contains unsupported expressions, only \${env.NAME} is allowed: ${templateStr}`);
    }

    const env = context.env ?? {};
    return templateStr.replace(ENV_TEMPLATE_REGEX, (_, name) => String(Object.hasOwn(env, name) ? env[name] : undefined));
};

export const evaluateTemplatesInConfigObject = (config: any, logger: Logger): void => {
    // Currently, only environment variables can be used in templates
    const context = {
        env: {...process.env},
    };

    const replaceStringValues = (config: any) => {
        for (const propName in config) {
            if (propName in config) {
                const value = config[propName];
                if (typeof (value) === 'string') {
                    try {
                        config[propName] = safeEvaluateStringTemplate(value, context);
                    } catch (error) {
                        logger.error('Evaluating template string in config failed', error);
                    }
                } else if (typeof (value) === 'object') {
                    replaceStringValues(value);
                }
            }
        }
    };

    replaceStringValues(config);
};
