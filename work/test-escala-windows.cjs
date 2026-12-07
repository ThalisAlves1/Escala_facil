const assert = require("node:assert/strict");
const {spawn} = require("node:child_process");
const {once} = require("node:events");
const fs = require("node:fs/promises");
const path = require("node:path");
const readline = require("node:readline");
const {chromium} = require("playwright");

const savedLabel = "Salvo no banco de dados deste computador";

async function startLocal(folder) {
  const program = spawn(path.resolve("work/EscalaFacil-Verificacao.exe"),[folder],{
    windowsHide:true,stdio:["pipe","pipe","pipe"]
  });
  const lines = readline.createInterface({input:program.stdout});
  const address = await Promise.race([
    once(lines,"line").then(([value]) => value),
    once(program,"exit").then(([status]) => { throw new Error("Servidor encerrou: " + status); })
  ]);
  assert.match(address,/^http:\/\/127\.0\.0\.1:\d+\/app\/[a-f0-9]{64}\/$/);
  return {address, stop: async () => {
    if (program.exitCode !== null) return;
    program.stdin.end();
    const [status] = await once(program,"exit");
    assert.equal(status,0);
    lines.close();
  }};
}

(async () => {
  const scratch = await fs.mkdtemp(path.join(path.resolve("work"),"banco-windows-"));
  const folder = path.join(scratch,"Dados");
  const database = path.join(folder,"escala.json");
  const main = await chromium.launch({
    executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true
  });
  let server;
  try {
    server = await startLocal(folder);
    assert.equal(await fs.readFile(database,"utf8"),"null");
    const firstAddress = server.address;
    const external = await fetch(new URL("database",firstAddress),{
      method:"PUT",headers:{"Origin":"https://example.invalid","Content-Type":"application/json","X-EscalaFacil":"database"},
      body:"{}"
    });
    assert.equal(external.status,403);
    assert.equal((await fetch(new URL("/",firstAddress))).status,404);
    const original = await main.newPage({locale:"pt-BR"});
    original.setDefaultTimeout(8000);
    const pageErrors = [];
    original.on("pageerror",(error) => pageErrors.push(error.message));
    await original.goto(firstAddress);
    await original.getByText(savedLabel,{exact:true}).waitFor();
    await original.locator("#scope-menu-toggle").click();
    await original.locator("#new-sector").click();
    await original.getByLabel("Nome do setor").fill("Setor Banco Teste");
    await original.getByRole("button",{name:"Salvar setor"}).click();
    await original.getByText(savedLabel,{exact:true}).waitFor();
    await original.locator("#empty-add").click();
    await original.getByLabel("Matrícula",{exact:true}).fill("00101");
    await original.getByLabel("Nome completo").fill("Profissional Banco Teste");
    await original.getByRole("button",{name:"Salvar profissional"}).click();
    await original.getByText(savedLabel,{exact:true}).waitFor();
    await original.locator('.slot[data-day="1"]').click();
    await original.getByText(savedLabel,{exact:true}).waitFor();

    const saved = JSON.parse(await fs.readFile(database,"utf8"));
    const id = saved.activeSector + "|" + saved.active;
    assert.equal(saved.sectors[saved.activeSector].name,"Setor Banco Teste");
    assert.equal(saved.schedules[id].people[0].registration,"00101");
    assert.equal(saved.schedules[id].people[0].shifts[1],"D");
    assert.ok((await fs.stat(path.join(folder,"escala-anterior.json"))).size > 0);
    assert.ok(!(await fs.readdir(folder)).some((name) => name.endsWith(".tmp")));
    await original.close();
    await server.stop();

    server = await startLocal(folder);
    assert.notEqual(firstAddress,server.address);
    const context = await main.newContext({locale:"pt-BR"});
    const fresh = await context.newPage();
    fresh.setDefaultTimeout(8000);
    fresh.on("pageerror",(error) => pageErrors.push(error.message));
    await fresh.goto(server.address);
    assert.equal(await fresh.locator("#sector-select option:checked").textContent(),"Setor Banco Teste");
    assert.equal(await fresh.locator('.slot[data-day="1"]').innerText(),"D");
    assert.match(await fresh.locator(".info-button").innerText(),/Profissional Banco Teste/);

    const stale = await context.newPage();
    await stale.goto(server.address);
    await fresh.locator('.slot[data-day="2"]').click();
    await fresh.getByText(savedLabel,{exact:true}).waitFor();
    await stale.locator('.slot[data-day="3"]').click();
    await stale.getByText(/Outra aba salvou primeiro/).waitFor();
    const latest = await fs.readFile(database,"utf8");
    const shifts = JSON.parse(latest).schedules[id].people[0].shifts;
    assert.deepEqual(shifts,{"1":"D","2":"D"});
    await context.close();
    await server.stop();

    await fs.writeFile(database,"{arquivo de teste inválido","utf8");
    server = await startLocal(folder);
    const recovery = await main.newPage({locale:"pt-BR"});
    recovery.on("pageerror",(error) => pageErrors.push(error.message));
    await recovery.goto(server.address);
    await recovery.getByText(/Não foi possível carregar os dados locais/).first().waitFor();
    assert.equal(await fs.readFile(database,"utf8"),"{arquivo de teste inválido");
    recovery.once("dialog",(dialog) => dialog.accept());
    await recovery.locator("#backup-file").setInputFiles({
      name:"copia-teste.json",mimeType:"application/json",buffer:Buffer.from(latest)
    });
    await recovery.getByText(savedLabel,{exact:true}).waitFor();
    assert.deepEqual(JSON.parse(await fs.readFile(database,"utf8")).schedules[id].people[0].shifts,shifts);
    assert.equal(await fs.readFile(path.join(folder,"escala-anterior.json"),"utf8"),"{arquivo de teste inválido");
    assert.deepEqual(pageErrors,[]);
    process.stdout.write("Banco Windows verificado: criação da pasta, salvamento, reabertura sem cache, conflito entre abas e restauração.\n");
  } finally {
    await main.close();
    if (server) await server.stop();
    await fs.rm(scratch,{recursive:true,force:true});
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
