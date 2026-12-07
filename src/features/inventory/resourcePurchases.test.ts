import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import {
  API,
  decrease,
  issuesOf,
  schemaMessages as messages,
  server,
  serveInventory,
} from "./inventoryTesting";
import {
  createPurchasePaymentSchema,
  purchasePaymentErrorsFromApi,
  purchasePaymentToApi,
} from "./resourcePurchases";
import { resourceChangeFromApi } from "./resources";
import { getUnpaidPurchases, payPurchase } from "./resourcesApi";

serveInventory();

const priced = resourceChangeFromApi({
  ...decrease,
  id: 12,
  change_type: "increase",
  refining_operation: null,
  price: "300.00",
});
const unpriced = { ...priced, price: undefined };

describe("createPurchasePaymentSchema", () => {
  it("asks a price above zero only for a purchase that has none", () => {
    expect(
      issuesOf(createPurchasePaymentSchema(messages, unpriced).safeParse({ price: 0 })),
    ).toEqual({ price: "above zero" });
    expect(createPurchasePaymentSchema(messages, unpriced).safeParse({ price: 50 }).success).toBe(
      true,
    );
    expect(
      createPurchasePaymentSchema(messages, priced).safeParse({ price: Number.NaN }).success,
    ).toBe(true);
  });
});

describe("purchasePaymentToApi", () => {
  it("sends a price only for a purchase that has none", () => {
    expect(purchasePaymentToApi(unpriced, { price: 50 })).toEqual({ price: "50" });
    expect(purchasePaymentToApi(priced, { price: Number.NaN })).toEqual({});
  });
});

describe("purchasePaymentErrorsFromApi", () => {
  it("puts the backend's price error on the price", () => {
    expect(purchasePaymentErrorsFromApi({ price: "Déjà payé." })).toEqual({ price: "Déjà payé." });
    expect(purchasePaymentErrorsFromApi({})).toEqual({});
  });
});

describe("getUnpaidPurchases", () => {
  it("reads the resource's purchases not paid yet", async () => {
    server.use(
      http.get(`${API}/resources/2/increases/`, () =>
        HttpResponse.json({ count: 1, results: [{ ...decrease, id: 12, price: "300.00" }] }),
      ),
    );

    expect(await getUnpaidPurchases("2")).toMatchObject([{ id: "12", price: 300 }]);
    expect(await getUnpaidPurchases("../users")).toEqual([]);
  });
});

describe("payPurchase", () => {
  it("pays a purchase from the cash once per key", async () => {
    let body: unknown;
    let key: string | null = null;
    server.use(
      http.post(`${API}/resources/2/increases/12/pay/`, async ({ request }) => {
        body = await request.json();
        key = request.headers.get("Idempotency-Key");
        return HttpResponse.json({}, { status: 201 });
      }),
    );

    expect(await payPurchase("2", unpriced, { price: 50 }, "key-1")).toEqual({ ok: true });
    expect(body).toEqual({ price: "50" });
    expect(key).toBe("key-1");
  });

  it("shows the backend's refusal on the price", async () => {
    server.use(
      http.post(`${API}/resources/2/increases/12/pay/`, () =>
        HttpResponse.json({ price: ["Déjà payé."] }, { status: 400 }),
      ),
    );

    expect(await payPurchase("2", priced, { price: Number.NaN }, "key-1")).toEqual({
      ok: false,
      fieldErrors: { price: "Déjà payé." },
      failed: false,
    });
  });
});
