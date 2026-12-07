import { test, expect, type Page } from "@playwright/test";
import { signInTestAdministrator, resumeTestSession } from "./session";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: '{"error":"Isolated browser test"}',
    }),
  );
  await page.route(/^https:\/\//, (route) => route.abort());
});
async function resumeAfterReload(page: Page) {
  const orbit = page.getByRole("button", { name: "Open Orbit", exact: true });
  const resume = page.getByRole("button", { name: /^Resume as / });
  const signIn = page.getByRole("button", {
    name: "Sign In with MAID",
    exact: true,
  });
  await expect(orbit.or(resume).or(signIn).first()).toBeVisible();
  if (!(await orbit.isVisible())) await resumeTestSession(page);
}
async function openAgency(page: Page) {
  await page.goto("/");
  await signInTestAdministrator(page);
  await page.getByRole("button", { name: "Open Orbit", exact: true }).click();
  await page.getByRole("button", { name: "Select DGAOS", exact: true }).click();
  await page.locator(".drawer-launch").click();
  await page
    .getByRole("button", { name: "UNLOCK DGA COMMAND SHELL", exact: true })
    .click();
  const outer = page.locator(".os-window[data-app=dgaos]");
  await outer.getByRole("button", { name: "Maximize", exact: true }).click();
  return outer;
}
async function launch(page: Page, id: string) {
  const title: { [key: string]: string } = {
    comms: "Secure Communications & Radio",
    cases: "Cases (0)",
    assignments: "Assignments & Work Management",
  };
  if (id === "cases") await page.locator('button[title^="Cases ("]').click();
  else await page.locator(`button[title="${title[id]}"]`).click();
  return page.locator(`[data-window-app="${id}"]`);
}

test('maximized DGAOS removes redundant global bars and keeps top titlebar window controls',async({page})=>{
  const outer=await openAgency(page);
  const titlebar=outer.locator(':scope > .os-window__titlebar');
  await expect(titlebar).toBeVisible();
  await expect(outer.locator('.dga-shell > header')).toHaveCount(0);
  await expect(titlebar.getByRole('button',{name:'Restore window',exact:true})).toBeVisible();
  await titlebar.getByRole('button',{name:'Restore window',exact:true}).click();
  await expect(outer).toHaveAttribute('data-maximized','false');
  await titlebar.getByRole('button',{name:'Maximize',exact:true}).click();
  await expect(outer).toHaveAttribute('data-maximized','true');
  await expect(titlebar).toBeVisible();
  await outer.locator('.dga-agency-tools:not(.dga-window-manager) > summary').click();
  await expect(outer.getByRole('button',{name:'Process Diagnostics',exact:true})).toBeVisible();
  await expect(outer.getByTitle('Global Search (Ctrl+K)',{exact:true})).toBeVisible();
  await outer.locator('.dga-agency-tools:not(.dga-window-manager) > summary').press('Escape');
  await expect(outer.locator('.dga-agency-tools:not(.dga-window-manager)')).not.toHaveAttribute('open','');
  await page.locator('button[title="Cabinet Briefing & Directives"]').click();
  await page.locator('[data-window-app="directives"]').getByRole('button',{name:'Maximize Cabinet Briefing & Directives',exact:true}).click();
  const workspace=page.locator('[data-window-app="directives"]');
  await expect(workspace.locator('[data-dga-titlebar]')).toBeHidden();
  await outer.locator('.dga-window-manager > summary').click();
  await outer.locator('.dga-window-list').getByRole('button',{name:'Restore Cabinet Briefing & Directives',exact:true}).click();
  await expect(workspace.locator('[data-dga-titlebar]')).toBeVisible();
  await workspace.getByRole('button',{name:'Maximize Cabinet Briefing & Directives',exact:true}).click();
  await expect(workspace.locator('[data-dga-titlebar]')).toBeHidden();
  await page.screenshot({path:'../output/previews/dga-unified-chrome.png'});
  await titlebar.getByRole('button',{name:'Minimize',exact:true}).click();
  await page.getByRole('button',{name:'Toggle Agency Command Center',exact:true}).click();
  await expect(outer).toBeVisible();
  await expect(titlebar).toBeVisible();
  await titlebar.getByRole('button',{name:'Close',exact:true}).click();
  await expect(outer).toHaveCount(0);
});

test("Government workspace uses recorded casework and readable full-width layouts", async ({
  page,
}) => {
  await openAgency(page);
  await page.evaluate(async () => {
    const store = await import("/src/dgaos/lib/dga-store.ts" as string);
    const { buildManualIncidentCase } = await import(
      "/src/dgaos/lib/dga-incident.ts" as string
    );
    const c = buildManualIncidentCase(
      {
        title: "Relay access review",
        narrative:
          "Reported access discrepancy. Attribution has not been established.",
      },
      "INC-26-9300",
      "Test investigator",
    );
    c.documents = [
      {
        id: "DOC-GOV",
        title: "Recorded access log",
        content: "The access entry was recorded at 09:40.",
        classification: c.classification,
        author: "Registry Desk",
        date: "2026-12-06",
      },
    ];
    c.tasks = [
      {
        id: "TASK-GOV",
        title: "Corroborate the access record",
        description: "Compare the recorded source with the witness statement.",
        completed: false,
        assignedTo: "Test investigator",
        phase: "Active Investigation",
      },
    ];
    await store.createDGACase(c);
    await store.setActiveDGACase(c.id);
  });
  await page.locator('button[title="Cabinet Briefing & Directives"]').click();
  const win = page.locator('[data-window-app="directives"]');
  await win
    .getByRole("button", {
      name: "Maximize Cabinet Briefing & Directives",
      exact: true,
    })
    .click();
  const government = win.getByRole("region", {
    name: "Government and executive workspace",
  });
  await expect(
    government.getByRole("heading", {
      name: "Relay access review",
      exact: true,
    }),
  ).toBeVisible();
  await expect(government).toContainText(
    "Attribution has not been established.",
  );
  await expect(government).toContainText("No findings have been recorded.");
  await expect(government).not.toContainText("Clandestine Neurotoxin");
  await expect(government).not.toContainText("Phoenix Dawn");
  await expect(government.locator(".dga-government-paper").first()).toHaveCSS(
    "font-size",
    "16px",
  );
  await expect(government.locator(".dga-government-paper p").first()).toHaveCSS(
    "font-size",
    "16px",
  );
  await expect(government.locator("h1")).toHaveCSS(
    "color",
    "rgb(244, 240, 233)",
  );
  await expect
    .poll(() =>
      government
        .locator("h1")
        .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
    )
    .toBeGreaterThanOrEqual(24);
  await page.screenshot({ path: "../output/previews/dga-government-wide.png" });
  await government
    .getByRole("button", { name: "Agency Cables", exact: true })
    .click();
  await expect(
    government.getByRole("heading", { name: "Agency Cables", exact: true }),
  ).toBeVisible();
  await government
    .getByRole("button", { name: "Operational Review", exact: true })
    .click();
  await expect(government).toContainText("1 unfinished tasks");
  await government
    .getByRole("button", { name: "Decision & Handover Log", exact: true })
    .click();
  await expect(government).not.toContainText("CABINET_TRANSCRIPT");
  await government
    .getByRole("button", { name: "Policy Directives", exact: true })
    .click();
  await government
    .getByLabel("Directive title", { exact: true })
    .fill("Recorded coordination request");
  await government
    .getByLabel("Purpose and requested action", { exact: true })
    .fill("Review the duty handover and coordinate source access.");
  await government
    .getByRole("button", { name: "Save proposed directive", exact: true })
    .click();
  await expect(government.getByRole("status")).toContainText("Not saved:");
  await expect(
    government.getByLabel("Directive title", { exact: true }),
  ).toHaveValue("Recorded coordination request");
  await government
    .getByRole("button", { name: "Briefing Book", exact: true })
    .click();
  for (const width of [1024, 720]) {
    await win.evaluate((el, width) => {
      const node = el as HTMLElement;
      node.style.width = `${width}px`;
      node.style.right = "auto";
    }, width);
    await expect
      .poll(() =>
        government.evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
      )
      .toBe(true);
    await page.screenshot({
      path: `../output/previews/dga-government-${width}.png`,
    });
  }
});

test("communications save authored drafts, replies, contacts and archive state across reload", async ({
  page,
}) => {
  await openAgency(page);
  const comms = await launch(page, "comms");
  await comms.getByRole("button", { name: "Builder", exact: true }).click();
  await comms.getByLabel("Cable recipient").fill("Duty Supervisor");
  await comms
    .getByPlaceholder("Subject", { exact: true })
    .fill("Persistent review cable");
  await comms
    .getByPlaceholder("Message", { exact: true })
    .fill("Recorded source details survive the reload.");
  await comms.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(comms.getByText("Draft stored.", { exact: true })).toBeVisible();
  await comms.getByRole("button", { name: "Send", exact: true }).click();
  await expect(
    comms.getByText("Message stored in Sent.", { exact: true }),
  ).toBeVisible();
  await comms.getByRole("button", { name: "Secure Cables" }).click();
  await comms.getByRole("button", { name: /^sent \(/ }).click();
  await comms.getByRole("button", { name: /Persistent review cable/ }).click();
  await expect(comms.locator("article")).toContainText(
    "Recorded source details survive the reload.",
  );
  await comms
    .getByPlaceholder("Reply in this thread")
    .fill("Supervisor receipt is retained.");
  await comms.getByRole("button", { name: "Reply", exact: true }).click();
  await expect(
    comms
      .locator("article")
      .filter({ hasText: "Supervisor receipt is retained." }),
  ).toBeVisible();
  await comms.getByRole("button", { name: "Contacts", exact: true }).click();
  await comms
    .getByPlaceholder("Name", { exact: true })
    .fill("Persistent contact");
  await comms.getByRole("button", { name: /Save contact/ }).click();
  await expect(
    comms.getByText("Contact saved to the shared directory."),
  ).toBeVisible();
  await page.reload();
  await resumeAfterReload(page);
  await page.getByRole("button", { name: "Open Orbit", exact: true }).click();
  await page.getByRole("button", { name: "Select DGAOS", exact: true }).click();
  await page.locator(".drawer-launch").click();
  const unlock = page.getByRole("button", {
    name: "UNLOCK DGA COMMAND SHELL",
    exact: true,
  });
  if (await unlock.isVisible()) await unlock.click();
  const restored = await launch(page, "comms");
  await restored.getByRole("button", { name: "Contacts", exact: true }).click();
  await expect(
    restored.getByRole("button", { name: /Persistent contact/ }),
  ).toBeVisible();
  await restored.getByRole("button", { name: "Secure Cables" }).click();
  await restored.getByRole("button", { name: /^sent \(/ }).click();
  await restored
    .getByRole("button", { name: /Persistent review cable/ })
    .click();
  await expect(
    restored
      .locator("article")
      .filter({ hasText: "Supervisor receipt is retained." }),
  ).toBeVisible();
  await restored
    .locator("article")
    .filter({ hasText: "Recorded source details survive the reload." })
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await restored.getByRole("button", { name: /^archived \(/ }).click();
  await expect(
    restored.getByRole("button", { name: /Persistent review cable/ }),
  ).toBeVisible();
});

test("archive retrieves real documents, search opens exact source and handovers persist", async ({
  page,
}) => {
  await openAgency(page);
  await page.evaluate(async () => {
    const store = await import("/src/dgaos/lib/dga-store.ts" as string);
    const { buildManualIncidentCase } = await import(
      "/src/dgaos/lib/dga-incident.ts" as string
    );
    const c = buildManualIncidentCase(
      { narrative: "Review the recorded source." },
      "INC-26-9100",
      "Test investigator",
    );
    c.classification = "SECRET // NOFORN";
    c.documents = [
      {
        id: "DOC-AUDIT",
        title: "Relay source memorandum",
        content: "Khoor relay source reference.",
        classification: "SECRET // NOFORN",
        author: "Duty Desk",
        date: "2026-12-06",
      },
    ];
    await store.createDGACase(c);
  });
  const cases = await launch(page, "cases");
  await cases
    .getByRole("button", { name: "Classified Archives", exact: true })
    .click();
  await cases
    .getByLabel("Search archives", { exact: true })
    .fill("Relay source memorandum");
  await cases
    .getByRole("button", { name: /document.*Relay source memorandum/ })
    .click();
  await expect(cases.locator("#dga-archive-document")).toContainText(
    "Khoor relay source reference.",
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("DGAOS_WORKSTATION_STATE_V3") || "{}")
            .professionalWork?.retrievals.length,
      ),
    )
    .toBeGreaterThan(0);
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Global DGAOS Search" });
  await search.getByRole("textbox").fill("Relay source memorandum");
  await search.getByRole("button", { name: /Relay source memorandum/ }).click();
  await expect(
    page.getByRole("dialog", { name: "Agency record detail" }),
  ).toContainText("Khoor relay source reference.");
  await page.getByRole("button", { name: "Close record", exact: true }).click();
  for (const width of [720, 1024]) {
    await cases.evaluate((el, width) => {
      const node = el as HTMLElement;
      node.style.width = `${width}px`;
      node.style.right = "auto";
    }, width);
    await expect
      .poll(() =>
        cases
          .locator('[aria-label="Classified archive workspace"]')
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 2),
      )
      .toBe(true);
    await page.screenshot({
      path: `../output/previews/dga-archives-${width}.png`,
    });
  }
  await page.evaluate(async () => {
    const { saveAgencyHandover } = await import(
      "/src/dgaos/lib/dga-store.ts" as string
    );
    saveAgencyHandover("Pending relay source verification and watch relief.");
  });
  await page.reload();
  await resumeAfterReload(page);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem("DGAOS_WORKSTATION_STATE_V3") || "{}")
            .professionalWork?.handovers[0]?.notes,
      ),
    )
    .toBe("Pending relay source verification and watch relief.");
});

test("cipher assessments cite the real exhibit and evidence photos persist through reload", async ({
  page,
}) => {
  await openAgency(page);
  await page.evaluate(async () => {
    const store = await import("/src/dgaos/lib/dga-store.ts" as string);
    const { buildManualIncidentCase } = await import(
      "/src/dgaos/lib/dga-incident.ts" as string
    );
    const c = buildManualIncidentCase(
      { narrative: "Recorded cipher review." },
      "INC-26-9200",
      "Test investigator",
    );
    c.documents = [
      {
        id: "DOC-CIPHER",
        title: "Recorded relay text",
        content: "Khoor, Zruog!",
        classification: c.classification,
        author: "Duty Desk",
        date: "2026-12-06",
      },
    ];
    await store.createDGACase(c);
    await store.setActiveDGACase(c.id);
  });
  await page.locator('button[title="Intelligence Bureau"]').click();
  const intel = page.locator('[data-window-app="intelligence"]');
  await intel
    .getByRole("button", { name: "Cipher workbench", exact: true })
    .click();
  await intel
    .getByLabel("Cipher source record")
    .selectOption({ label: "Recorded relay text" });
  await intel.getByLabel("Cipher rotation").fill("3");
  await expect(intel.locator("pre")).toContainText("Hello, World!");
  await intel
    .getByRole("button", { name: "Use as assessment draft", exact: true })
    .click();
  await intel
    .getByRole("button", { name: "Save case assessment", exact: true })
    .click();
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem("DGAOS_WORKSTATION_STATE_V3") || "{}",
          ).cases.find((c: any) => c.id === "INC-26-9200").findings?.[0]
            ?.supportingRecordIds,
      ),
    )
    .toEqual(["DOC-CIPHER"]);
  const evidence = await page.evaluate(async () => {
    const post = async (body: any) => {
      const r = await fetch("/api/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      return data;
    };
    const evidence = await post({
      action: "create",
      kind: "evidence",
      data: { title: "Documented image exhibit" },
    });
    await post({
      action: "upload-attachment",
      recordId: evidence.id,
      filename: "reference.png",
      mimeType: "image/png",
      data: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
    });
    return evidence.id;
  });
  await page.reload();
  await resumeAfterReload(page);
  await page.getByRole("button", { name: "Open Orbit", exact: true }).click();
  await page.getByRole("button", { name: "Select DGAOS", exact: true }).click();
  await page.locator(".drawer-launch").click();
  await expect
    .poll(() =>
      page.evaluate(async (id) => {
        const r = await fetch(
          `/api/records?action=attachments&recordId=${encodeURIComponent(id)}`,
        );
        return (await r.json())?.[0]?.filename;
      }, evidence),
    )
    .toBe("reference.png");
});
