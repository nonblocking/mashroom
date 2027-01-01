
import {deepAssign} from '../src/model-utils';

describe('model-utils.deepAssign', () => {

    it('should merge nested objects correctly', () => {
        const obj1: any = {
            foo: 'bar',
            x: 1,
            a: [1, 2, 3],
            n: {
                m: 2
            }
        };

        const obj2: any = {
            x: 2,
            b: [],
            n: {
                o: 'o',
                p: {
                    q: 4
                }
            }
        };

        const mergedObj = deepAssign({}, obj1, obj2);

        expect(mergedObj).toEqual({
            foo: 'bar',
            x: 2,
            a: [1, 2, 3],
            b: [],
            n: {
                m: 2,
                o: 'o',
                p: {
                    q: 4
                }
            }
        });
    });

    it.each([
        '{"__proto__": {"polluted": "yes"}, "foo": "bar"}',
        '{"constructor": {"prototype": {"polluted": "yes"}}, "foo": "bar"}',
        '{"n": {"__proto__": {"polluted": "yes"}, "constructor": {"prototype": {"polluted": "yes"}}}, "foo": "bar"}',
    ])('should not pollute the prototype with %s', (json) => {
        const mergedObj = deepAssign({}, {n: {m: 2}}, JSON.parse(json));

        expect(({} as any).polluted).toBeUndefined();
        expect(mergedObj.polluted).toBeUndefined();
        expect(mergedObj.n.polluted).toBeUndefined();
        expect(Object.getPrototypeOf(mergedObj)).toBe(Object.prototype);
        expect(mergedObj).toEqual({
            n: {
                m: 2,
            },
            foo: 'bar',
        });
    });

    it('should not merge into inherited properties', () => {
        const mergedObj = deepAssign({}, {toString: {foo: 'bar'}});

        expect(Object.hasOwn(mergedObj, 'toString')).toBeTruthy();
        expect(mergedObj.toString).toEqual({foo: 'bar'});
        expect((Object.prototype.toString as any).foo).toBeUndefined();
    });

});
