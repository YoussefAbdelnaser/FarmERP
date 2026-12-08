import { Decimal, d, type DecimalInput } from "./money";

/**
 * Egyptian land and weight units. Areas are stored in square metres, weights in kilograms.
 * 1 feddan = 24 qirat = 4,200.83 m²; 1 qirat = 24 sahm = 175.035 m².
 */
export const M2_PER_FEDDAN = new Decimal("4200.833");
export const QIRAT_PER_FEDDAN = 24;
export const M2_PER_QIRAT = M2_PER_FEDDAN.div(QIRAT_PER_FEDDAN);
export const KG_PER_TON = 1000;

export const feddanToM2 = (feddan: DecimalInput) => d(feddan).times(M2_PER_FEDDAN);
export const m2ToFeddan = (m2: DecimalInput) => d(m2).div(M2_PER_FEDDAN);

export function feddanQiratToM2(feddan: DecimalInput, qirat: DecimalInput = 0, m2: DecimalInput = 0): Decimal {
  return feddanToM2(feddan).plus(d(qirat).times(M2_PER_QIRAT)).plus(d(m2));
}

/** Split an area into whole feddans, whole qirats and remaining square metres. */
export function m2ToFeddanQirat(m2Value: DecimalInput): { feddan: number; qirat: number; m2: Decimal } {
  const total = d(m2Value);
  const feddan = total.div(M2_PER_FEDDAN).floor();
  const rest = total.minus(feddan.times(M2_PER_FEDDAN));
  const qirat = rest.div(M2_PER_QIRAT).floor();
  const m2 = rest.minus(qirat.times(M2_PER_QIRAT)).toDecimalPlaces(2);
  return { feddan: feddan.toNumber(), qirat: qirat.toNumber(), m2 };
}

/**
 * Kilograms in one unit of an item, for weight units. Feeding is planned and recorded in kg;
 * stock may be kept in tons or grams. Other units (bags, pieces...) return 1: quantities are
 * then taken as-is in the item's own unit.
 */
export function kgPerUnit(unit: string): Decimal {
  if (unit === "TON") return d(KG_PER_TON);
  if (unit === "GRAM") return d("0.001");
  return d(1);
}

export const tonToKg =(t: DecimalInput) => d(t).times(KG_PER_TON);
export const kgToTon = (kg: DecimalInput) => d(kg).div(KG_PER_TON);
/** Price per ton -> price per kg (e.g. silage 3,500 EGP/t -> 3.50 EGP/kg). */
export const pricePerTonToPerKg = (p: DecimalInput) => d(p).div(KG_PER_TON);
