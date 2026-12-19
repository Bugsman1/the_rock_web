import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { formatMoney } from "@/lib/format";
import messages from "@/messages/fr.json";
import { API, openAt, server, serveAccounting, text } from "./accountingTesting";
import type { Asked } from "./accountingTesting";

const asked: Asked = {};
serveAccounting(asked);

const period = "from=2026-11-01&to=2026-11-30";
const statementTexts = text.categoryStatement;
const money = (amount: number) => formatMoney(amount, "fr").replace(/\s/g, " ");

const statement = {
  label: "Carburant",
  categories: [{ id: 1, value: "fuel", label: "Carburant", transaction_type: "expense" }],
  opening_balance: "-2000.00",
  total_income: "0.00",
  total_expense: "15000.00",
  closing_balance: "-17000.00",
  transactions: [
    {
      id: 31,
      transaction_date: "2026-11-05T10:00:00Z",
      transaction_type: "expense",
      category: "fuel",
      category_display: "Carburant",
      category_name: "",
      description: "Gasoil",
      party_name: "Sidi Fournitures",
      project: 3,
      project_name: "Zouérat 1",
      cash_box: "project",
      source: "manual",
      amount: "15000.00",
      balance: "-17000.00",
    },
  ],
};

beforeEach(() => {
  server.use(
    http.get(`${API}/accounting/category-statement/`, ({ request }) => {
      asked.statement = new URL(request.url).searchParams;
      return HttpResponse.json(statement);
    }),
  );
});

describe("CategoryStatementScreen", () => {
  it("opens a category's statement from its row in the expenses by category", async () => {
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3?${period}`);

    await user.click(await screen.findByRole("tab", { name: text.tabs.profitLoss }));
    await user.click(
      await screen.findByRole("link", {
        name: messages.accounting.profitLoss.statementLabel.replace("{category}", "Carburant"),
      }),
    );

    expect(await screen.findByRole("heading", { name: "Carburant", level: 1 })).toBeVisible();
    expect(asked.statement?.get("category")).toBe("fuel");
    expect(asked.statement?.get("project")).toBe("3");
    expect(asked.statement?.get("date__gte")).toBe("2026-11-01");
    expect(asked.statement?.get("date__lte")).toBe("2026-11-30");
  });

  it("shows the period's balances and each movement with its party", async () => {
    openAt(`/fr/accounting/projects/3/category-statement?${period}&category=fuel`);

    const table = within(
      (await screen.findByRole("heading", { name: statementTexts.title })).closest("section") ??
        document.body,
    );
    expect(screen.getByText(statementTexts.opening).nextElementSibling).toHaveTextContent(
      money(-2000),
    );
    expect(screen.getByText(statementTexts.closing).nextElementSibling).toHaveTextContent(
      money(-17000),
    );
    const [row] = table.getAllByRole("row").slice(1);
    expect(row).toHaveTextContent("Sidi Fournitures");
    expect(row).toHaveTextContent("Gasoil");
    expect(row).toHaveTextContent(money(15000));
  });

  it("previews the statement as a PDF in the interface's language", async () => {
    let requested: URL | undefined;
    server.use(
      http.get(`${API}/accounting/category-statement/pdf/`, ({ request }) => {
        requested = new URL(request.url);
        return new HttpResponse("%PDF", { headers: { "Content-Type": "application/pdf" } });
      }),
    );
    URL.createObjectURL = vi.fn(() => "blob:statement");
    URL.revokeObjectURL = vi.fn();
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3/category-statement?${period}&category=fuel`);

    await user.click(await screen.findByRole("button", { name: statementTexts.pdfLabel }));

    expect(
      await screen.findByRole("dialog", { name: messages.common.pdf.previewTitle }),
    ).toBeVisible();
    expect(requested?.searchParams.get("category")).toBe("fuel");
    expect(requested?.searchParams.get("lang")).toBe("fr");
    expect(requested?.searchParams.get("format")).toBe("pdf");
  });

  it("says when the PDF could not be downloaded", async () => {
    server.use(
      http.get(
        `${API}/accounting/category-statement/pdf/`,
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    const user = userEvent.setup();
    openAt(`/fr/accounting/projects/3/category-statement?${period}&category=fuel`);

    await user.click(await screen.findByRole("button", { name: statementTexts.pdfLabel }));

    await waitFor(() => expect(screen.getByText(statementTexts.pdfFailed)).toBeVisible());
  });
});
