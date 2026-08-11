/**
 * Explicit unit normalization for Intelligence Spine measurements.
 * Never invents values for missing measurements.
 */

export type NormalizedMeasurement = {
  name: string;
  value: number;
  unit: string;
  normalizedUnit: string;
  normalizedValue: number;
  conversionApplied: boolean;
};

const LENGTH_TO_METERS: Record<string, number> = {
  m: 1,
  meter: 1,
  meters: 1,
  cm: 0.01,
  millimeter: 0.001,
  mm: 0.001,
  in: 0.0254,
  inch: 0.0254,
  inches: 0.0254,
  ft: 0.3048,
  foot: 0.3048,
  feet: 0.3048,
  yd: 0.9144,
  yard: 0.9144,
  yards: 0.9144,
};

const MASS_TO_KG: Record<string, number> = {
  kg: 1,
  kilogram: 1,
  kilograms: 1,
  g: 0.001,
  gram: 0.001,
  grams: 0.001,
  lb: 0.45359237,
  lbs: 0.45359237,
  pound: 0.45359237,
  pounds: 0.45359237,
};

const TIME_TO_SECONDS: Record<string, number> = {
  s: 1,
  sec: 1,
  secs: 1,
  second: 1,
  seconds: 1,
  ms: 0.001,
  millisecond: 0.001,
  milliseconds: 0.001,
  min: 60,
  mins: 60,
  minute: 60,
  minutes: 60,
};

const SPEED_TO_MPS: Record<string, number> = {
  "m/s": 1,
  mps: 1,
  "km/h": 1000 / 3600,
  kph: 1000 / 3600,
  mph: 0.44704,
};

function canon(unit: string): string {
  return unit.trim().toLowerCase();
}

export function normalizeMeasurement(input: {
  name: string;
  value: number;
  unit: string;
}): NormalizedMeasurement {
  const unit = canon(input.unit);

  if (LENGTH_TO_METERS[unit] != null) {
    return {
      name: input.name,
      value: input.value,
      unit: input.unit,
      normalizedUnit: "m",
      normalizedValue: input.value * LENGTH_TO_METERS[unit]!,
      conversionApplied: unit !== "m" && unit !== "meter" && unit !== "meters",
    };
  }
  if (MASS_TO_KG[unit] != null) {
    return {
      name: input.name,
      value: input.value,
      unit: input.unit,
      normalizedUnit: "kg",
      normalizedValue: input.value * MASS_TO_KG[unit]!,
      conversionApplied: unit !== "kg" && unit !== "kilogram" && unit !== "kilograms",
    };
  }
  if (TIME_TO_SECONDS[unit] != null) {
    return {
      name: input.name,
      value: input.value,
      unit: input.unit,
      normalizedUnit: "s",
      normalizedValue: input.value * TIME_TO_SECONDS[unit]!,
      conversionApplied: !["s", "sec", "secs", "second", "seconds"].includes(unit),
    };
  }
  if (SPEED_TO_MPS[unit] != null) {
    return {
      name: input.name,
      value: input.value,
      unit: input.unit,
      normalizedUnit: "m/s",
      normalizedValue: input.value * SPEED_TO_MPS[unit]!,
      conversionApplied: unit !== "m/s" && unit !== "mps",
    };
  }

  // Percent / score / dimensionless — preserve as-is.
  return {
    name: input.name,
    value: input.value,
    unit: input.unit,
    normalizedUnit: input.unit,
    normalizedValue: input.value,
    conversionApplied: false,
  };
}

export function normalizePayloadMeasurements(
  measurements:
    | Array<{ name: string; value: number; unit: string }>
    | undefined,
): NormalizedMeasurement[] {
  if (!measurements?.length) return [];
  return measurements.map(normalizeMeasurement);
}
