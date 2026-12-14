import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/ar.json";
import { form, mohamed, renderForm, customerPageFor } from "./shipmentFormTesting";

const replace = vi.fn();
const { customerPageMock, createShipmentMock, createCustomerMock, getInvoiceMock } = vi.hoisted(
  () => ({
    customerPageMock: vi.fn(),
    createShipmentMock: vi.fn(),
    createCustomerMock: vi.fn(),
    getInvoiceMock: vi.fn(),
  }),
);

vi.mock("./shipmentsApi", () => ({
  createShipment: createShipmentMock,
  getInvoice: getInvoiceMock,
}));
vi.mock("@/lib/customersApi", () => ({
  createCustomer: createCustomerMock,
  updateCustomer: vi.fn(),
  getCustomerPage: customerPageMock,
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
  useReplace: () => replace,
  usePathname: () => "/shipments/new",
  useLinkStatus: () => ({ pending: false, opensDrawer: false }),
  useClosingDrawer: () => false,
}));

beforeEach(() => {
  replace.mockReset();
  customerPageMock.mockImplementation(customerPageFor);
  createShipmentMock.mockReset();
  createShipmentMock.mockResolvedValue({ ok: true, id: "52" });
  getInvoiceMock.mockReset();
  createCustomerMock.mockReset();
  createCustomerMock.mockResolvedValue({ ok: true });
});

describe("ShipmentClientFields", () => {
  it("fills the phone when a known client is picked", async () => {
    const user = userEvent.setup();
    renderForm();

    const customer = mohamed;

    await user.type(screen.getByLabelText(form.customerName), customer.name.slice(0, 4));
    await user.click(await screen.findByRole("option", { name: new RegExp(customer.name) }));

    expect(screen.getByLabelText(form.customerName)).toHaveValue(customer.name);
    expect(screen.getByLabelText(form.phone)).toHaveValue(customer.phone);
  });

  it("finds a client by phone number and keeps the new client option", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(form.customerName), "4118");

    await screen.findByRole("option", { name: /22 41 18 30/ });
    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveTextContent(/22 41 18 30/);
    expect(options[1]).toHaveTextContent(messages.customers.new);
  });

  it("shows only the picked client, on top and marked, when reopened", async () => {
    const user = userEvent.setup();
    renderForm();

    const name = screen.getByLabelText(form.customerName);
    await user.type(name, "ahm");
    await screen.findByRole("option", { name: /Ahmed Salem/ });
    await user.keyboard("{ArrowDown}{Enter}");
    expect(name).toHaveValue("Ahmed Salem");
    await user.tab();
    await user.click(name);

    const reopened = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(reopened.map((option) => option.textContent)).toEqual([
      "Ahmed Salem+222 33 70 55 62",
      messages.customers.new,
    ]);
    expect(reopened[0]?.querySelector("svg")).not.toBeNull();

    await user.clear(name);
    await waitFor(() =>
      expect(within(screen.getByRole("listbox")).getAllByRole("option").length).toBeGreaterThan(2),
    );
  });

  it("lists the clients as soon as the empty client field is opened", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByLabelText(form.customerName));

    expect(await screen.findByRole("option", { name: new RegExp(mohamed.name) })).toBeVisible();
    expect(screen.getByRole("option", { name: messages.customers.new })).toBeVisible();
  });

  it("opens the new client form with the name already typed", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(form.customerName), "عميل جديد تمامًا");
    await user.click(screen.getByRole("option", { name: messages.customers.new }));

    const drawer = screen.getByRole("dialog", { name: messages.customers.form.newTitle });
    expect(within(drawer).getByLabelText(messages.customers.fields.name)).toHaveValue(
      "عميل جديد تمامًا",
    );
    expect(within(drawer).getByLabelText(messages.customers.fields.phone)).toHaveValue("");
  });

  it("opens an empty new client form when a known client was picked", async () => {
    const user = userEvent.setup();
    renderForm();

    const name = screen.getByLabelText(form.customerName);
    await user.type(name, "4118");
    await user.click(await screen.findByRole("option", { name: /22 41 18 30/ }));
    await user.click(name);
    await user.click(screen.getByRole("option", { name: messages.customers.new }));

    const drawer = screen.getByRole("dialog", { name: messages.customers.form.newTitle });
    expect(within(drawer).getByLabelText(messages.customers.fields.name)).toHaveValue("");
  });

  it("adds the new client to the shipment's project and puts them on the shipment", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByLabelText(form.customerName));
    await user.click(screen.getByRole("option", { name: messages.customers.new }));

    const drawer = screen.getByRole("dialog", { name: messages.customers.form.newTitle });
    await user.type(within(drawer).getByLabelText(messages.customers.fields.name), "سيدي");
    await user.type(within(drawer).getByLabelText(messages.customers.fields.phone), "46109325");
    await user.click(within(drawer).getByRole("button", { name: messages.customers.form.create }));

    await waitFor(() => {
      expect(screen.getByLabelText(form.customerName)).toHaveValue("سيدي");
    });
    expect(customerPageMock).toHaveBeenCalledWith(expect.any(String), 1, 10, "2");
    expect(createCustomerMock).toHaveBeenCalledWith(
      "2",
      { name: "سيدي", phone: "46109325" },
      messages.customers.form.errors.phoneTaken,
    );
    expect(screen.getByLabelText(form.phone)).toHaveValue("46109325");
    expect(
      screen.queryByRole("dialog", { name: messages.customers.form.newTitle }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByLabelText(form.customerName));
    expect(
      within(screen.getByRole("listbox"))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual([messages.customers.new]);

    await user.type(screen.getByLabelText(form.customerName), " ولد");
    expect(await screen.findByRole("option", { name: /سيدي ولد إبراهيم/ })).toBeVisible();
  });

  it("keeps the new client form open with the reason when the client cannot be added", async () => {
    createCustomerMock.mockResolvedValue({
      ok: false,
      fieldErrors: { phone: messages.customers.form.errors.phoneTaken },
      failed: false,
    });
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByLabelText(form.customerName));
    await user.click(screen.getByRole("option", { name: messages.customers.new }));

    const drawer = screen.getByRole("dialog", { name: messages.customers.form.newTitle });
    await user.type(within(drawer).getByLabelText(messages.customers.fields.name), "سيدي");
    await user.type(within(drawer).getByLabelText(messages.customers.fields.phone), "22411830");
    await user.click(within(drawer).getByRole("button", { name: messages.customers.form.create }));

    expect(
      await within(drawer).findByText(messages.customers.form.errors.phoneTaken),
    ).toBeVisible();
    expect(screen.getByRole("combobox", { name: form.customerName })).toHaveValue("");
  });

  it("finds clients by any part of their name, whatever the case, those starting with it first", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(form.customerName), "aHMed");

    await screen.findByRole("option", { name: /Zeinebou/ });
    expect(
      within(screen.getByRole("listbox"))
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual([
      "Ahmed Salem+222 33 70 55 62",
      "Zeinebou Ahmed+222 33 70 55 61",
      messages.customers.new,
    ]);
  });

  it("never lets the phone be typed: it follows the chosen client", async () => {
    const user = userEvent.setup();
    renderForm();

    const phone = screen.getByLabelText(form.phone);
    expect(phone).toHaveAttribute("readonly");
    await user.type(phone, "22334455");
    expect(phone).toHaveValue("");

    const name = screen.getByLabelText(form.customerName);
    await user.type(name, "ahmed salem");
    await waitFor(() => expect(phone).toHaveValue("+222 33 70 55 62"));

    await user.type(name, "x");
    expect(phone).toHaveValue("");
  });
});
