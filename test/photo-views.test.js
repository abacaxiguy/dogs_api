const assert = require("node:assert/strict");
// eslint-disable-next-line import/no-unresolved -- Node built-in, newer than the pinned resolver
const test = require("node:test");

require("sucrase/register/js");

const Photo = require("../src/models/Photo").default;
const controller = require("../src/controllers/PhotoController").default;

function show(method) {
  const res = {
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      return { status: this.statusCode || 200, body };
    },
  };
  return controller.show({ method, params: { id: "42" } }, res);
}

test("GET returns the updated count, while HEAD leaves it alone", async (t) => {
  const photo = {
    views: 5,
    async increment(field) {
      await Promise.resolve();
      this[field] += 1;
    },
  };
  t.mock.method(Photo, "findByPk", async () => photo);

  assert.equal((await show("HEAD")).body.views, 5);
  assert.equal((await show("GET")).body.views, 6);
  assert.equal((await show("GET")).body.views, 7);
});

test("an unknown photo still returns 404", async (t) => {
  t.mock.method(Photo, "findByPk", async () => null);
  assert.equal((await show("GET")).status, 404);
});

test("a failed increment returns an error without exposing SQL", async (t) => {
  t.mock.method(Photo, "findByPk", async () => ({
    async increment() {
      throw new Error("internal query details");
    },
  }));
  const result = await show("GET");
  assert.equal(result.status, 500);
  assert.equal(result.body.errors.length, 1);
  assert.doesNotMatch(result.body.errors[0], /internal query details/);
});
