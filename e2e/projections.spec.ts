import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import {
  clickUntil,
  finishOnboarding,
  signUp,
  waitForIdentities,
} from "./account";
import {
  answerReturnAddress,
  ask,
  continueAndReadToken,
  registerApplication,
  seedlingClient,
} from "./application";
import { seedling } from "./server";
import {
  addVirtualAuthenticator,
  skipIfNoVirtualAuthenticator,
} from "./webauthn";

// A multi-identity service (spec `model.md` §4–§5): the person ticks the
// identities it may see together, it receives them in one token, and the
// person changes what it sees from the account, for that service only.

/** WCAG 2.2 AA, as the accessibility suite holds every other page. */
async function expectNoViolation(page: Page, what: string) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
    .analyze();
  expect(
    violations.map((v) => `${what}: ${v.id} ${v.help} ${v.nodes.map((n) => n.target.join(" "))}`),
  ).toEqual([]);
}

test.beforeEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 4000));
});

test("a multi-identity service sees the identities ticked, as the person shapes them", async ({
  page,
  context,
  request,
  browserName,
}) => {
  skipIfNoVirtualAuthenticator(browserName);
  await addVirtualAuthenticator(context, page);
  await answerReturnAddress(page);

  // The operator allows such services, and registers one.
  seedling("multi-identity", "all");
  const clientId = registerApplication("Chats");
  seedlingClient("multi-identity", clientId, "on");

  await signUp(page);
  await finishOnboarding(page);
  await waitForIdentities(page, 3);

  // -- the linking page: tick, nothing ticked for the person ------------------
  await ask(page, clientId, "openid");
  const boxes = page.getByRole("checkbox");
  await expect(boxes).toHaveCount(3);
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(0);
  await expectNoViolation(page, "the linking page, several identities");
  await page.getByRole("checkbox", { name: "Personal" }).check();
  await page.getByRole("checkbox", { name: "Work" }).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText(/will know that .* are the same person/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue with 2 identities" }),
  ).toBeVisible();
  await expectNoViolation(page, "what each identity gives");
  let claims = await continueAndReadToken(page, request, clientId);
  let listed = claims.brigid_identities as Array<Record<string, string>>;
  expect(listed.map((i) => i.name)).toEqual(["Personal", "Work"]);
  expect(listed.every((i) => i.sub && i.icon && i.color)).toBe(true);
  const sub = claims.sub;

  // -- the account: the service is listed, and changed for itself only -------
  await page.goto("/identities/");
  const section = page.getByRole("region", { name: "Multi-identity services" });
  await expect(section).toContainText("Chats");
  await expect(section).toContainText("Sees 2 identities");
  await expectNoViolation(page, "the identities, with a service");
  await section.getByRole("link", { name: /Edit/ }).click();
  await expect(page.getByRole("heading", { name: "Chats", level: 1 })).toBeVisible();

  // Public joins; Personal gets a name of its own there.
  await expectNoViolation(page, "the page of a service");
  await page.getByRole("switch", { name: "Show Public" }).click();
  await expect(page.getByText("Chats will know that Public is you too.")).toBeVisible();
  await page.getByRole("button", { name: "Personalise (Personal)" }).click();
  await page.locator(".look-editor").getByRole("textbox", { name: "Name" }).fill("Home");
  await expect(page.locator(".look-name")).toHaveText("Home");
  await expectNoViolation(page, "an identity personalised for a service");
  await page.getByRole("button", { name: "Done" }).click();
  await clickUntil(page, page.getByRole("button", { name: "Save" }), async () => {
    await expect(page.getByText("Saved.")).toBeVisible({ timeout: 3000 });
  });

  // The next sign-in shows them ticked, and the token says so.
  await ask(page, clientId, "openid");
  await expect(page.getByRole("checkbox", { checked: true })).toHaveCount(3);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  claims = await continueAndReadToken(page, request, clientId);
  listed = claims.brigid_identities as Array<Record<string, string>>;
  const names = listed.map((i) => i.name);
  expect(names).toHaveLength(3);
  expect(names).toEqual(expect.arrayContaining(["Home", "Public", "Work"]));
  expect(claims.sub).toBe(sub);

  // -- withdrawn: the service sees nothing any more -------------------------------
  await page.goto("/identities/");
  await page
    .getByRole("region", { name: "Multi-identity services" })
    .getByRole("link", { name: /Edit/ })
    .click();
  await page.getByRole("button", { name: "Stop associating Chats" }).click();
  await clickUntil(page, page.getByRole("button", { name: "Yes, stop" }), async () => {
    await expect(page).toHaveURL(/\/identities\/$/, { timeout: 3000 });
  });
  await expect(
    page.getByRole("region", { name: "Multi-identity services" }),
  ).toHaveCount(0);
});
