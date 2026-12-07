import fs from "node:fs/promises";
import {SpreadsheetFile, Workbook} from "@oai/artifact-tool";

const workbook = Workbook.create();
const sheet = workbook.worksheets.add("Equipe");
const font = "Helvetica Neue";
const navy = "#0B3A69";
const rule = "#22BCA7";
const gray = "#F8F8F8";
const lastRow = 128;
const logo = await fs.readFile(process.argv[2]);
sheet.showGridLines = false;
sheet.freezePanes.freezeRows(8);
sheet.getRange("B2:K" + lastRow).format.font = {name:font, size:10, color:navy};
sheet.getRange("B2:K" + lastRow).format.verticalAlignment = "center";
sheet.getRange("A2:A" + lastRow).format.columnWidth = 2.83203125;
for (const [column,width] of [["B",104],["C",215],["D",182],["E",100],["F",140],["G",80],["H",116],["I",22],["J",110],["K",124]]) {
  sheet.getRange(column + "2:" + column + lastRow).format.columnWidthPx = width;
}
sheet.getRange("B2").values = [["Cadastro da equipe de enfermagem"]];
sheet.getRange("B2").format.font = {name:font, size:14, color:navy, bold:true};
sheet.getRange("B2:K2").format.borders = {bottom:{style:"thin",color:rule}};
sheet.getRange("B2:K2").format.rowHeight = 22;
sheet.getRange("B3").values = [["Equipe"]];
sheet.getRange("B5").values = [["Preencha uma linha por profissional. Escolha o horário de trabalho e a jornada."]];
sheet.getRange("B6").values = [["Informe a carga mensal de cada jornada no quadro à direita. A coluna Horas mensais é automática."]];
sheet.getRange("B5:B6").format.font = {name:font, size:10, italic:true, color:"#405C71"};
sheet.getRange("B5:H6").format.rowHeight = 16;
sheet.images.add({
  dataUrl:"data:image/png;base64," + logo.toString("base64"),
  anchor:{from:{row:2,col:9},extent:{widthPx:190,heightPx:63}}
});
sheet.getRange("A8").values = [["x"]];
sheet.getRange("A8").format.font = {name:font,size:10,color:"#B1C3D1"};
sheet.getRange("B8:H8").values = [["Matrícula","Nome completo","Cargo","Coren-MG","Horário de trabalho","Jornada","Horas mensais"]];
sheet.getRange("B8:H8").format.fill = "#F2F2F2";
sheet.getRange("B8:H8").format.font = {name:font,size:10,bold:true,color:navy};
sheet.getRange("B8:H8").format.horizontalAlignment = "center";
sheet.getRange("B8:H8").format.borders = {bottom:{style:"thin",color:rule}};
sheet.getRange("B8:H" + lastRow).format.rowHeight = 14;
sheet.getRange("B9:G" + lastRow).format.fill = "#FFFAE9";
sheet.getRange("H9:H" + lastRow).format.fill = gray;
sheet.getRange("B9:G" + lastRow).setNumberFormat("@");
sheet.getRange("H9:H" + lastRow).setNumberFormat("0.##");
sheet.getRange("E9:H" + lastRow).format.horizontalAlignment = "center";
sheet.getRange("J7").values = [["Cargas mensais"]];
sheet.getRange("J7").format.font = {name:font, size:10,bold:true,color:navy};
sheet.getRange("J8:K8").values = [["Jornada","Horas mensais"]];
sheet.getRange("J8:K8").format.fill = "#F2F2F2";
sheet.getRange("J8:K8").format.font = {name:font, size:10,bold:true,color:navy};
sheet.getRange("J8:K8").format.horizontalAlignment = "center";
sheet.getRange("J8:K8").format.borders = {bottom:{style:"thin",color:rule}};
sheet.getRange("J9:J10").values = [["12x36"],["5x2"]];
sheet.getRange("K9:K10").format.fill = "#FFFAE9";
sheet.getRange("K9:K10").setNumberFormat("0.##");
sheet.getRange("J8:K10").format.rowHeight = 14;
sheet.getRange("H9").formulas = [['=IF(G9="","",IF(G9=$J$9,IF($K$9="","",$K$9),IF(G9=$J$10,IF($K$10="","",$K$10),"")))']];
sheet.getRange("H9:H" + lastRow).fillDown();
const options = [
  ["D",["Enfermeiro(a)","Técnico(a) de enfermagem","Auxiliar de enfermagem"]],
  ["F",["07:00 às 19:00","19:00 às 07:00","07:00 às 16:00"]],
  ["G",["12x36","5x2"]]
];
for (const [column,values] of options) {
  sheet.getRange(column + "9:" + column + lastRow).dataValidation = {rule:{type:"list",values}};
}
workbook.recalculate();
for (const query of [
  {kind:"table",range:"Equipe!B2:H10",include:"values,formulas",tableMaxRows:9,tableMaxCols:7},
  {kind:"match",searchTerm:"#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#SPILL!|#CALC!",options:{useRegex:true,maxResults:20}}
]) {
  console.log((await workbook.inspect(query)).ndjson);
}
const preview = await workbook.render({sheetName:"Equipe",range:"A1:K17",scale:1.1,format:"png"});
await fs.writeFile("work/planilha-equipe-preview.png",new Uint8Array(await preview.arrayBuffer()));
await (await SpreadsheetFile.exportXlsx(workbook)).save("outputs/modelo-equipe-escalafacil.xlsx");
