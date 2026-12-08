import { describe, expect, it } from "vitest";
import { noFilters } from "@/lib/filters";
import {
  auditedModelFromApi,
  auditEntryFromApi,
  auditFilterFromState,
  auditFilterState,
  auditQueryFromParams,
  auditQueryParams,
  auditUserFromApi,
  isAuditAction,
  isAuditFiltered,
} from "./audit";
import type { AuditFilter } from "./audit";
import { apiCreate, apiDelete, apiUpdate } from "./auditTesting";

const noFilter: AuditFilter = {
  search: "",
  action: undefined,
  model: "",
  user: "",
  project: "",
  from: "",
  to: "",
};

describe("isAuditAction", () => {
  it("knows the backend's three actions only", () => {
    expect(["create", "update", "delete"].every(isAuditAction)).toBe(true);
    expect(isAuditAction("approve")).toBe(false);
  });
});

describe("auditEntryFromApi", () => {
  it("reads the backend's sentence and each change it made readable", () => {
    expect(auditEntryFromApi(apiUpdate)).toEqual({
      id: "12",
      at: "2026-11-13T09:30:00Z",
      action: "update",
      itemType: "Ressource",
      itemName: "Mercure",
      description: apiUpdate.description,
      projectName: "Zouérat 1",
      userName: "Aicha",
      changes: [
        { label: "Quantité actuelle", before: "8,5", after: "7" },
        { label: "Notes", before: "", after: "Vérifié" },
      ],
    });
  });

  it("keeps a missing value or project empty", () => {
    expect(auditEntryFromApi(apiCreate).changes).toEqual([
      { label: "Nom", before: "", after: "Sidi Fournitures" },
      { label: "Téléphone", before: "", after: "" },
    ]);
    expect(auditEntryFromApi({ ...apiDelete, project_name: null }).projectName).toBe("");
  });
});

describe("choices", () => {
  it("turns models and users into filter choices", () => {
    expect(auditedModelFromApi({ model: "Supplier", model_name: "Fournisseur" })).toEqual({
      value: "Supplier",
      label: "Fournisseur",
    });
    expect(
      auditUserFromApi({
        id: 3,
        full_name: "",
        phone: "+22231003680",
        role: null,
        must_change_password: false,
      }),
    ).toEqual({ value: "3", label: "+22231003680" });
  });
});

describe("audit query in the address", () => {
  it("reads every filter, the page and the open entry", () => {
    const params = new URLSearchParams(
      "q=%20sidi%20&action=update&model=Supplier&user=3&project=4&from=2026-11-01&to=2026-11-13&page=2&entry=12",
    );

    expect(auditQueryFromParams(params)).toEqual({
      search: "sidi",
      action: "update",
      model: "Supplier",
      user: "3",
      project: "4",
      from: "2026-11-01",
      to: "2026-11-13",
      page: 2,
      entry: "12",
    });
  });

  it("drops values the backend would not accept", () => {
    const params = new URLSearchParams(
      "action=approve&model=a.b&user=x&project=-1&from=13/11/2026&to=2026-13-40&page=0&entry=abc",
    );

    expect(auditQueryFromParams(params)).toEqual({ ...noFilter, page: 1, entry: "" });
  });

  it("writes only what is set, and the page from 2", () => {
    expect(auditQueryParams({ ...noFilter, page: 1 }).toString()).toBe("");
    expect(
      auditQueryParams({ ...noFilter, search: "sidi", action: "delete", page: 3 }).toString(),
    ).toBe("q=sidi&action=delete&page=3");
  });
});

describe("audit filter menu", () => {
  it("round-trips the filters through the menu's state", () => {
    const filter: AuditFilter = {
      search: "sidi",
      action: "create",
      model: "Supplier",
      user: "3",
      project: "4",
      from: "2026-11-01",
      to: "",
    };

    expect(auditFilterFromState("sidi", auditFilterState(filter))).toMatchObject(filter);
    expect(auditFilterFromState("", noFilters)).toMatchObject(noFilter);
  });

  it("knows when a search or a filter is set", () => {
    expect(isAuditFiltered(noFilter)).toBe(false);
    expect(isAuditFiltered({ ...noFilter, to: "2026-11-13" })).toBe(true);
    expect(isAuditFiltered({ ...noFilter, action: "delete" })).toBe(true);
  });
});
