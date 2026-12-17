import { describe, expect, test } from "vitest";
import { keepOnPage, restingPlace } from "../src/ui/walkthrough/placement";
import { readWalkthrough } from "../src/ui/walkthrough/script";

/**
 * The walkthrough script that a teacher writes, and where the guide's card is
 * put so that it does not hide what it points at.
 */

/** Where the file is, which pictures are taken relative to. */
const BASE = "https://book.example/walk/script.json";

describe("reading a walkthrough", () => {
  test("reads a title and steps, keeping the point and the speaker when they are text", () => {
    const script = readWalkthrough(JSON.stringify({ title: "A box", steps: [{ say: "Press Add.", point: "add", speaker: "prof", advance: false }, { say: "Done." }], later: 1 }), BASE);
    expect(script).toEqual({ title: "A box", steps: [{ say: "Press Add.", point: "add", speaker: "prof", advance: false }, { say: "Done." }], guides: {} });
  });

  test("reads a guide's look, and takes its picture relative to the file", () => {
    const text = JSON.stringify({ title: "t", steps: [{ say: "a" }], guides: { prof: { name: "Prof. Parse", image: "img/prof.png", width: 48, height: 96, pixelated: true }, default: { name: "Guide" } } });
    expect(readWalkthrough(text, BASE).guides).toEqual({
      prof: { name: "Prof. Parse", image: "https://book.example/walk/img/prof.png", width: 48, height: 96, pixelated: true },
      default: { name: "Guide" },
    });
  });

  test("accepts a picture from this computer over http, and refuses other kinds of address", () => {
    const withImage = (image: string, base = BASE) => readWalkthrough(JSON.stringify({ title: "t", steps: [{ say: "a" }], guides: { g: { name: "G", image } } }), base);
    expect(withImage("http://localhost:7000/p.png").guides.g.image).toBe("http://localhost:7000/p.png");
    for (const bad of ["http://other.example/p.png", "data:image/png;base64,AAAA", "javascript:alert(1)", "https://u:p@book.example/p.png"]) expect(() => withImage(bad)).toThrow("image must be a web address");
  });

  test.each([
    ["not json", "{", "not a JSON file"],
    ["an array", "[]", "must be an object"],
    ["no title", '{"steps":[{"say":"a"}]}', "needs a title"],
    ["a blank title", '{"title":" ","steps":[{"say":"a"}]}', "needs a title"],
    ["no steps", '{"title":"t","steps":[]}', "at least one step"],
    ["a step that is not an object", '{"title":"t","steps":["a"]}', "Step 1 must be an object"],
    ["a step with no words", '{"title":"t","steps":[{"say":"a"},{"point":"x"}]}', "Step 2 needs words"],
    ["a point that is not text", '{"title":"t","steps":[{"say":"a","point":3}]}', "Step 1: point must be text"],
    ["a guide with no name", '{"title":"t","steps":[{"say":"a"}],"guides":{"g":{}}}', "Guide g needs a name"],
    ["a guide that is too big", '{"title":"t","steps":[{"say":"a"}],"guides":{"g":{"name":"G","width":5000}}}', "width must be a number from 1 to 256"],
    ["a guide whose pixelated is not true or false", '{"title":"t","steps":[{"say":"a"}],"guides":{"g":{"name":"G","pixelated":"yes"}}}', "pixelated must be true or false"],
    ["guides that are not an object", '{"title":"t","steps":[{"say":"a"}],"guides":[]}', "guides must be an object"],
    ["an advance that is not true or false", '{"title":"t","steps":[{"say":"a","advance":"no"}]}', "Step 1: advance must be true or false"],
    ["a speaker that is not text", '{"title":"t","steps":[{"say":"a","speaker":{}}]}', "Step 1: speaker must be text"],
  ])("refuses %s, and says why", (_what, text, message) => {
    expect(() => readWalkthrough(text, BASE)).toThrow(message);
  });
});

describe("where the card rests", () => {
  const card = { width: 300, height: 100 };

  test("is against the right edge, halfway down", () => {
    expect(restingPlace(card, { width: 1000, height: 800 }, 10)).toEqual({ left: 690, top: 350 });
  });

  test("stays on a page that is smaller than the card", () => {
    expect(restingPlace(card, { width: 200, height: 50 }, 10)).toEqual({ left: 10, top: 10 });
  });
});

describe("keeping the card on the page", () => {
  const card = { width: 300, height: 100 };
  const view = { width: 1000, height: 800 };

  test("leaves a place that is on the page as it is", () => {
    expect(keepOnPage({ left: 200, top: 300 }, card, view, 10)).toEqual({ left: 200, top: 300 });
  });

  test("brings a place that is off the page back to the nearest edge", () => {
    expect(keepOnPage({ left: -50, top: 900 }, card, view, 10)).toEqual({ left: 10, top: 690 });
    expect(keepOnPage({ left: 5000, top: -5 }, card, view, 10)).toEqual({ left: 690, top: 10 });
  });

  test("uses the top left corner when the page is smaller than the card", () => {
    expect(keepOnPage({ left: 100, top: 100 }, card, { width: 200, height: 50 }, 10)).toEqual({ left: 10, top: 10 });
  });
});
