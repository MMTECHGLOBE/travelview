import { BadRequestError } from '../utils/errors';

const MASS_TO_GRAMS: Record<string, number> = {
  mg: 0.001,
  milligram: 0.001,
  milligrams: 0.001,
  g: 1,
  gram: 1,
  grams: 1,
  kg: 1000,
  kilogram: 1000,
  kilograms: 1000,
};

const VOLUME_TO_ML: Record<string, number> = {
  ml: 1,
  millilitre: 1,
  millilitres: 1,
  milliliter: 1,
  milliliters: 1,
  cl: 10,
  l: 1000,
  litre: 1000,
  litres: 1000,
  liter: 1000,
  liters: 1000,
};

const DISCRETE_ALIASES: Record<string, string> = {
  pc: 'pcs',
  pcs: 'pcs',
  piece: 'pcs',
  pieces: 'pcs',
  unit: 'pcs',
  units: 'pcs',
  carton: 'cartons',
  cartons: 'cartons',
  bag: 'bags',
  bags: 'bags',
  pack: 'packs',
  packs: 'packs',
  bottle: 'bottles',
  bottles: 'bottles',
  crate: 'crates',
  crates: 'crates',
  roll: 'rolls',
  rolls: 'rolls',
  box: 'boxes',
  boxes: 'boxes',
  tin: 'tins',
  tins: 'tins',
};

export function normalizeUnit(unit: string): string {
  const clean = (unit || '').trim().toLowerCase();
  if (clean in DISCRETE_ALIASES) return DISCRETE_ALIASES[clean];
  return clean;
}

/**
 * Converts a quantity from `fromUnit` into `toUnit`.
 * Supports mass (kg <-> g <-> mg), volume (L <-> ml <-> cl), and matching discrete/custom units.
 */
export function convertQuantity(quantity: number, fromUnit: string, toUnit: string): number {
  const fromKey = normalizeUnit(fromUnit);
  const toKey = normalizeUnit(toUnit);

  if (fromKey === toKey) {
    return roundQty(quantity);
  }

  if (fromKey in MASS_TO_GRAMS && toKey in MASS_TO_GRAMS) {
    const grams = quantity * MASS_TO_GRAMS[fromKey];
    return roundQty(grams / MASS_TO_GRAMS[toKey]);
  }

  if (fromKey in VOLUME_TO_ML && toKey in VOLUME_TO_ML) {
    const ml = quantity * VOLUME_TO_ML[fromKey];
    return roundQty(ml / VOLUME_TO_ML[toKey]);
  }

  throw new BadRequestError(
    `Cannot convert unit "${fromUnit}" to "${toUnit}". Please use compatible units (for example, kg/g or L/ml).`
  );
}

export function roundQty(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}
