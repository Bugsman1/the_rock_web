import type { ApiSchema } from "@/lib/api/client";
import { fromDecimal } from "@/lib/format";
import type { IsoTimestamp } from "@/lib/format";
import type { Park } from "@/lib/parks";

export type ParkTransfer = {
  id: string;
  from: Park;
  to: Park;
  bagCount: number;
  cost: number;
  at: IsoTimestamp;
  notes: string;
  byName: string;
};

export function parkTransferFromApi(transfer: ApiSchema<"ParkTransfer">): ParkTransfer {
  return {
    id: String(transfer.id),
    from: transfer.from_park,
    to: transfer.to_park,
    bagCount: transfer.bags_count,
    cost: fromDecimal(transfer.cost),
    at: transfer.transferred_at,
    notes: transfer.notes ?? "",
    byName: transfer.created_by_name ?? "",
  };
}
