import assert from "node:assert/strict";
import {FileBlob,SpreadsheetFile} from "@oai/artifact-tool";

const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load("outputs/modelo-equipe-escalafacil.xlsx"));
const sheet = workbook.worksheets.getItem("Equipe");
sheet.getRange("B9:G12").values = [
  ["0001","Renê Teste","Enfermeiro(a)","012.345","07:00 às 19:00","12x36"],
  ["0002","Paula Teste","Técnico(a) de enfermagem","012.346","19:00 às 07:00","12x36"],
  ["0003","Rosa Teste","Auxiliar de enfermagem","012.347","07:00 às 16:00","5x2"],
  ["0004","Cadastro Teste","","","",""]
];
sheet.getRange("K9:K10").values = [[180.5],[null]];
workbook.recalculate();
assert.deepEqual(sheet.getRange("H9:H12").values,[[180.5],[180.5],[""],[""]]);
sheet.getRange("K10").values = [[160]];
workbook.recalculate();
assert.deepEqual(sheet.getRange("H9:H12").values,[[180.5],[180.5],[160],[""]]);
await (await SpreadsheetFile.exportXlsx(workbook)).save("work/planilha-importacao-exemplo.xlsx");
sheet.getRange("B13:G13").values = [["0001","Renê Teste","","","",""]];
await (await SpreadsheetFile.exportXlsx(workbook)).save("work/planilha-importacao-invalida.xlsx");
