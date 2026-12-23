import { isPlainObject } from 'lodash-es';

/** Deeply clones and converts a class instance to a plain object. */
export function toPlainObject<T extends object>(obj: T): T {
  return isPlainObject(obj) ? obj : structuredClone(obj);
}
