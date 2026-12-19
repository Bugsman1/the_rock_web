import { describe, expect, it } from "vitest";
import { displayName, profileFromApi } from "./profile";

const me: Parameters<typeof profileFromApi>[0] = {
  id: 4,
  full_name: "Aicha Mint Mohamed",
  phone: "+222 22 41 18 30",
  is_superuser: false,
  role: { id: 2, name: "supervisor", is_project_scoped: true, permissions: [] },
  expires_at: null,
};

describe("displayName", () => {
  it("shows the full name", () => {
    expect(displayName({ full_name: "  Sidi Mohamed ", phone: "+22231003680" })).toBe(
      "Sidi Mohamed",
    );
  });

  it("falls back to the phone when no name is set", () => {
    expect(displayName({ full_name: " ", phone: "+22231003680" })).toBe("+22231003680");
  });
});

describe("profileFromApi", () => {
  it("turns the signed-in user into a profile", () => {
    expect(profileFromApi(me)).toEqual({
      name: "Aicha Mint Mohamed",
      phone: "+222 22 41 18 30",
      roleName: "supervisor",
    });
  });
});
