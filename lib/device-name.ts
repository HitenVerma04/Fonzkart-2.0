// A device's full name: the brand, then the model, with the brand said once. Many model names already start with
// their brand ("OnePlus Nord 4", "Vivo Y16", "Realme GT 5G"), others do not ("iPhone 15", "Galaxy S23").
//   deviceName('OnePlus', 'OnePlus Nord 4') → 'OnePlus Nord 4'
//   deviceName('Apple', 'iPhone 15')        → 'Apple iPhone 15'
export function deviceName(brand: string | null | undefined, model: string | null | undefined): string {
    const b = (brand ?? '').trim();
    const m = (model ?? '').trim();
    if (!b) return m;
    if (!m) return b;
    const lowerModel = m.toLowerCase();
    const lowerBrand = b.toLowerCase();
    return lowerModel === lowerBrand || lowerModel.startsWith(`${lowerBrand} `) ? m : `${b} ${m}`;
}
