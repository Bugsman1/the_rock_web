import { describe, expect, it } from "vitest";
import {
  accessFromApi,
  can,
  canOpen,
  homeHref,
  modules,
  noAccess,
  rightsFromApi,
  rightsOfModule,
} from "./access";
import type { Access, Module } from "./access";

function access(viewable: readonly Module[], superuser = false): Access {
  return {
    userId: "",
    superuser,
    rights: rightsFromApi(viewable.map((module) => ({ module, can_view: true }))),
  };
}

const everything = access(modules);
const supervisor = access([
  "shipments",
  "grinding",
  "refining",
  "customers",
  "accounts",
  "locations",
]);
const refiner = access(["refining"]);

describe("accessFromApi", () => {
  it("keeps the rights of each module the role has, among the app's modules only", () => {
    const refiner = accessFromApi({
      id: 4,
      full_name: "Aicha",
      phone: "",
      is_superuser: false,
      expires_at: null,
      role: {
        id: 2,
        name: "Refining operator",
        is_project_scoped: true,
        permissions: [
          { module: "refining", can_view: true, can_add: true },
          { module: "inventory", can_view: false },
        ],
      },
    });

    expect(refiner.superuser).toBe(false);
    expect(refiner.rights.refining).toEqual({ view: true, add: true, edit: false, delete: false });
    expect(refiner.rights.inventory.view).toBe(false);
    expect(refiner.rights.shipments.view).toBe(false);
    expect(Object.keys(refiner.rights)).toEqual([...modules]);
  });

  it("never gives the audit log to a role limited to its projects", () => {
    const me = (projectScoped: boolean) =>
      accessFromApi({
        id: 4,
        full_name: "Aicha",
        phone: "",
        is_superuser: false,
        expires_at: null,
        role: {
          id: 2,
          name: "Auditor",
          is_project_scoped: projectScoped,
          permissions: [{ module: "audit", can_view: true }],
        },
      });

    expect(me(false).rights.audit.view).toBe(true);
    expect(me(true).rights.audit.view).toBe(false);
  });

  it("never gives the vehicles to a role limited to its projects", () => {
    const me = (projectScoped: boolean) =>
      accessFromApi({
        id: 4,
        full_name: "Aicha",
        phone: "",
        is_superuser: false,
        expires_at: null,
        role: {
          id: 2,
          name: "Garage",
          is_project_scoped: projectScoped,
          permissions: [{ module: "vehicles", can_view: true }],
        },
      });

    expect(canOpen(me(false), "/vehicles/7")).toBe(true);
    expect(canOpen(me(true), "/vehicles")).toBe(false);
  });

  it("never gives the mines to a role limited to its projects", () => {
    const me = (projectScoped: boolean) =>
      accessFromApi({
        id: 4,
        full_name: "Aicha",
        phone: "",
        is_superuser: false,
        expires_at: null,
        role: {
          id: 2,
          name: "Mines",
          is_project_scoped: projectScoped,
          permissions: [{ module: "mines", can_view: true }],
        },
      });

    expect(canOpen(me(false), "/mines/3")).toBe(true);
    expect(canOpen(me(true), "/mines")).toBe(false);
  });

  it("never gives the daily reports to a role limited to its projects", () => {
    const me = (projectScoped: boolean) =>
      accessFromApi({
        id: 4,
        full_name: "Aicha",
        phone: "",
        is_superuser: false,
        expires_at: null,
        role: {
          id: 2,
          name: "Reports",
          is_project_scoped: projectScoped,
          permissions: [{ module: "report_schedules", can_view: true }],
        },
      });

    expect(canOpen(me(false), "/settings/reports")).toBe(true);
    expect(canOpen(me(true), "/settings/reports")).toBe(false);
  });

  it("gives accounting to a role limited to its projects when the role has it", () => {
    const me = (projectScoped: boolean) =>
      accessFromApi({
        id: 4,
        full_name: "Aicha",
        phone: "",
        is_superuser: false,
        expires_at: null,
        role: {
          id: 2,
          name: "Caissier",
          is_project_scoped: projectScoped,
          permissions: [
            { module: "cash", can_view: true, can_add: true },
            { module: "accounting", can_view: true },
          ],
        },
      });

    expect(me(false).rights.accounting.view).toBe(true);
    expect(me(true).rights.accounting.view).toBe(true);
    expect(canOpen(me(true), "/accounting/projects/3")).toBe(true);
    expect(me(true).rights.cash).toMatchObject({ view: true, add: true });
  });

  it("recognises a superuser", () => {
    expect(
      accessFromApi({
        id: 1,
        full_name: "",
        phone: "",
        is_superuser: true,
        expires_at: null,
        role: { id: 1, name: "manager", is_project_scoped: false, permissions: [] },
      }).superuser,
    ).toBe(true);
  });
});

describe("can", () => {
  it("gives only the rights the role was given", () => {
    const viewer = access(["refining"]);

    expect(can(viewer, "refining", "view")).toBe(true);
    expect(can(viewer, "refining", "add")).toBe(false);
    expect(can(viewer, "refining", "delete")).toBe(false);
    expect(can(noAccess, "refining", "view")).toBe(false);
  });

  it("gives a superuser every right", () => {
    expect(can(access([], true), "locations", "delete")).toBe(true);
  });
});

describe("canOpen", () => {
  it("opens a client's page only to a role that can view debts", () => {
    expect(canOpen(access(["customers"]), "/customers")).toBe(true);
    expect(canOpen(access(["customers"]), "/customers/7")).toBe(false);
    expect(canOpen(access(["customers", "debts"]), "/customers/7")).toBe(true);
  });

  it("opens the dashboard only to a role given the dashboard module", () => {
    expect(canOpen(access(["dashboard"]), "/dashboard")).toBe(true);
    expect(canOpen(access(["shipments", "cash"]), "/dashboard")).toBe(false);
  });

  it("opens a project's customer list to a role that can view customers", () => {
    expect(canOpen(access(["customers"]), "/customers/projects/3")).toBe(true);
  });

  it("opens a section to a role that can view its module", () => {
    expect(canOpen(refiner, "/refining")).toBe(true);
    expect(canOpen(refiner, "/inventory")).toBe(false);
    expect(canOpen(refiner, "/shipments/projects/3")).toBe(false);
    expect(canOpen(access(["inventory"]), "/inventory/resources/2")).toBe(true);
    expect(canOpen(access(["locations"]), "/settings/projects/2")).toBe(true);
    expect(canOpen(access(["accounts"]), "/users/roles")).toBe(true);
    expect(canOpen(access(["suppliers"]), "/suppliers/5")).toBe(true);
    expect(canOpen(access(["inventory"]), "/suppliers")).toBe(false);
  });

  it("opens a form page only to a role that may add or edit there", () => {
    const viewer = access(["shipments", "locations"]);
    const writer: Access = {
      userId: "",
      superuser: false,
      rights: rightsFromApi([
        { module: "shipments", can_view: true, can_add: true },
        { module: "locations", can_view: true, can_edit: true },
      ]),
    };

    expect(canOpen(viewer, "/shipments")).toBe(true);
    expect(canOpen(viewer, "/shipments/new")).toBe(false);
    expect(canOpen(viewer, "/settings/projects/2/edit")).toBe(false);
    expect(canOpen(writer, "/shipments/new")).toBe(true);
    expect(canOpen(viewer, "/settlements")).toBe(false);
    expect(canOpen(access(["settlements"]), "/settlements")).toBe(true);
    expect(canOpen(access(["settlements"]), "/settlements/4")).toBe(true);
    expect(canOpen(access(["settlements"]), "/settlements/new")).toBe(false);
    expect(
      canOpen(
        {
          userId: "",
          superuser: false,
          rights: rightsFromApi([{ module: "settlements", can_view: true, can_add: true }]),
        },
        "/settlements/new",
      ),
    ).toBe(true);
    expect(canOpen(writer, "/settings/projects/2/edit")).toBe(true);
    expect(canOpen(writer, "/settings/projects/new")).toBe(false);
  });

  it("opens the employees section with its own view right", () => {
    expect(canOpen(access(["employees"]), "/employees")).toBe(true);
    expect(canOpen(access(["employees"]), "/employees/7")).toBe(true);
    expect(canOpen(access(["shipments", "customers"]), "/employees/projects/3")).toBe(false);
  });

  it("opens the audit log with its own view right", () => {
    expect(canOpen(access(["audit"]), "/audit-log")).toBe(true);
    expect(canOpen(supervisor, "/audit-log")).toBe(false);
  });

  it("opens accounting with its own view right", () => {
    expect(canOpen(access(["accounting"]), "/accounting/projects/3")).toBe(true);
    expect(canOpen(access(["cash"]), "/accounting")).toBe(false);
  });

  it("opens the refining box with its own view right, or with stock, grinding or refining", () => {
    expect(canOpen(access(["refining_box"]), "/refining-box")).toBe(true);
    expect(canOpen(access(["refining_box"]), "/refining-box/projects/3")).toBe(true);
    expect(canOpen(access(["grinding"]), "/refining-box")).toBe(true);
    expect(canOpen(access(["shipments"]), "/refining-box")).toBe(false);
  });

  it("opens the cash with its own view right", () => {
    expect(canOpen(access(["cash"]), "/cash")).toBe(true);
    expect(canOpen(access(["shipments"]), "/cash")).toBe(false);
  });

  it("offers only the view right for the audit log, the dashboard and the refining box, every right for accounting", () => {
    expect(rightsOfModule("audit")).toEqual(["view"]);
    expect(rightsOfModule("dashboard")).toEqual(["view"]);
    expect(rightsOfModule("refining_box")).toEqual(["view"]);
    expect(rightsOfModule("accounting")).toEqual(["view", "add", "edit", "delete"]);
    expect(rightsOfModule("cash")).toEqual(["view", "add", "edit", "delete"]);
    expect(rightsOfModule("suppliers")).toEqual(["view", "add", "edit", "delete"]);
  });

  it("opens the settings home, profile and language to everyone", () => {
    expect(canOpen(refiner, "/settings")).toBe(true);
    expect(canOpen(refiner, "/settings/profile")).toBe(true);
    expect(canOpen(refiner, "/settings/language")).toBe(true);
    expect(canOpen(refiner, "/settings/projects")).toBe(false);
  });

  it("keeps the sections still to build for roles that can view everything", () => {
    expect(canOpen(everything, "/dashboard")).toBe(true);
    expect(canOpen(supervisor, "/dashboard")).toBe(false);
    expect(canOpen(supervisor, "/accounting")).toBe(false);
  });

  it("lets a superuser open every page", () => {
    expect(canOpen(access([], true), "/dashboard")).toBe(true);
    expect(canOpen(access([], true), "/inventory")).toBe(true);
  });
});

describe("homeHref", () => {
  it("starts on the first page the user can open", () => {
    expect(homeHref(everything)).toBe("/dashboard");
    expect(homeHref(supervisor)).toBe("/shipments");
    expect(homeHref(refiner)).toBe("/refining");
    expect(homeHref(access(["daily_cash"]))).toBe("/daily-cash");
    expect(homeHref(access([]))).toBe("/settings");
  });
});
