import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

test('전시 모드는 모든 대상을 한 화면에 띄우고 골라 볼 수 있다', async ({ page }) => {
  await page.goto('/exhibit');
  await expect(page.getByText('전시 모드')).toBeVisible();
  await expect(page.getByText('대상 3 / 3 · 15초마다 자동 갱신', { exact: false })).toBeVisible();
  for (const name of ['어머니', '지우', '보리']) {
    await expect(page.getByRole('button', { name: new RegExp(`^${name},`) })).toBeVisible();
  }

  // 보리를 숨기면 카드가 빠지고, 새로고침해도 유지된다
  await page.getByRole('checkbox', { name: '보리 보기' }).click();
  await expect(page.getByRole('button', { name: /^보리,/ })).toBeHidden();
  await expect(page.getByText('대상 2 / 3', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText('대상 2 / 3', { exact: false })).toBeVisible();

  await page.getByRole('button', { name: '전체 보기' }).click();
  await expect(page.getByRole('button', { name: /^보리,/ })).toBeVisible();

  // 카드를 누르면 그 대상의 대시보드로 간다
  await page.getByRole('button', { name: /^지우,/ }).click();
  await expect(page).toHaveURL(/\/home\/board$/);
  await expect(page.getByText('지금 놀이방에 계세요')).toBeVisible();
});

test('대상이 있어도 대상 수정에서 초대 코드로 참여하거나 전시 모드로 간다', async ({ page }) => {
  await page.goto('/home/subjects');
  await page.getByRole('button', { name: '초대 코드로 참여' }).click();
  await expect(page).toHaveURL(/\/home\/join$/);
  await page.goto('/home/subjects');
  await page.getByRole('button', { name: '전시 모드로 보기' }).click();
  await expect(page).toHaveURL(/\/exhibit$/);
});
