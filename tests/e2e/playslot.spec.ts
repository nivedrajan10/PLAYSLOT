import { test, expect } from "@playwright/test";

test.describe("PlaySlot End-to-End Flows & RBAC", () => {
  test("RBAC prevents players from reaching Admin or Super Admin portals", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.fill("#email", "arjun@playslot.in");
    await page.fill("#password", "Player@123");
    await page.click('button[type="submit"]');
    await page.waitForURL("/");

    await page.goto("/admin/dashboard");
    await expect(page).toHaveURL(/\/forbidden/);

    await page.goto("/super-admin/dashboard");
    await expect(page).toHaveURL(/\/forbidden/);
  });

  test("Player discovers venue, locks slot, pays via test gateway, and receives QR pass", async ({
    page,
  }) => {
    await page.goto("/login");
    await page.fill("#email", "priya@playslot.in");
    await page.fill("#password", "Player@123");
    await page.click('button[type="submit"]');
    await page.waitForURL("/");

    await page.goto("/explore?city=Bengaluru");
    await expect(page.getByText("Apex Turf Arena Indiranagar")).toBeVisible();
    await page.click("text=Apex Turf Arena Indiranagar");
    await page.waitForURL(/\/venues\/apex-turf-arena-indiranagar/);

    // Pick tomorrow's date chip (index 2 on date ribbon) so future slots are available
    const tomorrowBtn = page.locator("button:has-text('₹')").first();
    await expect(tomorrowBtn).toBeVisible({ timeout: 10000 });
    await tomorrowBtn.click();

    const lockBtn = page.locator("button:has-text('Lock 1 Slot')");
    await expect(lockBtn).toBeEnabled();
    await lockBtn.click();

    await page.waitForURL(/\/book\//);
    await expect(page.getByText("Slots Exclusively Held for You")).toBeVisible();

    // Apply coupon PLAY20
    await page.fill('input[placeholder*="PLAY20"]', "PLAY20");
    await page.click("button:has-text('Apply')");

    // Open Mock Razorpay Gateway & simulate success
    await page.click("button:has-text('Pay ₹')");
    await expect(page.getByText("Complete Test Payment")).toBeVisible();
    await page.click("button:has-text('Simulate Payment Success')");

    await expect(page.getByText("Booking Confirmed!")).toBeVisible({ timeout: 10000 });
    await expect(page.locator('img[alt="Booking Entry QR Code"]')).toBeVisible();
  });

  test("Venue Admin logs in and views charts & venues", async ({ page }) => {
    await page.goto("/admin/login");
    await page.fill("#email", "admin1@playslot.in");
    await page.fill("#password", "VenueAdmin@123");
    await page.click('button[type="submit"]');
    await page.waitForURL("/admin/dashboard");

    await expect(page.getByText("Venue Partner Overview")).toBeVisible();
    await page.goto("/admin/venues");
    await expect(page.getByText("Apex Turf Arena Indiranagar")).toBeVisible();
  });

  test("Super Admin logs in and views approvals & dynamic sports catalog", async ({
    page,
  }) => {
    await page.goto("/super-admin/login");
    await page.fill("#email", "superadmin@playslot.in");
    await page.fill("#password", "SuperAdmin@123");
    await page.click('button[type="submit"]');
    await page.waitForURL("/super-admin/dashboard");

    await expect(page.getByText("Platform Governance Console")).toBeVisible();
    await page.goto("/super-admin/sports");
    await expect(page.getByText("Football")).toBeVisible();
    await expect(page.getByText("Swimming")).toBeVisible();
  });
});
