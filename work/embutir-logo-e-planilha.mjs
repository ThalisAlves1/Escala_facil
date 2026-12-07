import fs from "node:fs/promises";

const document = "outputs/escala-enfermagem.html";
const [source,logo,template] = await Promise.all([
  fs.readFile(document,"utf8"),
  fs.readFile(process.argv[2]),
  fs.readFile("outputs/modelo-equipe-escalafacil.xlsx")
]);
const imageField = /(<img class="brand-logo" id="escala-facil-logo" src=")[^"]*(" alt="">)/;
const templateField = /(<script id="team-template-source" type="text\/plain">)[^<]+(<\/script>)/;
if (!imageField.test(source) || !templateField.test(source)) throw new Error("Os campos de recursos da página não foram encontrados.");
if (logo.subarray(0,8).toString("hex") !== "89504e470d0a1a0a") throw new Error("O logo fornecido não é um PNG.");
const packaged = source
  .replace(imageField,(_match,open,close) => open + "data:image/png;base64," + logo.toString("base64") + close)
  .replace(templateField,(_match,open,close) => open + template.toString("base64") + close);
await fs.writeFile(document,packaged,"utf8");
