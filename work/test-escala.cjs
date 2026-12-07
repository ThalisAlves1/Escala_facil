const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const {pathToFileURL} = require("node:url");
const {chromium} = require("playwright");

(async () => {
  const browser = await chromium.launch({
    executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe",
    headless:true
  });
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true,locale:"pt-BR"});
    page.setDefaultTimeout(7000);
    const errors = [];
    const external = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    page.on("request", (request) => { if (/^https?:/.test(request.url())) external.push(request.url()); });
    const file = pathToFileURL(path.resolve("outputs/escala-enfermagem.html")).href;
    await page.goto(file);
    const brand = page.locator("#escala-facil-logo");
    await brand.waitFor({state:"visible"});
    assert.ok(await brand.evaluate((logo) => logo.complete && logo.naturalWidth > 0));
    assert.match(await page.title(),/EscalaFácil/);
    await page.locator("#empty").waitFor({state:"visible"});
    assert.equal(await page.locator("#add-person").evaluate((item) => item.classList.contains("primary")),true);
    assert.equal(await page.locator("#bulk-open").isDisabled(),true);
    assert.equal(await page.locator(".masthead").evaluate((header) => getComputedStyle(header).position),"sticky");
    await page.screenshot({path:"work/escala-desktop.png"});
    assert.equal(await page.locator(".slot").count(),0);
    assert.match(await page.locator("#storage-status").innerText(),/Salvamento automático/);
    await page.locator("#schedule-nav").click();
    assert.equal(await page.evaluate(() => document.activeElement.id),"grid-title");

    async function scopeAction(action) {
      await page.locator("#scope-menu-toggle").click();
      await page.locator(action).click();
    }

    async function openMonth(month,year) {
      await page.locator("#choose-period").click();
      await page.locator("#period-form [name=month]").selectOption(String(month));
      await page.locator("#period-form [name=year]").fill(String(year));
      await page.getByRole("button",{name:"Abrir mês",exact:true}).click();
    }

    await openMonth(8,2026);
    assert.deepEqual(await page.locator("#week-index button").allTextContents(),["01–02","03–09","10–16","17–23","24–30","31"]);
    await page.setViewportSize({width:320,height:900});
    assert.ok(await page.locator(".week-rail").evaluate((rail) => rail.scrollWidth <= rail.clientWidth));
    await page.setViewportSize({width:1440,height:900});
    await openMonth(2,2028);
    assert.match(await page.locator("#period-title").innerText(),/fevereiro de 2028/i);
    assert.equal(await page.locator("#calendar thead .day").count(),29);
    assert.match(await page.locator("#calendar thead .day").first().innerText(),/Ter/);
    await page.locator("#edit-meta").click();
    await page.getByLabel("Instituição",{exact:true}).fill("Hospital Teste");
    await page.getByLabel("Setor no cabeçalho",{exact:true}).fill("Centro cirúrgico");
    await page.getByLabel("Enfermeiro(a) RT / Responsável",{exact:true}).fill("Responsável Teste");
    const logo = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 18;
      canvas.height = 12;
      canvas.getContext("2d").fillRect(0,0,18,12);
      return canvas.toDataURL().split(",")[1];
    });
    await page.locator("#logo-input").setInputFiles({
      name:"logo.png",mimeType:"image/png",
      buffer:Buffer.from(logo,"base64")
    });
    await page.locator("#logo-box").waitFor({state:"visible"});
    await page.getByRole("button",{name:"Salvar cabeçalho"}).click();

    await page.locator("#empty-add").click();
    await page.getByRole("button",{name:"Salvar profissional"}).click();
    assert.equal(await page.locator("#person-dialog").isVisible(),true);
    await page.getByLabel("Matrícula",{exact:true}).fill("00017");
    await page.getByLabel("Nome completo").fill("Ana Teste");
    const role = page.getByLabel("Cargo",{exact:true});
    const coren = page.getByLabel("Nº Coren-MG",{exact:true});
    const hours = page.getByLabel("Horário de trabalho",{exact:true});
    assert.deepEqual(await role.locator("option").allTextContents(),["Selecione o cargo","Enfermeiro(a)","Técnico(a) de enfermagem","Auxiliar de enfermagem"]);
    await role.selectOption("Técnico(a) de enfermagem");
    assert.equal(await coren.getAttribute("placeholder"),"000.000");
    await coren.pressSequentially("012");
    await page.getByRole("button",{name:"Salvar profissional"}).click();
    assert.equal(await page.locator("#person-dialog").isVisible(),true);
    assert.match(await coren.evaluate((field) => field.validationMessage),/seis números/);
    await coren.pressSequentially("3459");
    assert.equal(await coren.inputValue(),"012.345");
    assert.equal(await page.locator("#person-form [name=valid]").count(),0);
    assert.deepEqual(await hours.locator("option").allTextContents(),["Selecione o horário","07:00 às 19:00","19:00 às 07:00","07:00 às 16:00"]);
    await hours.selectOption("07:00 às 19:00");
    await page.getByLabel("Horas mensais",{exact:true}).fill("180,5");
    await page.getByRole("button",{name:"Salvar profissional"}).click();
    assert.equal(await page.locator("#bulk-open").evaluate((item) => item.classList.contains("primary")),true);
    assert.equal(await page.locator("#add-person").evaluate((item) => item.classList.contains("primary")),false);
    assert.ok(await page.locator("#bulk-open").evaluate((item) => {
      const luminance = (color) => color.match(/\d+/g).slice(0,3)
        .map((number) => Number(number) / 255)
        .map((value) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)
        .reduce((sum,value,index) => sum + value * [0.2126,0.7152,0.0722][index],0);
      const style = getComputedStyle(item);
      return (luminance(style.color) + 0.05) / (luminance(style.backgroundColor) + 0.05) >= 4.5;
    }));
    const slot = (day,person = 0) => page.locator('.slot[data-person="'+person+'"][data-day="'+day+'"]');
    await slot(1).click();
    assert.equal(await slot(1).innerText(),"D");
    await page.keyboard.press("ArrowRight");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.day),"2");
    await page.keyboard.press("Enter");
    assert.equal(await slot(2).innerText(),"D");
    await page.keyboard.press("Delete");
    assert.equal(await slot(2).innerText(),"");

    await page.locator("#bulk-open").click();
    assert.deepEqual(await page.locator("#bulk-form [name=repeat] option").allTextContents(),[
      "12x36 — Dias ímpares","12x36 — Dias pares","5x2 — Segunda a sexta"
    ]);
    assert.equal(await page.locator("#bulk-code").inputValue(),"D");
    assert.equal(await page.locator("#bulk-code").isDisabled(),true);
    assert.equal(await page.locator("#bulk-form [name=from],#bulk-form [name=to]").count(),0);
    assert.match(await page.locator("#bulk-repeat-help").innerText(),/dia 01 ao dia 29.*Primeiro plantão previsto: dia 01/);
    await page.locator("#bulk-dialog [data-close]").click();
    await page.locator('#palette [data-code="FE"]').click();
    await slot(4).click();
    await page.locator("#bulk-open").click();
    assert.equal(await page.locator("#bulk-code").inputValue(),"D");
    await page.locator("#bulk-form [name=repeat]").selectOption("odd");
    await page.locator("#bulk-form [name=replace]").check();
    await page.locator("#bulk-form [type=submit]").click();
    for (const [day,code] of [[1,"D"],[2,"F"],[3,"D"],[4,"FE"],[5,"D"],[6,"F"],[7,"D"],[8,"F"],[29,"D"]]) {
      assert.equal(await slot(day).innerText(),code);
    }
    await page.locator("#undo").click();
    assert.equal(await slot(1).innerText(),"D");
    assert.equal(await slot(2).innerText(),"");
    assert.equal(await slot(3).innerText(),"");
    assert.equal(await slot(4).innerText(),"FE");
    assert.equal(await page.locator("#undo").isDisabled(),true);
    await slot(4).press("Delete");

    await page.locator("#add-person").click();
    await page.getByLabel("Nome completo").fill("Bruno Teste");
    await page.getByLabel("Horário de trabalho",{exact:true}).selectOption("19:00 às 07:00");
    await page.getByRole("button",{name:"Salvar profissional"}).click();
    await page.locator("#bulk-open").click();
    await page.locator('#bulk-form [name="person"]').selectOption("1");
    assert.equal(await page.locator("#bulk-code").inputValue(),"N");
    assert.equal(await page.locator("#bulk-code").isDisabled(),true);
    await page.locator("#bulk-form [name=repeat]").selectOption("business");
    await page.locator("#bulk-form [type=submit]").click();
    assert.equal(await slot(5,1).innerText(),"");
    assert.equal(await slot(6,1).innerText(),"");
    assert.equal(await slot(7,1).innerText(),"N");
    assert.equal(await slot(8,1).innerText(),"N");
    await page.locator("#undo").click();
    await page.locator('#palette [data-code="N"]').click();
    await slot(1).click();

    await page.locator("#pattern-open").click();
    await page.getByRole("button",{name:"Salvar modelo",exact:true}).click();
    assert.match(await page.locator("#pattern-error").innerText(),/Informe um nome/);
    await page.getByLabel("Nome do modelo").fill("Diurno alternado");
    await page.getByLabel("Sequência de códigos").fill("D / F / -");
    await page.getByRole("button",{name:"Salvar modelo",exact:true}).click();
    assert.match(await page.locator("#pattern-edit [name=saved] option:checked").innerText(),/Diurno alternado/);
    await page.locator("#pattern-all").check();
    await page.locator("#pattern-apply [name=to]").fill("4");
    await page.locator("#pattern-preview-button").click();
    assert.match(await page.locator("#pattern-preview").innerText(),/5 marcações serão alteradas em 2 profissionais/);
    assert.match(await page.locator("#pattern-preview").innerText(),/1 marcação existente preservada/);
    assert.equal(await slot(2).innerText(),"");
    await page.locator("#pattern-apply [name=replace]").check();
    assert.equal(await page.locator("#pattern-commit").isDisabled(),true);
    await page.locator("#pattern-preview-button").click();
    assert.match(await page.locator("#pattern-preview").innerText(),/6 marcações serão alteradas/);
    await page.locator("#pattern-apply [name=replace]").uncheck();
    await page.locator("#pattern-preview-button").click();
    await page.locator("#pattern-commit").click();
    assert.equal(await slot(1).innerText(),"N");
    assert.equal(await slot(2).innerText(),"F");
    assert.equal(await slot(3,1).innerText(),"");
    assert.equal(await slot(4,1).innerText(),"D");
    assert.equal(await slot(1,1).innerText(),"D");
    await page.locator("#undo").click();
    assert.equal(await slot(2).innerText(),"");
    assert.equal(await slot(1,1).innerText(),"");
    assert.equal(await slot(1).innerText(),"N");

    await page.locator("#pattern-open").click();
    assert.match(await page.locator("#pattern-edit [name=saved] option:checked").innerText(),/Diurno alternado/);
    await page.locator("#pattern-all").check();
    await page.locator("#pattern-apply [name=to]").fill("4");
    await page.locator("#pattern-preview-button").click();
    await page.locator("#pattern-commit").click();

    await page.locator("#coverage-open").click();
    await page.locator("#coverage-form [name=minFirst]").fill("2");
    await page.locator("#coverage-form [name=minSecond]").fill("1");
    await page.locator("#coverage-form [name=second]").selectOption("D");
    await page.getByRole("button",{name:"Salvar cobertura"}).click();
    assert.match(await page.locator("#coverage-error").innerText(),/código diferente/);
    await page.locator("#coverage-form [name=second]").selectOption("N");
    await page.getByRole("button",{name:"Salvar cobertura"}).click();
    assert.equal(await page.locator("#calendar tfoot tr").count(),2);
    assert.equal(await page.locator("#calendar tfoot tr").first().locator("td").first().innerText(),"1!");
    assert.equal(await page.locator("#calendar tfoot tr").first().locator("td").nth(3).innerText(),"2");
    assert.equal(await page.locator("#calendar tfoot tr").nth(1).locator("td").first().innerText(),"1");

    await page.locator("#legend-nav").click();
    assert.equal(await page.locator("#legend-form [name=code0]").getAttribute("readonly"),"");
    await page.locator("#legend-form [name=code5]").fill("F");
    await page.locator("#legend-form [name=label5]").fill("Teste");
    await page.locator("#legend-form [type=submit]").click();
    assert.match(await page.locator("#legend-error").innerText(),/mais de uma vez/);
    await page.locator("#legend-form [name=code5]").fill("TR");
    await page.locator("#legend-form [name=label5]").fill("Treinamento");
    await page.locator("#legend-form [type=submit]").click();
    await page.locator('#palette [data-code="TR"]').click();
    await slot(29).click();
    await page.reload();
    assert.equal(await slot(29).innerText(),"TR");
    await page.getByText("Conferir cabeçalho da escala",{exact:true}).click();
    assert.equal(await page.locator("#meta-sector").innerText(),"Centro cirúrgico");
    await page.getByText("Conferir cabeçalho da escala",{exact:true}).click();
    await page.locator("#team-nav").click();
    await page.getByRole("button",{name:/Ana Teste ·/}).click();
    assert.equal(await page.getByLabel("Matrícula",{exact:true}).inputValue(),"00017");
    assert.equal(await page.getByLabel("Horas mensais",{exact:true}).inputValue(),"180.5");
    assert.equal(await page.getByLabel("Nº Coren-MG").inputValue(),"012.345");
    await page.locator("#person-dialog [data-close]").click();

    await page.getByRole("searchbox",{name:"Buscar profissional"}).fill("tecnico ana");
    assert.equal(await page.locator("#calendar .info-button").count(),1);
    assert.match(await page.locator("#calendar .info-button").innerText(),/Ana Teste/);
    assert.match(await page.locator("#team-count").innerText(),/1 de 2/);
    assert.equal(await page.locator("#calendar tfoot tr").first().locator("td").nth(3).innerText(),"2");
    await page.locator("#person-search").fill("inexistente");
    await page.locator("#no-results").waitFor({state:"visible"});
    await page.locator("#clear-search").click();
    assert.equal(await page.locator("#calendar .info-button").count(),2);

    for (const width of [1440,768,375,320]) {
      await page.setViewportSize({width,height:900});
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      assert.ok(await brand.isVisible());
      assert.ok(await page.locator("#grid-scroll").evaluate((grid) => grid.scrollWidth >= grid.clientWidth));
      await page.evaluate(() => window.scrollTo(0,0));
      await page.screenshot({path:"work/escala-" + width + ".png"});
    }
    await page.setViewportSize({width:375,height:900});
    await page.emulateMedia({reducedMotion:"reduce"});
    assert.equal(await page.locator("#bulk-open").evaluate((button) => getComputedStyle(button).transitionDuration),"0s");
    await page.locator("#backup-nav").focus();
    assert.ok(await page.locator("#backup-nav").evaluate((button) => {
      const clip = button.closest("nav").getBoundingClientRect();
      const bounds = button.getBoundingClientRect();
      return bounds.left >= clip.left && bounds.right <= clip.right + 1;
    }));
    await page.emulateMedia({reducedMotion:"no-preference"});
    const thirdWeek = page.getByRole("button",{name:"Semana dos dias 14 a 20"});
    await thirdWeek.press("Enter");
    assert.equal(await thirdWeek.getAttribute("aria-pressed"),"true");
    const fourthWeek = page.getByRole("button",{name:"Semana dos dias 21 a 27"});
    await thirdWeek.press("Tab");
    assert.ok(await fourthWeek.evaluate((item) => item.matches(":focus-visible") && getComputedStyle(item).outlineStyle === "solid" && item.offsetHeight >= 32));
    assert.equal(await page.locator("#calendar thead .week-in-focus").count(),7);
    assert.equal(await page.locator("#calendar thead .week-in-focus").first().getAttribute("data-column"),"14");
    assert.ok(await page.locator("#grid-scroll").evaluate((grid) => grid.scrollLeft > 0));
    await page.getByLabel("Ir ao dia",{exact:true}).selectOption("29");
    assert.equal(await page.getByRole("button",{name:"Semana dos dias 28 a 29"}).getAttribute("aria-pressed"),"true");
    assert.ok(await page.locator("#grid-scroll").evaluate((grid) => grid.scrollLeft > 0));
    assert.equal(await page.locator("#calendar thead .date-jump-target").getAttribute("data-column"),"29");
    assert.ok(await page.locator("#calendar thead .date-jump-target").evaluate((cell) => {
      const viewport = document.getElementById("grid-scroll").getBoundingClientRect();
      const target = cell.getBoundingClientRect();
      return target.left >= viewport.left && target.right <= viewport.right + 1;
    }));
    await page.locator("#day-jump").selectOption("");
    assert.equal(await page.locator("#grid-scroll").evaluate((grid) => grid.scrollLeft),0);
    await page.locator("#scope-menu-toggle").click();
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#scope-menu").evaluate((menu) => menu.open),false);

    await page.evaluate(() => { window.print = () => { window.printCalled = true; }; });
    await page.locator("#person-search").fill("ana");
    await scopeAction("#print");
    assert.equal(await page.evaluate(() => window.printCalled),true);
    await page.emulateMedia({media:"print"});
    assert.equal(await page.locator(".print-table thead th").count(),36);
    assert.equal(await page.locator(".print-table tbody tr").count(),2);
    assert.equal(await page.locator(".print-table tfoot tr").count(),2);
    assert.match(await page.locator(".print-table").innerText(),/00017[\s\S]+012\.345[\s\S]+07:00 às 19:00[\s\S]+180,5/);
    assert.ok(await page.locator(".print-title img").evaluate((image) => image.complete && image.naturalWidth > 0));
    await page.pdf({path:"work/escala-teste.pdf",preferCSSPageSize:true,printBackground:true});
    await page.emulateMedia({media:"screen"});

    await scopeAction("#prepare-next");
    assert.equal(await page.locator("#person-search").inputValue(),"");
    assert.equal(await page.locator("#calendar thead .day").count(),31);
    assert.equal(await page.locator("#meta-sector").textContent(),"Centro cirúrgico");
    assert.equal(await page.locator("#meta-institution").textContent(),"Hospital Teste");
    assert.equal(await page.locator("#calendar tbody tr").count(),2);
    assert.equal(await page.locator('#palette [data-code="TR"]').count(),1);
    assert.equal(await slot(29).innerText(),"");
    await page.locator("#previous").click();
    assert.equal(await slot(29).innerText(),"TR");
    await scopeAction("#prepare-next");
    assert.match(await page.locator("#toast").innerText(),/já tem uma escala salva/);
    assert.equal(await slot(29).innerText(),"TR");

    await scopeAction("#new-sector");
    await page.getByLabel("Nome do setor").fill("UTI Teste");
    await page.getByRole("button",{name:"Salvar setor"}).click();
    await page.locator("#empty").waitFor({state:"visible"});
    assert.equal(await page.locator("#meta-sector").textContent(),"UTI Teste");
    const newSectorId = await page.locator("#sector-select").inputValue();
    await page.locator("#empty-add").click();
    await page.getByLabel("Nome completo").fill("Equipe UTI");
    await page.getByRole("button",{name:"Salvar profissional"}).click();
    await page.locator('#palette [data-code="F"]').click();
    await slot(29).click();
    await scopeAction("#edit-sector");
    await page.getByLabel("Nome do setor").fill("UTI Renomeada");
    await page.getByRole("button",{name:"Salvar setor"}).click();
    assert.equal(await page.locator("#meta-sector").textContent(),"UTI Renomeada");
    assert.equal(await slot(29).innerText(),"F");
    await page.locator("#sector-select").selectOption("principal");
    assert.equal(await page.locator("#meta-sector").textContent(),"Centro cirúrgico");
    assert.equal(await slot(29).innerText(),"TR");

    await page.locator("#backup-nav").click();
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#backup-download").click();
    const download = await downloadPromise;
    const backupFile = await download.path();
    const backup = JSON.parse(await fs.readFile(backupFile,"utf8"));
    assert.equal(backup.schedules["principal|2028-02"].people[0].shifts[29],"TR");
    assert.equal(Object.keys(backup.schedules["principal|2028-03"].people[0].shifts).length,0);
    assert.equal(backup.schedules[newSectorId+"|2028-02"].people[0].shifts[29],"F");
    assert.equal(backup.patterns[0].name,"Diurno alternado");

    const recovery = await browser.newPage({locale:"pt-BR"});
    await recovery.goto(file);
    await recovery.locator("#backup-file").setInputFiles({name:"invalido.json",mimeType:"application/json",buffer:Buffer.from("{}")});
    assert.match(await recovery.locator("#toast").innerText(),/Arquivo inválido/);
    recovery.once("dialog", (dialog) => dialog.accept());
    await recovery.locator("#backup-file").setInputFiles({name:"copia.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
    const recoveredSlot = recovery.locator('.slot[data-person="0"][data-day="29"]');
    await recoveredSlot.waitFor();
    assert.equal(await recoveredSlot.innerText(),"TR");
    await recovery.locator("#sector-select").selectOption(newSectorId);
    assert.equal(await recoveredSlot.innerText(),"F");
    await recovery.locator("#calendar .info-button").click();
    recovery.once("dialog",(dialog) => dialog.accept());
    await recovery.locator("#remove-person").click();
    await recovery.locator("#empty").waitFor({state:"visible"});

    const old = {version:1,active:"2028-02",schedules:{"2028-02":backup.schedules["principal|2028-02"]}};
    delete old.schedules["2028-02"].coverage;
    for (const person of old.schedules["2028-02"].people) {
      delete person.registration;
      delete person.workPattern;
      delete person.monthlyHours;
    }
    const oldPerson = old.schedules["2028-02"].people[0];
    Object.assign(oldPerson,{role:"Técnica do centro cirúrgico", coren:"COREN 12-ABC", hours:"08:00 às 14:00", valid:"2030-09-01"});
    await recovery.evaluate((saved) => localStorage.setItem("escala-enfermagem-v1", JSON.stringify(saved)),old);
    await recovery.reload();
    assert.equal(await recovery.locator("#sector-select").inputValue(),"principal");
    assert.equal(await recoveredSlot.innerText(),"TR");
    assert.equal(await recovery.locator("#meta-sector").textContent(),"Centro cirúrgico");
    assert.equal(await recovery.evaluate(() => JSON.parse(localStorage.getItem("escala-enfermagem-v1")).version),2);
    recovery.once("dialog",(dialog) => dialog.accept());
    await recovery.locator("#backup-file").setInputFiles({name:"copia-antiga.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(old))});
    assert.match(await recovery.locator("#toast").innerText(),/Cópia de segurança restaurada/);
    assert.equal(await recoveredSlot.innerText(),"TR");
    await recovery.locator("#calendar .info-button").first().click();
    assert.equal(await recovery.getByLabel("Cargo",{exact:true}).inputValue(),oldPerson.role);
    assert.equal(await recovery.getByLabel("Horário de trabalho",{exact:true}).inputValue(),oldPerson.hours);
    assert.equal(await recovery.getByLabel("Nº Coren-MG",{exact:true}).inputValue(),oldPerson.coren);
    await recovery.getByLabel("Nome completo").fill("Cadastro antigo editado");
    await recovery.getByRole("button",{name:"Salvar profissional"}).click();
    const editedLegacy = await recovery.evaluate(() =>
      JSON.parse(localStorage.getItem("escala-enfermagem-v1")).schedules["principal|2028-02"].people[0]
    );
    assert.deepEqual(editedLegacy,{...oldPerson,registration:"",workPattern:"",monthlyHours:"",name:"Cadastro antigo editado"});

    await recovery.locator("#next").click();
    await recovery.locator("#empty-add").click();
    await recovery.getByLabel("Nome completo").fill("Escala Teste");
    await recovery.getByRole("button",{name:"Salvar profissional"}).click();
    await recovery.locator("#legend-nav").click();
    await recovery.locator("#legend-form [name=label2]").fill("Feriado");
    await recovery.locator("#legend-form [type=submit]").click();
    await recovery.locator("#bulk-open").click();
    await recovery.locator("#bulk-form [name=code]").selectOption("D");
    await recovery.locator("#bulk-form [name=repeat]").selectOption("even");
    await recovery.locator("#bulk-form [type=submit]").click();
    assert.match(await recovery.locator('#palette [data-code="F"]').innerText(),/Feriado/);
    assert.match(await recovery.locator('#palette [data-code="FL"]').innerText(),/Folga/);
    for (const [day,code] of [[1,"FL"],[2,"D"],[3,"FL"],[4,"D"],[5,"FL"],[6,"D"],[31,"FL"]]) {
      assert.equal(await recovery.locator('.slot[data-day="' + day + '"]').innerText(),code);
    }
    await recovery.locator("#undo").click();
    assert.equal(await recovery.locator('#palette [data-code="FL"]').count(),0);
    assert.equal(await recovery.locator('.slot[data-day="3"]').innerText(),"");

    await recovery.locator("#legend-nav").click();
    await recovery.locator("#legend-form [name=label3]").fill("Treinamento");
    await recovery.locator("#legend-form [type=submit]").click();
    const bulk = recovery.locator("#bulk-form");
    const bulkField = (name) => bulk.locator('[name="' + name + '"]');
    await recovery.locator("#bulk-open").click();
    assert.equal(await bulkField("vacationEnd").isVisible(),false);
    await bulkField("returnMode").check();
    assert.equal(await recovery.getByLabel("Início das férias",{exact:true}).isVisible(),true);
    assert.equal(await recovery.getByLabel("Fim das férias",{exact:true}).isVisible(),true);
    assert.equal(await bulkField("vacationEnd").inputValue(),"");
    assert.equal(await bulkField("from").count(),0);
    await bulkField("repeat").selectOption("even");
    await bulkField("code").selectOption("D");
    await bulkField("vacationEnd").fill("14");
    await bulkField("vacationStart").fill("17");
    await bulk.locator("[type=submit]").click();
    assert.match(await recovery.locator("#bulk-error").innerText(),/anterior ou igual ao fim das férias/);
    await bulkField("vacationStart").fill("4");
    assert.match(await recovery.locator("#bulk-return-date").innerText(),/Retorno à escala: dia 15/);
    assert.match(await recovery.locator("#bulk-repeat-help").innerText(),/Férias do dia 04 ao dia 14.*Primeiro plantão previsto: dia 16/);
    await recovery.setViewportSize({width:375,height:760});
    assert.ok(await bulk.evaluate((form) => form.scrollWidth <= form.clientWidth));
    await recovery.locator("#bulk-dialog").screenshot({path:"work/escala-ferias-retorno-375.png"});
    await bulk.locator("[type=submit]").click();
    assert.match(await recovery.locator('#palette [data-code="FER"]').innerText(),/Férias/);
    for (const [day,code] of [[3,""],[4,"FER"],[14,"FER"],[15,"FL"],[16,"D"],[17,"FL"],[18,"D"],[19,"FL"],[31,"FL"]]) {
      assert.equal(await recovery.locator('.slot[data-day="' + day + '"]').innerText(),code);
    }
    await recovery.locator("#bulk-open").click();
    await bulkField("returnMode").check();
    assert.equal(await bulkField("vacationStart").inputValue(),"4");
    assert.equal(await bulkField("vacationEnd").inputValue(),"14");
    await bulkField("vacationStart").fill("");
    await bulkField("repeat").selectOption("odd");
    await bulkField("code").selectOption("N");
    await bulkField("vacationEnd").fill("18");
    await bulkField("replace").check();
    assert.match(await recovery.locator("#bulk-repeat-help").innerText(),/Primeiro plantão previsto: dia 19/);
    await bulk.locator("[type=submit]").click();
    for (const [day,code] of [[14,"FER"],[18,"D"],[19,"N"],[20,"D"],[21,"N"],[22,"D"],[23,"N"],[31,"N"]]) {
      assert.equal(await recovery.locator('.slot[data-day="' + day + '"]').innerText(),code);
    }
    await recovery.locator("#bulk-open").click();
    await bulkField("returnMode").check();
    await bulkField("vacationStart").fill("31");
    await bulkField("vacationEnd").fill("31");
    assert.match(await recovery.locator("#bulk-return-date").innerText(),/dia 01 do mês seguinte/);
    assert.equal(await bulkField("to").count(),0);
    await bulkField("replace").check();
    await bulk.locator("[type=submit]").click();
    assert.equal(await recovery.locator('.slot[data-day="30"]').innerText(),"D");
    assert.equal(await recovery.locator('.slot[data-day="31"]').innerText(),"FER");
    await recovery.locator("#calendar .info-button").click();
    await recovery.getByLabel("Horário de trabalho",{exact:true}).selectOption("07:00 às 16:00");
    await recovery.getByRole("button",{name:"Salvar profissional"}).click();
    await recovery.locator("#legend-nav").click();
    await recovery.locator("#legend-form [name=label0]").fill("Plantão diurno");
    await recovery.locator("#legend-form [type=submit]").click();
    await recovery.locator("#bulk-open").click();
    assert.equal(await recovery.locator("#bulk-code").inputValue(),"D");
    assert.equal(await recovery.locator("#bulk-code").isDisabled(),true);
    await recovery.locator("#bulk-dialog [data-close]").click();
    await recovery.locator("#next").click();
    await recovery.locator("#empty-add").click();
    await recovery.getByLabel("Nome completo").fill("Início no sábado");
    await recovery.getByLabel("Horário de trabalho",{exact:true}).selectOption("07:00 às 16:00");
    await recovery.getByRole("button",{name:"Salvar profissional"}).click();
    await recovery.locator("#bulk-open").click();
    await bulkField("repeat").selectOption("business");
    assert.match(await recovery.locator("#bulk-repeat-help").innerText(),/dia 01 ao dia 30.*Primeiro plantão previsto: dia 03/);
    await bulk.locator("[type=submit]").click();
    for (const [day,code] of [[1,""],[2,""],[3,"D"],[21,"H"],[28,"D"],[29,""],[30,""]]) {
      assert.equal(await recovery.locator('.slot[data-day="' + day + '"]').innerText(),code);
    }

    const importPage = await browser.newPage({locale:"pt-BR",acceptDownloads:true});
    importPage.setDefaultTimeout(7000);
    importPage.on("pageerror",(error) => errors.push(error.message));
    await importPage.goto(file);
    await importPage.locator("#choose-period").click();
    await importPage.locator("#period-form [name=month]").selectOption("4");
    await importPage.locator("#period-form [name=year]").fill("2028");
    await importPage.getByRole("button",{name:"Abrir mês",exact:true}).click();
    await importPage.locator("#empty-add").click();
    await importPage.getByLabel("Matrícula",{exact:true}).fill("0001");
    await importPage.getByLabel("Nome completo").fill("Renê Teste");
    await importPage.getByRole("button",{name:"Salvar profissional"}).click();
    const importedSlot = (day,person = 0) => importPage.locator('.slot[data-person="'+person+'"][data-day="'+day+'"]');
    await importPage.locator('#palette [data-code="FE"]').click();
    await importedSlot(1).click();
    await importPage.locator("#import-nav").click();
    const templatePromise = importPage.waitForEvent("download");
    await importPage.locator("#import-template").click();
    const template = await templatePromise;
    assert.deepEqual(await fs.readFile(await template.path()),await fs.readFile("outputs/modelo-equipe-escalafacil.xlsx"));
    await importPage.evaluate(() => {
      const read = File.prototype.arrayBuffer;
      File.prototype.arrayBuffer = async function() {
        await new Promise((resolve) => setTimeout(resolve,500));
        return read.call(this);
      };
    });
    await importPage.locator("#import-file").setInputFiles("outputs/modelo-equipe-escalafacil.xlsx");
    await importPage.getByText("Lendo os dados da aba Equipe…",{exact:true}).waitFor();
    assert.equal(await importPage.locator("#import-commit").isDisabled(),true);
    await importPage.evaluate(() => { delete File.prototype.arrayBuffer; });
    await importPage.locator("#import-error").waitFor({state:"visible"});
    assert.match(await importPage.locator("#import-error").innerText(),/planilha está vazia/);
    await importPage.locator("#import-file").setInputFiles("work/planilha-importacao-invalida.xlsx");
    await importPage.locator("#import-error").waitFor({state:"visible"});
    assert.match(await importPage.locator("#import-error").innerText(),/Linha 13.*mais de uma vez/);
    assert.equal(await importPage.locator("#import-commit").isDisabled(),true);
    assert.equal(await importPage.locator("#calendar .info-button").count(),1);
    await importPage.locator("#import-file").setInputFiles("work/planilha-importacao-exemplo.xlsx");
    await importPage.locator("#import-preview strong").waitFor();
    assert.match(await importPage.locator("#import-preview").innerText(),/3 novos, 1 já cadastrados/);
    assert.match(await importPage.locator("#import-preview").innerText(),/Renê Teste — 12x36 — 180,5 h\/mês/);
    assert.match(await importPage.locator("#import-preview").innerText(),/Rosa Teste — 5x2 — 160 h\/mês/);
    await importPage.setViewportSize({width:375,height:760});
    await importPage.locator("#import-dialog").screenshot({path:"work/escala-importar-equipe-375.png"});
    await importPage.locator("#import-commit").click();
    assert.equal(await importPage.locator("#calendar .info-button").count(),4);
    assert.match(await importPage.locator("#calendar .info-button").first().innerText(),/Matrícula 0001[\s\S]+Renê Teste[\s\S]+180,5 h\/mês/);
    assert.equal(await importedSlot(1).innerText(),"FE");
    assert.equal(await importPage.locator("#calendar .slot .chip").count(),1);
    assert.match(await importPage.locator("#calendar .info-button").nth(2).innerText(),/5x2[\s\S]+160 h\/mês/);
    await importPage.locator("#import-nav").click();
    await importPage.locator("#import-file").setInputFiles("work/planilha-importacao-exemplo.xlsx");
    await importPage.locator("#import-preview strong").waitFor();
    assert.match(await importPage.locator("#import-preview").innerText(),/0 novos, 4 já cadastrados/);
    await importPage.locator("#import-dialog [data-close]").click();
    await importPage.locator("#undo").click();
    assert.equal(await importPage.locator("#calendar .info-button").count(),1);
    assert.equal(await importedSlot(1).innerText(),"FE");
    await importPage.locator("#add-person").click();
    await importPage.getByLabel("Matrícula",{exact:true}).fill("9999");
    await importPage.getByLabel("Nome completo").fill("Paula Teste");
    await importPage.getByRole("button",{name:"Salvar profissional"}).click();
    await importPage.locator("#import-nav").click();
    await importPage.locator("#import-file").setInputFiles("work/planilha-importacao-exemplo.xlsx");
    await importPage.locator("#import-preview strong").waitFor();
    assert.match(await importPage.locator("#import-preview").innerText(),/3 novos, 1 já cadastrados/);
    await importPage.locator("#import-dialog [data-close]").click();

    const unreadable = await browser.newPage({locale:"pt-BR"});
    unreadable.setDefaultTimeout(7000);
    unreadable.on("pageerror",(error) => errors.push(error.message));
    await unreadable.goto(file);
    await unreadable.evaluate(() => localStorage.setItem("escala-enfermagem-v1",'{"version":3}'));
    await unreadable.reload();
    await unreadable.locator("#next").click();
    assert.equal(await unreadable.evaluate(() => localStorage.getItem("escala-enfermagem-v1-ilegivel")),'{"version":3}');
    await unreadable.close();

    const holidayPage = await browser.newPage({locale:"pt-BR"});
    holidayPage.setDefaultTimeout(7000);
    holidayPage.on("pageerror",(error) => errors.push(error.message));
    await holidayPage.goto(file);
    await holidayPage.locator("#choose-period").click();
    await holidayPage.locator("#period-form [name=month]").selectOption("12");
    await holidayPage.locator("#period-form [name=year]").fill("2026");
    await holidayPage.getByRole("button",{name:"Abrir mês",exact:true}).click();
    await holidayPage.locator("#scope-menu-toggle").click();
    await holidayPage.locator("#holiday-open").click();
    assert.match(await holidayPage.locator("#holiday-list").innerText(),/25 Natal \(nacional\)/);
    assert.equal(await holidayPage.locator('#holiday-form option[value="25"]').evaluate((option) => option.disabled),true);
    for (const [day,name] of [["1","Feriado local teste"],["6","Data local de domingo"],["8","Feriado da cidade teste"]]) {
      await holidayPage.locator("#holiday-form [name=day]").selectOption(day);
      await holidayPage.locator("#holiday-form [name=name]").fill(name);
      await holidayPage.locator("#holiday-form [type=submit]").click();
    }
    await holidayPage.locator("#holiday-dialog [data-close]").click();
    await holidayPage.reload();
    assert.match(await holidayPage.locator("#holiday-summary").innerText(),/01 Feriado local teste.*08 Feriado da cidade teste.*25 Natal/);
    for (const name of ["Equipe 5x2","Equipe 12x36"]) {
      await holidayPage.locator("#add-person").click();
      await holidayPage.getByLabel("Nome completo").fill(name);
      await holidayPage.getByLabel("Horário de trabalho",{exact:true}).selectOption("07:00 às 19:00");
      await holidayPage.getByRole("button",{name:"Salvar profissional"}).click();
    }
    const holidaySlot = (day,person = 0) => holidayPage.locator('.slot[data-person="'+person+'"][data-day="'+day+'"]');
    await holidayPage.locator('#palette [data-code="FE"]').click();
    await holidaySlot(8).click();
    await holidayPage.locator("#bulk-open").click();
    await holidayPage.locator("#bulk-form [name=repeat]").selectOption("business");
    assert.match(await holidayPage.locator("#bulk-repeat-help").innerText(),/Primeiro plantão previsto: dia 02/);
    await holidayPage.locator("#bulk-form [type=submit]").click();
    for (const [day,code] of [[1,"H"],[2,"D"],[6,""],[8,"FE"],[25,"H"]]) {
      assert.equal(await holidaySlot(day).innerText(),code);
    }
    await holidayPage.locator("#bulk-open").click();
    await holidayPage.locator("#bulk-form [name=person]").selectOption("1");
    await holidayPage.locator("#bulk-form [name=repeat]").selectOption("odd");
    await holidayPage.locator("#bulk-form [type=submit]").click();
    for (const [day,code] of [[1,"D"],[6,"F"],[8,"F"],[25,"D"]]) {
      assert.equal(await holidaySlot(day,1).innerText(),code);
    }
    await holidayPage.locator("#scope-menu-toggle").click();
    await holidayPage.locator("#holiday-open").click();
    await holidayPage.getByRole("button",{name:"Remover feriado Data local de domingo"}).click();
    assert.doesNotMatch(await holidayPage.locator("#holiday-list").innerText(),/Data local de domingo/);
    await holidayPage.locator("#holiday-dialog [data-close]").click();
    await holidayPage.locator("#undo").click();
    assert.match(await holidayPage.locator("#holiday-summary").innerText(),/Data local de domingo/);
    await holidayPage.locator("#scope-menu-toggle").click();
    await holidayPage.locator("#prepare-next").click();
    assert.match(await holidayPage.locator("#holiday-summary").innerText(),/01 Confraternização Universal/);
    assert.doesNotMatch(await holidayPage.locator("#holiday-summary").innerText(),/Feriado local teste|Feriado da cidade teste/);
    await holidayPage.setViewportSize({width:320,height:900});
    await holidayPage.locator("#scope-menu-toggle").click();
    await holidayPage.locator("#new-sector").click();
    await holidayPage.getByLabel("Nome do setor").fill("Unidade de internação e atendimento de enfermagem do centro de procedimentos");
    await holidayPage.getByRole("button",{name:"Salvar setor"}).click();
    await holidayPage.locator("#add-person").click();
    await holidayPage.getByLabel("Nome completo").fill("Profissional com nome de teste prolongado para conferir o espaço da coluna");
    await holidayPage.getByRole("button",{name:"Salvar profissional"}).click();
    assert.ok(await holidayPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(await holidayPage.locator("#calendar .info-button").evaluate((button) => button.scrollWidth <= button.clientWidth));

    assert.deepEqual(errors,[]);
    assert.deepEqual(external,[]);
    process.stdout.write("OK: navegação por semanas, teclado, layout em quatro larguras e regressão de cadastro, plantões, importação, feriados e PDF.\n");
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
