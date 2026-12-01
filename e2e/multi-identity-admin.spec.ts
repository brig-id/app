import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { finishOnboarding, signUp, waitForIdentities } from "./account";
import { registerApplication } from "./application";
import { administratorLink, seedling } from "./server";
import {
  addVirtualAuthenticator,
  skipIfNoVirtualAuthenticator,
} from "./webauthn";

// The administration of multi-identity services: which may see several
// identities of a person together, how the project's lists are followed,
// and the decision about each service. Choosing a mode reads the project's
// lists at once; whether that reading succeeds does not matter here.

test.beforeEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 4000));
});

// Another suite must find the server as it expects it.
test.afterAll(() => {
  seedling("multi-identity", "off", "--lists", "ignored");
});

test("an administrator says which multi-identity services may, and decides about one", async ({
  page,
  context,
  browserName,
}) => {
  skipIfNoVirtualAuthenticator(browserName);
  await addVirtualAuthenticator(context, page);
  // A name of its own: a retry registers the application again.
  const name = `Chats for the admin ${Date.now()}`;
  const clientId = registerApplication(name);

  await signUp(page);
  await finishOnboarding(page);
  await waitForIdentities(page, 3);
  await page.goto(administratorLink());
  await expect(async () => {
    const button = page.getByRole("button", { name: "Become an administrator" });
    if (await button.isVisible()) await button.click({ timeout: 2000 });
    await expect(
      page.getByText("Your account now administers this server."),
    ).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 40_000, intervals: [3500] });

  await page.goto("/admin/multi-identity/");
  await expect(
    page.getByRole("heading", { name: "Multi-identity services", level: 1 }),
  ).toBeVisible();
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(violations.map((v) => `${v.id} ${v.help}`)).toEqual([]);

  // The policy, then a decision about one service, then forgotten.
  await expect(async () => {
    await page.getByRole("radio", { name: /The ones approved/ }).check({ timeout: 2000 });
    await expect(page.getByText("Saved.")).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 40_000, intervals: [3500] });
  // Typed again at each try: typed before the page listens, the address
  // would not reach it and the button would stay disabled.
  const field = page.getByRole("textbox", { name: "client_id of the service" });
  await expect(async () => {
    await field.fill("");
    await field.pressSequentially(clientId, { delay: 0 });
    await page.getByRole("button", { name: "Approve", exact: true }).click({ timeout: 2000 });
    await expect(page.getByText("Approved.")).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 40_000, intervals: [3500] });
  const approved = page.locator("section", { hasText: "Your decisions" });
  await expect(approved).toContainText(clientId);
  expect(seedling("multi-identity")).toContain("approved");

  await expect(async () => {
    await page
      .getByRole("button", { name: `Forget ${clientId}` })
      .click({ timeout: 2000 });
    await expect(page.getByText("Forgotten.")).toBeVisible({ timeout: 3000 });
  }).toPass({ timeout: 40_000, intervals: [3500] });

  // The project's lists: how they are followed.
  await expect(async () => {
    await page.getByRole("radio", { name: /As suggestions/ }).check({ timeout: 2000 });
    await expect(page.getByRole("radio", { name: /As suggestions/ })).toBeChecked({
      timeout: 3000,
    });
  }).toPass({ timeout: 40_000, intervals: [3500] });
  expect(seedling("multi-identity")).toContain("lists: suggestions");

  // A registered application becomes a multi-identity service.
  await page.goto("/admin/applications/");
  const row = page.locator(`[data-application="${name}"]`);
  const box = row.getByRole("checkbox", { name: /A multi-identity service/ });
  await expect(box).not.toBeChecked();
  await expect(async () => {
    await box.check({ timeout: 2000 });
    await expect(box).toBeChecked({ timeout: 3000 });
  }).toPass({ timeout: 40_000, intervals: [3500] });
});
