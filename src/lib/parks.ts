import type { ApiSchema } from "./api/client";

export type Park = ApiSchema<"ParkEnum">;

export const parks = ["east", "west"] as const satisfies readonly Park[];

export const PARK_TRANSFER_COST_PER_BAG = 500;

export function isPark(value: string): value is Park {
  return parks.some((park) => park === value);
}

export function otherPark(park: Park): Park {
  return park === "east" ? "west" : "east";
}
