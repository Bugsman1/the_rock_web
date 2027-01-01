import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  createGrinderSchema,
  createNewGrindersSchema,
  createProjectSchema,
  findProject,
  grinderErrorsFromApi,
  grinderFromApi,
  grinderToApi,
  grindersOfProject,
  isGrinderField,
  isInService,
  isProjectField,
  newGrindersToApi,
  refusedGrinderNumbers,
  isRecordId,
  LOGO_MAX_BYTES,
  projectErrorsFromApi,
  projectFormData,
  projectFromApi,
  projectPhoneSlots,
  projectToApi,
  rowOfProject,
} from "./projects";
import type { Grinder, NewGrindersValues, Project } from "./projects";

const projects: readonly Project[] = [
  { id: "1", name: "Zouérat 1", status: "active", capital: 0, phones: [] },
  { id: "2", name: "Sfariyat 1", status: "inactive", capital: 0, phones: [] },
];

const grinders: readonly Grinder[] = [
  { id: "10", project: "1", number: 7, status: "active" },
  { id: "11", project: "2", number: 1, status: "active" },
  { id: "12", project: "1", number: 2, status: "maintenance" },
];

describe("isRecordId", () => {
  it("accepts a backend id only", () => {
    expect(isRecordId("12")).toBe(true);
    expect(isRecordId("zouerate1")).toBe(false);
    expect(isRecordId("../1")).toBe(false);
    expect(isRecordId("")).toBe(false);
  });
});

describe("isInService", () => {
  it("keeps active and maintenance, not inactive", () => {
    expect(isInService({ status: "active" })).toBe(true);
    expect(isInService({ status: "maintenance" })).toBe(true);
    expect(isInService({ status: "inactive" })).toBe(false);
  });
});

describe("findProject", () => {
  it("finds a project by id", () => {
    expect(findProject(projects, "2")?.name).toBe("Sfariyat 1");
    expect(findProject(projects, "9")).toBeUndefined();
  });
});

describe("rowOfProject", () => {
  const rows = [
    { project: "3", bags: 2 },
    { project: "4", bags: 5 },
  ];

  it("finds the row of the project", () => {
    expect(rowOfProject(rows, "4")).toEqual({ project: "4", bags: 5 });
  });

  it("finds nothing for a project missing from the rows", () => {
    expect(rowOfProject(rows, "9")).toBeUndefined();
  });
});

describe("grindersOfProject", () => {
  it("lists the grinders of one project by number", () => {
    expect(grindersOfProject(grinders, "1").map((grinder) => grinder.number)).toEqual([2, 7]);
  });
});

async function logoFiles(...files: File[]): Promise<FileList> {
  const input = document.createElement("input");
  input.type = "file";
  input.multiple = true;
  await userEvent.upload(input, files);

  if (input.files === null) {
    throw new Error("The file input holds no file list.");
  }

  return input.files;
}

describe("createProjectSchema", () => {
  const messages = {
    required: "required",
    capitalInvalid: "capital",
    logoTooLarge: "tooLarge",
    phoneInvalid: "phone",
  };
  const schema = createProjectSchema(messages, false);
  const newProjectSchema = createProjectSchema(messages, true);

  it("accepts a named project with its capital", () => {
    expect(
      schema.safeParse({
        name: " Zouérat 2 ",
        status: "active",
        capital: 0,
        phones: [],
      }).data,
    ).toEqual({
      name: "Zouérat 2",
      status: "active",
      capital: 0,
      phones: [],
    });
  });

  it("requires a name", () => {
    const result = schema.safeParse({
      name: " ",
      status: "active",
      capital: 0,
      phones: [],
    });

    expect(result.error?.issues[0]?.message).toBe("required");
  });

  it("requires a capital of at least 0", () => {
    for (const capital of [Number.NaN, -1]) {
      expect(
        schema.safeParse({
          name: "Zouérat 2",
          status: "active",
          capital,
          phones: [],
        }).error?.issues[0]?.message,
      ).toBe("capital");
    }
  });

  it("requires a logo for a new project only", async () => {
    const values = {
      name: "Zouérat 2",
      status: "active",
      capital: 0,
      phones: [],
      logo: await logoFiles(),
    };

    expect(newProjectSchema.safeParse(values).error?.issues[0]?.message).toBe("required");
    expect(schema.safeParse(values).success).toBe(true);
    expect(
      newProjectSchema.safeParse({ ...values, logo: await logoFiles(new File(["x"], "logo.png")) })
        .success,
    ).toBe(true);
  });

  it("takes up to three phones, each empty or a valid local number", () => {
    const phones = (list: string[]) =>
      schema.safeParse({
        name: "Zouérat 2",
        status: "active",
        capital: 0,
        phones: list,
      }).error?.issues[0]?.message;

    expect(phones(["", "", ""])).toBeUndefined();
    expect(phones(["22 41 18 30", "+222 46109325", ""])).toBeUndefined();
    expect(phones(["12345678", "", ""])).toBe("phone");
    expect(phones(["22411830", "22411831", "22411832", "22411833"])).toBeDefined();
  });

  it("refuses a logo above 5 MB", async () => {
    const large = new File([new Uint8Array(LOGO_MAX_BYTES + 1)], "logo.png");

    expect(
      schema.safeParse({
        name: "Zouérat 2",
        status: "active",
        capital: 0,
        phones: [],
        logo: await logoFiles(large),
      }).error?.issues[0]?.message,
    ).toBe("tooLarge");
  });
});

describe("createNewGrindersSchema", () => {
  const schema = createNewGrindersSchema({
    numberInvalid: "numberInvalid",
    countInvalid: "countInvalid",
    beyondMax: "beyondMax",
  });
  const issue = (from: number, count: number) =>
    schema.safeParse({ from, count, status: "active" }).error?.issues[0]?.message;

  it("accepts 1 to 100 machines from a whole first number", () => {
    expect(issue(6, 20)).toBeUndefined();
    expect(issue(1, 100)).toBeUndefined();
  });

  it("refuses a wrong first number, a wrong count or numbers beyond 9999", () => {
    expect(issue(0, 5)).toBe("numberInvalid");
    expect(issue(6, 0)).toBe("countInvalid");
    expect(issue(6, 101)).toBe("countInvalid");
    expect(issue(6, 1.5)).toBe("countInvalid");
    expect(issue(9990, 20)).toBe("beyondMax");
  });
});

describe("newGrindersToApi", () => {
  it("sends one code per machine, numbered from the first one", () => {
    expect(newGrindersToApi({ from: 6, count: 3, status: "maintenance" }, "3")).toEqual({
      project: 3,
      grinders: [
        { code: "P3-6", status: "maintenance" },
        { code: "P3-7", status: "maintenance" },
        { code: "P3-8", status: "maintenance" },
      ],
    });
  });
});

describe("refusedGrinderNumbers", () => {
  const values: NewGrindersValues = { from: 6, count: 3, status: "active" };

  it("reads the machines the backend refused, by their place in the request", () => {
    expect(refusedGrinderNumbers({ grinders: [{}, { code: ["Déjà pris."] }, {}] }, values)).toEqual(
      [7],
    );
  });

  it("finds none in any other answer", () => {
    expect(refusedGrinderNumbers({ grinders: ["Chaque code une fois."] }, values)).toEqual([]);
    expect(refusedGrinderNumbers({ project: ["Inconnu."] }, values)).toEqual([]);
  });
});

describe("createGrinderSchema", () => {
  const schema = createGrinderSchema({ numberInvalid: "numberInvalid" });

  it("accepts a whole machine number from 1 to 9999", () => {
    expect(schema.safeParse({ number: 7, status: "maintenance" }).success).toBe(true);
  });

  it("refuses any other number", () => {
    for (const number of [0, 1.5, 10000, Number.NaN]) {
      expect(schema.safeParse({ number, status: "active" }).error?.issues[0]?.message).toBe(
        "numberInvalid",
      );
    }
  });
});

const stamps = {
  is_active: true,
  created_at: "2026-10-01T08:00:00Z",
  updated_at: "2026-10-01T08:00:00Z",
};

describe("projectFromApi", () => {
  it("turns a backend project into ours", () => {
    expect(
      projectFromApi({
        id: 3,
        name: "Zouérat 1",
        status: "maintenance",
        capital: "1500000.00",
        logo_url: null,
        phones: ["+22222411830"],
        ...stamps,
      }),
    ).toEqual({
      id: "3",
      name: "Zouérat 1",
      status: "maintenance",
      capital: 1500000,
      phones: ["+222 22 41 18 30"],
      hasUnloadingParks: false,
    });
  });

  it("counts a project without status as active", () => {
    expect(
      projectFromApi({ id: 3, name: "Zouérat 1", capital: "0.00", logo_url: null, ...stamps })
        .status,
    ).toBe("active");
  });
});

describe("projectToApi", () => {
  it("sends the trimmed name, the status and the capital as typed", () => {
    expect(
      projectToApi({
        name: " Sfariyat 3 ",
        status: "active",
        capital: 250000,
        phones: [],
      }),
    ).toEqual({
      name: "Sfariyat 3",
      status: "active",
      capital: "250000",
      phones: [],
    });
  });

  it("sends the phones typed, in the backend's form, leaving the empty ones out", () => {
    expect(
      projectToApi({
        name: "Sfariyat 3",
        status: "active",
        capital: 0,
        phones: ["22 41 18 30", " ", "+222 46 10 93 25"],
      }).phones,
    ).toEqual(["+22222411830", "+22246109325"]);
  });
});

describe("projectPhoneSlots", () => {
  it("gives three phone fields, filled with the project's phones", () => {
    expect(projectPhoneSlots([])).toEqual(["", "", ""]);
    expect(projectPhoneSlots(["+222 22 41 18 30"])).toEqual(["+222 22 41 18 30", "", ""]);
  });
});

describe("projectFormData", () => {
  it("sends the fields as a form, with the chosen logo", async () => {
    const logo = new File(["x"], "logo.png");
    const form = projectFormData({
      name: " Sfariyat 3 ",
      status: "active",
      capital: 250000,
      phones: [],
      logo: await logoFiles(logo),
    });

    expect(form.get("name")).toBe("Sfariyat 3");
    expect(form.get("status")).toBe("active");
    expect(form.get("capital")).toBe("250000");
    expect(form.get("logo")).toBeInstanceOf(File);
    expect(form.getAll("phones")).toEqual([]);
  });

  it("sends each phone once in the form", async () => {
    const form = projectFormData({
      name: "Sfariyat 3",
      status: "active",
      capital: 0,
      phones: ["22411830", "46109325", ""],
      logo: await logoFiles(),
    });

    expect(form.getAll("phones")).toEqual(["+22222411830", "+22246109325"]);
  });

  it("sends no logo when none is chosen", async () => {
    expect(
      projectFormData({
        name: "Sfariyat 3",
        status: "active",
        capital: 0,
        phones: [],
        logo: await logoFiles(),
      }).has("logo"),
    ).toBe(false);
  });
});

describe("projectErrorsFromApi", () => {
  it("puts the backend errors on our fields", () => {
    expect(
      projectErrorsFromApi({
        name: "Trop long.",
        logo: "Trop lourd.",
        phones: "Numéro invalide.",
        other: "x",
      }),
    ).toEqual({ name: "Trop long.", logo: "Trop lourd.", phones: "Numéro invalide." });
  });
});

describe("grinderFromApi", () => {
  it("reads the grinder number from its code", () => {
    expect(
      grinderFromApi({
        id: 9,
        project: 3,
        code: "P3-7",
        status: "maintenance",
        ...stamps,
      }),
    ).toEqual([{ id: "9", project: "3", number: 7, status: "maintenance" }]);
  });

  it("skips a grinder whose code is not one of ours or belongs to another project", () => {
    expect(grinderFromApi({ id: 9, project: 3, code: "BROYEUR-A", ...stamps })).toEqual([]);
    expect(grinderFromApi({ id: 9, project: 3, code: "P4-7", ...stamps })).toEqual([]);
  });
});

describe("grinderToApi", () => {
  it("sends the number inside a code unique to the project", () => {
    expect(grinderToApi({ number: 7, status: "active" }, "3")).toEqual({
      project: 3,
      code: "P3-7",
      status: "active",
    });
  });
});

describe("grinderErrorsFromApi", () => {
  it("shows a code error on the number", () => {
    expect(grinderErrorsFromApi({ code: "Existe déjà.", status: "Invalide." })).toEqual({
      number: "Existe déjà.",
      status: "Invalide.",
    });
  });
});

describe("isProjectField and isGrinderField", () => {
  it("knows the form fields only", () => {
    expect(isProjectField("logo")).toBe(true);
    expect(isProjectField("code")).toBe(false);
    expect(isGrinderField("number")).toBe(true);
    expect(isGrinderField("name")).toBe(false);
  });
});
