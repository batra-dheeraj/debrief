import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { getOpenApiDocument } from "../src/app.js";

const out = resolve(import.meta.dirname, "../../../packages/openapi/openapi.json");
writeFileSync(out, `${JSON.stringify(getOpenApiDocument(), null, 2)}\n`);
console.log(`OpenAPI spec written to ${out}`);
