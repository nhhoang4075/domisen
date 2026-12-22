export interface HistoryField {
  deviceId: string;
  field: string;
}

export const HISTORY_FIELDS: readonly HistoryField[] = [
  { deviceId: "living/climate", field: "temp" },
  { deviceId: "living/climate", field: "humidity" },
  { deviceId: "kitchen/gas", field: "ppm_raw" },
  { deviceId: "living/light-sensor", field: "light_raw" },
  { deviceId: "balcony/rain", field: "rain_raw" },
];

export const isHistoryField = (deviceId: string, field: string): boolean =>
  HISTORY_FIELDS.some((h) => h.deviceId === deviceId && h.field === field);
