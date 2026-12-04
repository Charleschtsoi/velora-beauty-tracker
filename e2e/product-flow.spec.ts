import { expect, test } from '@playwright/test';

async function dismissWelcomeCarousel(page: import('@playwright/test').Page) {
  for (let i = 0; i < 6; i++) {
    const getStarted = page.getByText('Get started', { exact: true });
    const next = page.getByText('Next', { exact: true });
    if (await getStarted.isVisible().catch(() => false)) {
      await getStarted.click();
      return;
    }
    if (await next.isVisible().catch(() => false)) {
      await next.click();
      await page.waitForTimeout(250);
      continue;
    }
    break;
  }
}

test('completes 1-click sample AI review, validation guard, save, and product detail flow', async ({ page }) => {
  const dialogs: string[] = [];
  page.on('dialog', async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.accept();
  });

  await page.goto('/', { waitUntil: 'networkidle' });
  await dismissWelcomeCarousel(page);

  // Navigate to Scan screen from Home
  const scanCta = page.getByTestId('first-run-scan').or(page.getByText('Scan product'));
  await expect(scanCta.first()).toBeVisible({ timeout: 15_000 });
  await scanCta.first().click();

  // Trigger 1-click offline AI review sample
  const sampleAiBtn = page.getByTestId('dev-fixture-review-link');
  await expect(sampleAiBtn).toBeVisible({ timeout: 10_000 });
  await sampleAiBtn.click();

  // Review summary banner should highlight uncertain prefilled fields + missing expiration
  const reviewSummary = page.getByTestId('review-summary');
  await expect(reviewSummary).toBeVisible({ timeout: 10_000 });
  await expect(reviewSummary).toContainText(/verify/i);
  await expect(reviewSummary).toContainText(/Expiration date/i);

  // Attempting to save without expiration date triggers validation
  await page.getByTestId('save-button').click();
  await expect(page.getByText('Expiration date is required')).toBeVisible({ timeout: 5_000 });

  // Fill expiration date and save
  const expiryInput = page.getByTestId('expiration-date-picker').locator('input[type="date"]');
  await expiryInput.fill('2028-09-15');
  await page.getByTestId('save-button').click();

  // Product Detail should display the saved product and SAFE status
  await expect(page.getByText('Hydrating Serum')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('SAFE')).toBeVisible({ timeout: 10_000 });
});
