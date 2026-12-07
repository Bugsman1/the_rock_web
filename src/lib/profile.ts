import type { ApiSchema } from "./api/client";

type Profile = {
  name: string;
  phone: string;
  roleName: string;
};

export function displayName({ full_name, phone }: { full_name: string; phone: string }): string {
  const name = full_name.trim();

  return name === "" ? phone : name;
}

export function profileFromApi(me: ApiSchema<"Me">): Profile {
  return {
    name: displayName(me),
    phone: me.phone,
    roleName: me.role?.name ?? "",
  };
}
