import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { createMemoryRouter, RouterProvider, useSearchParams } from "react-router";
import { IntlProvider } from "use-intl";
import { describe, expect, it, vi } from "vitest";
import messages from "@/messages/fr.json";
import { Drawer, DrawerActions, useRouteDrawer } from "./Drawer";

function showPage(page: ReactNode, loader: () => Promise<null> = async () => null) {
  const router = createMemoryRouter([{ path: "/:locale/cash", loader, element: page }], {
    initialEntries: ["/fr/cash?add=1"],
  });

  return render(
    <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
      <RouterProvider router={router} />
    </IntlProvider>,
  );
}

function ExpensePage() {
  const [search] = useSearchParams();
  const { close } = useRouteDrawer("/cash");

  return (
    <Drawer open={search.has("add")} title="Nouvelle dépense" closeLabel="Fermer" onClose={close}>
      <p>Formulaire</p>
    </Drawer>
  );
}

describe("Drawer", () => {
  it("closes itself when it is removed while still open, such as leaving the page", async () => {
    const { unmount } = showPage(
      <Drawer open title="Modifier l'affinage" closeLabel="Fermer" onClose={vi.fn()}>
        <p>Formulaire</p>
      </Drawer>,
    );
    const dialog = await screen.findByRole("dialog", { name: "Modifier l'affinage" });

    expect(dialog).toHaveAttribute("open");

    unmount();

    expect(dialog).not.toHaveAttribute("open");
  });

  it("stays open while it is shown", async () => {
    showPage(
      <Drawer open title="Modifier l'affinage" closeLabel="Fermer" onClose={vi.fn()}>
        <p>Formulaire</p>
      </Drawer>,
    );

    expect(await screen.findByRole("dialog", { name: "Modifier l'affinage" })).toHaveAttribute(
      "open",
    );
    expect(screen.getByText("Formulaire")).toBeVisible();
  });

  it("closes at once when the close button is pressed, without waiting for the page to reload", async () => {
    const reload = Promise.withResolvers<null>();
    let firstLoad = true;
    showPage(<ExpensePage />, () => {
      if (firstLoad) {
        firstLoad = false;
        return Promise.resolve(null);
      }

      return reload.promise;
    });
    const dialog = await screen.findByRole("dialog", { name: "Nouvelle dépense" });

    await userEvent.setup().click(screen.getByRole("button", { name: "Fermer" }));

    expect(dialog).not.toHaveAttribute("open");
    expect(screen.queryByText("Formulaire")).not.toBeInTheDocument();

    await act(async () => reload.resolve(null));

    expect(dialog).not.toHaveAttribute("open");
  });
});

const discard = messages.common.discard;

function showActions(dirty: boolean, onCancel = vi.fn(), locked = false) {
  render(
    <IntlProvider locale="fr" messages={messages} timeZone="Africa/Nouakchott">
      <DrawerActions
        submitting={false}
        submitIcon="plus"
        submitLabel="Enregistrer"
        savingLabel="Enregistrement"
        cancelLabel="Annuler"
        onCancel={onCancel}
        dirty={dirty}
        locked={locked}
      />
    </IntlProvider>,
  );

  return { onCancel, user: userEvent.setup() };
}

describe("DrawerActions", () => {
  it("leaves an untouched form at once", async () => {
    const { onCancel, user } = showActions(false);

    await user.click(screen.getByRole("button", { name: "Annuler" }));

    expect(onCancel).toHaveBeenCalled();
    expect(screen.queryByText(discard.question)).not.toBeInTheDocument();
  });

  it("asks before throwing away what was typed, and keeps it on request", async () => {
    const { onCancel, user } = showActions(true);

    await user.click(screen.getByRole("button", { name: "Annuler" }));

    expect(screen.getByRole("alertdialog", { name: discard.question })).toBeVisible();
    expect(onCancel).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: discard.keep }));

    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeVisible();
    expect(onCancel).not.toHaveBeenCalled();
  });

  it("leaves without saving once the user confirms", async () => {
    const { onCancel, user } = showActions(true);

    await user.click(screen.getByRole("button", { name: "Annuler" }));
    await user.click(screen.getByRole("button", { name: discard.confirm }));

    expect(onCancel).toHaveBeenCalled();
  });

  it("offers only to close a form whose last save has an unknown outcome", async () => {
    const { onCancel, user } = showActions(true, vi.fn(), true);

    expect(screen.queryByRole("button", { name: "Enregistrer" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Annuler" }));

    expect(onCancel).toHaveBeenCalled();
    expect(screen.queryByText(discard.question)).not.toBeInTheDocument();
  });
});
