import { describe, expect, it } from "vitest";
import {
  accountEntryFromApi,
  accountRows,
  bulkDeliveryErrorsFromApi,
  createDeliverySchema,
  createPaymentSchema,
  deliveryChangesToApi,
  deliveryErrorsFromApi,
  deliveryFromApi,
  newDeliveriesToApi,
  paymentErrorsFromApi,
  paymentFromApi,
  paymentToApi,
} from "./supplierAccount";

const messages = {
  required: "required",
  dateInvalid: "date",
  timeInvalid: "time",
  amountInvalid: "amount",
  quantityInvalid: "quantity",
  priceInvalid: "price",
};

const stamps = { created_at: "2026-10-12T08:00:00Z", updated_at: "2026-10-12T08:00:00Z" };

const at = "2026-10-12T10:00:00.000Z";

const delivery = {
  resource: "2",
  quantity: 100,
  price: 300,
  date: "2026-10-12",
  time: "10:00",
  note: "Bidons",
};

function messagesOf(result: { error?: { issues: { path: PropertyKey[]; message: string }[] } }) {
  return Object.fromEntries(
    (result.error?.issues ?? []).map((issue) => [issue.path.join("."), issue.message]),
  );
}

describe("createPaymentSchema", () => {
  it("requires the paying project, an amount above zero, a date and a time", () => {
    expect(
      messagesOf(
        createPaymentSchema(messages).safeParse({
          project: "",
          amount: 0,
          date: "",
          time: "",
          note: "",
        }),
      ),
    ).toEqual({ project: "required", amount: "amount", date: "required", time: "required" });
  });
});

describe("createDeliverySchema", () => {
  const schema = createDeliverySchema(messages);

  it("accepts a delivery given for free", () => {
    expect(schema.safeParse({ ...delivery, price: 0 }).success).toBe(true);
  });

  it("requires the resource, a quantity above zero and a price", () => {
    expect(
      messagesOf(schema.safeParse({ ...delivery, resource: "", quantity: 0, price: Number.NaN })),
    ).toEqual({ resource: "required", quantity: "quantity", price: "price" });
  });
});

describe("accountEntryFromApi", () => {
  it("reads a delivery with its resource, its quantity and the balance after it", () => {
    expect(
      accountEntryFromApi({
        type: "delivery",
        id: 4,
        date: at,
        amount: "300.00",
        resource: 2,
        resource_name: "mercury",
        quantity: "100.000",
        batch: null,
        is_initial: false,
        notes: "",
        created_by_name: "Aicha",
        recorded_at: at,
        balance: "700.00",
      }),
    ).toEqual({
      key: "delivery-4",
      type: "delivery",
      resourceId: "2",
      projectId: undefined,
      id: "4",
      at,
      amount: 300,
      resource: { kind: "mercury", name: "mercury" },
      quantity: 100,
      batch: null,
      isInitial: false,
      note: "",
      byName: "Aicha",
      balance: 700,
    });
  });

  it("reads a payment with no resource", () => {
    expect(
      accountEntryFromApi({
        type: "payment",
        id: 4,
        date: at,
        amount: "1000.00",
        resource: null,
        resource_name: null,
        quantity: null,
        batch: null,
        is_initial: false,
        notes: "Avance",
        created_by_name: null,
        recorded_at: at,
        balance: "1000.00",
      }),
    ).toMatchObject({ key: "payment-4", resource: undefined, quantity: undefined, byName: null });
  });
});

describe("paymentFromApi", () => {
  it("reads the payment's project, amount, date and notes", () => {
    expect(
      paymentFromApi({
        id: 7,
        supplier: 5,
        supplier_name: "Sidi",
        project: 3,
        project_name: "Zouérat 1",
        amount: "1000.00",
        paid_at: at,
        notes: "Avance",
        created_by_name: "Aicha",
        ...stamps,
      }),
    ).toEqual({ id: "7", project: "3", amount: 1000, at, note: "Avance" });
  });
});

describe("deliveryFromApi", () => {
  it("reads the delivery with its resource named by type", () => {
    expect(
      deliveryFromApi({
        id: 4,
        supplier: 5,
        supplier_name: "Sidi",
        resource: 2,
        resource_name: "mercury",
        is_stockable: true,
        project: 3,
        project_name: "Zouérat 1",
        quantity: "100.000",
        price: "300.00",
        delivered_at: at,
        notes: "",
        is_initial: true,
        batch: null,
        invoice_number: null,
        invoiced_at: null,
        created_by_name: "Aicha",
        ...stamps,
      }),
    ).toEqual({
      id: "4",
      resource: {
        id: "2",
        kind: "mercury",
        name: "mercury",
        projectId: "3",
        projectName: "Zouérat 1",
      },
      quantity: 100,
      price: 300,
      at,
      note: "",
      isInitial: true,
    });
  });
});

describe("paymentToApi", () => {
  it("sends the paying project, the amount as typed, the moment and the notes", () => {
    expect(
      paymentToApi(
        { project: "3", amount: 1000, date: "2026-10-12", time: "10:00", note: "Avance" },
        at,
      ),
    ).toEqual({ project: 3, amount: "1000", paid_at: at, notes: "Avance" });
  });
});

describe("newDeliveriesToApi", () => {
  it("sends the supplier once, each row with the shared moment and notes", () => {
    const values = {
      project: "3",
      date: "2026-10-12",
      time: "10:00",
      note: "Bidons",
      rows: [
        { resource: "2", quantity: 100, price: 300 },
        { resource: "8", quantity: 5, price: Number.NaN },
      ],
    };

    expect(newDeliveriesToApi("5", values, at)).toEqual({
      supplier: 5,
      deliveries: [
        { resource: 2, quantity: "100.000", price: "300", delivered_at: at, notes: "Bidons" },
        { resource: 8, quantity: "5.000", delivered_at: at, notes: "Bidons" },
      ],
    });
  });
});

describe("bulkDeliveryErrorsFromApi", () => {
  it("reads errors by row, or the message about them all", () => {
    expect(bulkDeliveryErrorsFromApi({ deliveries: [{}, { resource: ["Non."] }] })).toEqual({
      rows: [{}, { resource: "Non." }],
      message: undefined,
    });
    expect(bulkDeliveryErrorsFromApi({ deliveries: ["Un seul projet."] })).toEqual({
      rows: [],
      message: "Un seul projet.",
    });
  });
});

describe("accountRows", () => {
  const history = {
    type: "delivery" as const,
    date: at,
    amount: "300.00",
    resource: 2,
    resource_name: "mercury",
    quantity: "100.000",
    is_initial: false,
    notes: "",
    created_by_name: "Aicha",
    recorded_at: at,
    balance: "700.00",
  };

  const line = (id: number, batch: string | null) => accountEntryFromApi({ ...history, id, batch });

  it("gathers a batch's lines where its first stands, even when others lie between", () => {
    const entries = [line(1, "a"), line(2, null), line(3, "a"), line(4, "b")];
    const keys = (opened: string[]) => accountRows(entries, new Set(opened)).map((row) => row.key);

    expect(keys([])).toEqual(["batch-a", "delivery-2", "delivery-4"]);
    expect(keys(["a"])).toEqual([
      "batch-a",
      "delivery-1",
      "delivery-3",
      "delivery-2",
      "delivery-4",
    ]);
  });
});

describe("deliveryChangesToApi", () => {
  it("never sends the resource, nor the quantity of an initial delivery", () => {
    expect(deliveryChangesToApi(delivery, at, false)).toEqual({
      quantity: "100.000",
      price: "300",
      delivered_at: at,
      notes: "Bidons",
    });
    expect(deliveryChangesToApi(delivery, at, true)).toEqual({
      price: "300",
      delivered_at: at,
      notes: "Bidons",
    });
  });
});

describe("errors from the backend", () => {
  it("puts a payment's errors on our fields", () => {
    expect(paymentErrorsFromApi({ amount: "Trop.", paid_at: "Futur." })).toEqual({
      amount: "Trop.",
      date: "Futur.",
    });
  });

  it("puts a delivery's errors on our fields", () => {
    expect(
      deliveryErrorsFromApi({
        resource: "Sans fournisseur.",
        quantity: "Utilisé.",
        delivered_at: "Futur.",
      }),
    ).toEqual({ resource: "Sans fournisseur.", quantity: "Utilisé.", date: "Futur." });
  });
});
