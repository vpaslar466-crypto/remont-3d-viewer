// docs/model.ifc -> docs/model.frag (web-ifc и That Open Fragments)
import fs from "node:fs"; import path from "node:path"; import { IfcImporter } from "@thatopen/fragments";
const i = new IfcImporter(); i.wasm = { path: path.resolve("node_modules/web-ifc") + "/", absolute: true }; i.doubleSidedMaterials = true;
fs.writeFileSync("docs/model.frag", await i.process({ bytes: new Uint8Array(fs.readFileSync("docs/model.ifc")) }));
