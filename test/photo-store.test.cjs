const assert = require("node:assert/strict");
const test = require("node:test");

require("sucrase/register");
const { ValidationError, ValidationErrorItem } = require("sequelize");
const { cloudinary } = require("../src/config/multerConfig");
const Photo = require("../src/models/Photo").default;
const controller = require("../src/controllers/PhotoController").default;

// Exercise the controller after Multer has supplied its trusted file metadata.
// A non-multipart request lets the middleware pass these fixtures through.
function submit(t, create, cleanup = async () => {}) {
  t.mock.method(Photo, "create", create);
  const destroy = t.mock.method(cloudinary.uploader, "destroy", cleanup);
  const req = {
    headers: {},
    userUsername: "sample-user",
    body: { title: "Puppy", age: 3, weight: 7, filename: "other" },
    file: { filename: "dogs_api/new-upload", path: "https://example.org/dog.jpg" },
  };

  return new Promise((resolve) => {
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        resolve({ code: this.statusCode, payload, calls: destroy.mock.calls });
      },
    };
    controller.store(req, res);
  });
}

async function invalidPhoto() {
  throw new ValidationError("Invalid fields", [
    new ValidationErrorItem("Invalid age"),
  ]);
}

test("validation failure removes the new upload using its public ID", async (t) => {
  const { code, payload, calls } = await submit(t, invalidPhoto);
  assert.equal(code, 400);
  assert.deepEqual(payload.errors, ["Invalid age"]);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].arguments[0], "dogs_api/new-upload");
});

test("cleanup failure preserves the validation response", async (t) => {
  t.mock.method(console, "error", () => {});
  const { code, payload, calls } = await submit(t, invalidPhoto, async () => {
    throw new Error("Unavailable");
  });
  assert.equal(code, 400);
  assert.deepEqual(payload.errors, ["Invalid age"]);
  assert.equal(calls.length, 1);
});

test("a successful save keeps its uploaded image", async (t) => {
  const { code, payload, calls } = await submit(t, async (fields) => ({
    ...fields,
    id: 42,
    views: 0,
    url: fields.src,
  }));
  assert.equal(code, 200);
  assert.equal(payload.id, 42);
  assert.equal(payload.url, "https://example.org/dog.jpg");
  assert.equal(calls.length, 0);
});
