const { userSchema } = require("../validation/userSchema");
const { taskSchema, patchTaskSchema } = require("../validation/taskSchema");
const { PrismaClientExtends } = require("@prisma/client/extension");

// userSchema tests
describe("user object validation tests", () => {
  // test 1...
  it("1. doesn't permit a trivial password", () => {
    const { error } = userSchema.validate(
      { name: "Bob", email: "bob@sample.com", password: "password" },
      { abortEarly: false },
    );
    expect(
      error.details.find((detail) => detail.context.key == "password"),
    ).toBeDefined();
  });

  // test 2...
  it("2. require that an email be specified", () => {
    const { error } = userSchema.validate(
      { name: "Bob", password: "Pa$$word20" },
      { abortEarly: false },
    );
    expect(
      error.details.find((detail) => detail.context.key == "email"),
    ).toBeDefined();
  });

  // test 3...
  it("3. doesn't accept an invalid email", () => {
    const { error } = userSchema.validate(
      { name: "Bob", email: "bobsample.com", password: "Pa$$word20" },
      { abortEarly: false },
    );
    expect(
      error.details.find((detail) => detail.context.key == "email"),
    ).toBeDefined();
  });

  // test 4
  it("4. requires a password", () => {
    const { error } = userSchema.validate(
      { name: "Bob", email: "bob@sample.com" },
      { abortEarly: false },
    );
    expect(
      error.details.find((detail) => detail.context.key == "password"),
    ).toBeDefined();
  });

  // test 5
  it("5. requires a name", () => {
    const { error } = userSchema.validate(
      { email: "bob@sample.com", password: "Pa$$word20" },
      { abortEarly: false },
    );
    expect(
      error.details.find((detail) => detail.context.key == "name"),
    ).toBeDefined();
  });

  // test 6...
  it("6. requires a valid name between 3 to 30 characters", () => {
    // checking for the lower limit
    const tooShort = userSchema.validate(
      { name: "Bo", email: "bob@sample.com", password: "Pa$$word20" },
      { abortEarly: false },
    ).error;
    // checking for the upper limit
    const tooLong = userSchema.validate(
      { name: "a".repeat(31), email: "bob@sample.com", password: "Pa$$word20" },
      { abortEarly: false },
    ).error;
    expect(
      [tooShort, tooLong].every((error) =>
        // if there is an error, do the following
        error?.details.some((detail) => detail.context.key == "name"),
      ),
    ).toBe(true);
  });

  // test 7...
  it("7. return a falsy error for a valid user object", () => {
    const { error } = userSchema.validate(
      { name: "Bob", email: "bob@sample.com", password: "Pa$$word20" },
      { abortEarly: false },
    );
    expect(error).toBeFalsy();
  });
});

// taskSchema tests
describe("task object validation tests", () => {
  // test 8...
  it("8. requires a title", () => {
    const { error } = taskSchema.validate(
      { isCompleted: false },
      { abortEarly: false },
    );
    expect(
      error.details.find((detail) => detail.context.key == "title"),
    ).toBeDefined();
  });

  // test 9...
  it("9. requires a valid isCompleted value if one is specified", () => {
    const { error } = taskSchema.validate(
      { title: "first task", isCompleted: "maybe" },
      { abortEarly: false },
    );
    expect(
      error.details.find((detail) => detail.context.key == "isCompleted"),
    ).toBeDefined();
  });

  // test 10...
  it("10. provides default value of false when isCompleted is not specified", () => {
    const { value } = taskSchema.validate({ title: "first task" });
    expect(value.isCompleted).toBe(false);
  });

  // test 11...
  it("11. keeps isCompleted as true when provided as true", () => {
    const { value } = taskSchema.validate({
      title: "first task",
      isCompleted: true,
    });
    expect(value.isCompleted).toBe(true);
  });
});

// patchTaskSchema tests
describe("patch task object validation tests", () => {
  // test 12...
  it("12. does not require a title", () => {
    const { error } = patchTaskSchema.validate(
      { isCompleted: true },
      { abortEarly: false },
    );
    expect(error).toBeFalsy();
  });

  // test 13...
  it("13. leaves isCompleted undefined when no value is provided", () => {
    const { value } = patchTaskSchema.validate({ title: "new title" });
    expect(value.isCompleted).toBeUndefined();
  });
});
