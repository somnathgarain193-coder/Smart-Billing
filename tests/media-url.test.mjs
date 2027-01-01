import test from "node:test";
import assert from "node:assert/strict";
import { safeImageSource } from "../management/media-url.js";

test("profile images accept HTTPS and supported raster data URLs", () => {
  assert.equal(safeImageSource("https://example.com/avatar.png"), "https://example.com/avatar.png");
  assert.equal(safeImageSource(" data:image/png;base64,aGVsbG8= "), "data:image/png;base64,aGVsbG8=");
  assert.equal(safeImageSource("data:image/jpeg;base64,YWJj"), "data:image/jpeg;base64,YWJj");
});

test("profile images reject executable, insecure and unsupported sources", () => {
  for (const value of ["javascript:alert(1)", "http://example.com/avatar.png", "data:text/html;base64,PHNjcmlwdD4=", "data:image/svg+xml;base64,PHN2Zz4=", "//example.com/avatar.png", "not a URL", null, 42]) {
    assert.equal(safeImageSource(value), "", String(value));
  }
});

test("profile images reject oversized values", () => {
  assert.equal(safeImageSource("https://example.com/" + "a".repeat(2_000_000)), "");
});
