import { describe, expect, it } from "vitest";
import { modules, rightsFromApi } from "@/lib/access";
import type { Access, Module } from "@/lib/access";
import { navGroupsFor } from "./navigation";

function viewing(viewable: readonly Module[]): Access {
  return {
    userId: "",
    superuser: false,
    rights: rightsFromApi(viewable.map((module) => ({ module, can_view: true }))),
  };
}

describe("navGroupsFor", () => {
  it("gives a role that can view everything every group", () => {
    expect(navGroupsFor(viewing(modules)).map((group) => group.key)).toEqual([
      null,
      "operations",
      "accounts",
      "resources",
      "management",
    ]);
  });

  it("gives a role only the sections it can view", () => {
    const groups = navGroupsFor(viewing(["grinding", "refining"]));

    expect(groups.map((group) => group.key)).toEqual(["operations"]);
    expect(groups[0]?.items.map((item) => item.key)).toEqual([
      "milling",
      "refining",
      "refiningBox",
    ]);
  });

  it("shows the settlements only to a role that can view settlements", () => {
    expect(navGroupsFor(viewing(["shipments"])).map((group) => group.key)).toEqual(["operations"]);

    const groups = navGroupsFor(viewing(["settlements"]));
    expect(groups.map((group) => group.key)).toEqual(["accounts"]);
    expect(groups[0]?.items.map((item) => item.key)).toEqual(["settlement"]);
  });

  it("gives a receptionist only the daily cash, among the operations", () => {
    const groups = navGroupsFor(viewing(["daily_cash"]));

    expect(groups.map((group) => group.key)).toEqual(["operations"]);
    expect(groups[0]?.items.map((item) => item.key)).toEqual(["dailyCash"]);
  });

  it("puts the park cash under the daily cash, once a project has parks", () => {
    const access = viewing(["daily_cash", "cash"]);
    const keys = (hasParks: boolean) => navGroupsFor(access, hasParks)[0]?.items.map((i) => i.key);

    expect(keys(true)).toEqual(["dailyCash", "parkCash"]);
    expect(keys(false)).toEqual(["dailyCash"]);
  });

  it("shows the audit log only to a role that can view it", () => {
    expect(navGroupsFor(viewing(["accounts"]))[0]?.items.map((item) => item.key)).toEqual([
      "users",
    ]);
    expect(navGroupsFor(viewing(["audit"]))[0]?.items.map((item) => item.key)).toEqual([
      "auditLog",
    ]);
  });

  it("shows accounting only to a role that can view it", () => {
    expect(navGroupsFor(viewing(["accounting"]))[0]?.items.map((item) => item.key)).toEqual([
      "accounting",
    ]);
  });

  it("opens the treasury entry on the cash for a role that can view it", () => {
    const items = navGroupsFor(viewing(["cash"]))[0]?.items;

    expect(items?.map((item) => item.key)).toEqual(["treasury"]);
    expect(items?.[0]?.href).toBe("/cash");
  });
});
