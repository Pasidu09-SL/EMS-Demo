const { chromium } = require('playwright');
const server = require('./preview.cjs');
server.listen(0, '127.0.0.1', async () => {
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch();
    const failures = [];
    for (const role of ['Administrator', 'Exam Staff', 'Demo Lecturer', 'Demo Student']) {
      const p = await browser.newPage();
      p.setDefaultTimeout(30000);
      p.on('pageerror', (e) => {
        console.error(role, p.url(), e.message);
        failures.push([role, p.url(), e.message]);
      });
      p.on('request', (request) => {
        if (/^https?:/.test(request.url()) && !request.url().startsWith(origin + '/'))
          failures.push([role, 'external', request.url()]);
      });
      await p.goto(origin + '/login/');
      await p.getByRole('button', { name: role, exact: true }).click();
      await p.locator('button[type=submit]').click();
      await p.waitForURL('**/dashboard/');
      await p.waitForSelector('a[href*="/dashboard"]');
      const links = await p
        .locator('a')
        .evaluateAll((nodes) => Array.from(new Set(nodes.map((a) => a.pathname))));
      console.log(role, links.join(' '));
      if (links.length < 3) failures.push([role, 'missing links']);
      for (const link of new Set([...links, '/profile/'])) {
        if (link === '/' || link.includes('login')) continue;
        console.log('Opening', role, link);
        await p.goto(origin + link, { timeout: 60000 });
        await p
          .waitForFunction(
            () =>
              document.body.innerText.length > 80 && !/loading\s*$/i.test(document.body.innerText),
            null,
            { timeout: 20000 },
          )
          .catch(async () => {
            console.log('Retry', role, link, (await p.locator('body').innerText()).slice(-100));
            await p.reload();
            await p.waitForFunction(
              () =>
                document.body.innerText.length > 80 &&
                !/loading\s*$/i.test(document.body.innerText),
            );
          });
        await p.waitForTimeout(150);
        if (link === '/marks/' && role === 'Demo Lecturer') {
          await p.locator('select').filter({ hasText: 'Choose Course Subject' }).selectOption('1');
          await p.getByText('ICT1004', { exact: false }).first().waitFor({ state: 'attached' });
        }
        if (link === '/students/' && role === 'Exam Staff') {
          await p.getByText('View Full Record').first().click();
          await p.waitForTimeout(300);
        }
        if (link === '/marks/' && role === 'Exam Staff') {
          await p.getByText('Review Marksheet', { exact: false }).first().click();
          await p.waitForTimeout(300);
        }
        if (link === '/exams/' && role === 'Administrator') {
          await p.getByText('Results Publishing Workflow Tracker').first().click();
          await p.waitForTimeout(300);
        }
        if (link === '/registration/' && role === 'Demo Student') {
          await p.getByText('Confirm Registration').first().click();
          await p.waitForTimeout(400);
          await p.reload();
          await p.waitForFunction(() =>
            JSON.parse(localStorage.getItem('ems.demo.v1')).registrations.some(
              (r) => r.student_id === 4 && r.course_id === 5,
            ),
          );
          await p.getByText('Applied Statistics').first().waitFor();
        }
        const t = await p.locator('body').innerText();
        console.log(role, link, t.replace(/\s+/g, ' ').slice(-95));
        if (t.length < 60 || /Application error|Failed to load|Something went wrong|404:/.test(t))
          failures.push([role, link, t.slice(-100)]);
      }
      await p.close();
    }
    if (failures.length) throw Error(JSON.stringify(failures));
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    server.close();
  }
});
