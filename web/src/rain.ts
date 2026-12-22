import type { ServerMessage } from "./shared.ts";

const RAIN = "balcony/rain";

let raining = false;

export const isRaining = (): boolean => raining;
export const setRaining = (value: boolean): void => {
  raining = value;
};

export function trackRain(message: ServerMessage): void {
  if (message.type === "snapshot") raining = message.devices[RAIN]?.state.raining === true;
  else if (message.type === "device" && message.deviceId === RAIN) raining = message.state.raining === true;
}
