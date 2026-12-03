// Text for comparing names: no accents, lower case, letters and digits only.
const ACCENTS = new RegExp('[\\u0300-\\u036f]', 'g');

export const norm = (s: string) => s.normalize('NFD').replace(ACCENTS, '').toLowerCase().replace(/[^a-z0-9]/g, '');
