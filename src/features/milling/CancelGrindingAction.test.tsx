import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import messages from "@/messages/fr.json";
import { CancelGrindingAction } from "./CancelGrindingAction";
import { inFrench, running } from "./millingTesting";

const api = vi.hoisted(() => ({ cancelGrinding: vi.fn() }));

vi.mock("./millingApi", () => api);

const cancel = messages.milling.cancel;
const machineLoader = vi.fn(() => null);

beforeEach(() => {
  api.cancelGrinding.mockReset();
  api.cancelGrinding.mockResolvedValue({ ok: true });
  machineLoader.mockClear();
});

function renderCancel() {
  const router = createMemoryRouter(
    [{ path: "/", loader: machineLoader, element: <CancelGrindingAction operation={running} /> }],
    { initialEntries: ["/"] },
  );

  inFrench(<RouterProvider router={router} />);
}

async function openDialog() {
  const user = userEvent.setup();
  await user.click(
    await screen.findByRole("button", { name: messages.milling.machine.cancelGrinding }),
  );
  return {
    user,
    dialog: within(
      screen.getByRole("dialog", { name: "Annuler le broyage de l'expédition SH-1052" }),
    ),
  };
}

describe("CancelGrindingAction", () => {
  it("cancels the running grinding with its reason, then reloads the machine", async () => {
    renderCancel();
    const { user, dialog } = await openDialog();

    expect(dialog.getByText(cancel.question)).toBeVisible();
    await user.type(dialog.getByLabelText(cancel.reason), "Mauvais sacs");
    await user.click(dialog.getByRole("button", { name: cancel.confirm }));

    await waitFor(() => {
      expect(api.cancelGrinding).toHaveBeenCalledWith("42", { reason: "Mauvais sacs" });
    });
    await waitFor(() => expect(machineLoader).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps the grinding when the user goes back", async () => {
    renderCancel();
    const { user, dialog } = await openDialog();

    await user.click(dialog.getByRole("button", { name: cancel.keep }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(api.cancelGrinding).not.toHaveBeenCalled();
  });

  it("shows the backend's refusal, stays open and reloads the machine", async () => {
    api.cancelGrinding.mockResolvedValue({
      ok: false,
      fieldErrors: {},
      failed: true,
      message: "Ce broyage est déjà terminé.",
    });
    renderCancel();
    const { user, dialog } = await openDialog();

    await user.click(dialog.getByRole("button", { name: cancel.confirm }));

    expect(await dialog.findByText("Ce broyage est déjà terminé.")).toBeVisible();
    await waitFor(() => expect(machineLoader).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("dialog")).toBeVisible();
  });
});
