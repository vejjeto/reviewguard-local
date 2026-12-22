import { expect, test } from "@playwright/test";

test.describe("ReviewGuard Local E2E Smoke", () => {
  test("loads interactive /demo dashboard with KPIs, QR poster, and ticket inbox", async ({
    page,
  }) => {
    await page.goto("/demo");
    await expect(page.getByText("ReviewGuard Local")).toBeVisible();
    await expect(page.getByText("Score NPS")).toBeVisible();
    await expect(page.getByText("Bandeja de Resolución Privada")).toBeVisible();
    await expect(
      page.getByText("Póster QR Imprimible para Mostrador"),
    ).toBeVisible();

    // Verify QR image renders
    const qrImg = page.locator('img[alt^="QR Poster"]');
    await expect(qrImg).toBeVisible();

    // Generate a WhatsApp campaign link
    await page.getByPlaceholder("Ana Torres").fill("Sofía Demo");
    await page.getByPlaceholder("+525512345678").fill("+525511223344");
    await page
      .getByRole("button", { name: /Generar enlace WhatsApp/i })
      .click();
    await expect(
      page.getByRole("link", { name: /Abrir WhatsApp/i }),
    ).toBeVisible();
  });

  test("public rating flow /r/cafe-bruma routes 5★ to Google CTA and 2★ to private ticket", async ({
    page,
  }) => {
    await page.goto("/r/cafe-bruma");
    await expect(page.getByText("Café Bruma Specialty")).toBeVisible();

    // Click 5★ => shows Google Maps Review CTA + copyable review prompt
    await page.getByRole("button", { name: "5 estrellas" }).click();
    await expect(
      page.getByRole("link", { name: /Publicar reseña en Google Maps/i }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Copiar sugerencia/i }),
    ).toBeVisible();

    // Switch to 2★ => opens private resolution form and submits to POST /api/feedback
    await page.getByRole("button", { name: "2 estrellas" }).click();
    await page.getByPlaceholder("Ej. Luis Martínez").fill("Cliente E2E");
    await page
      .getByPlaceholder("Cuéntanos brevemente qué sucedió...")
      .fill("Prueba E2E de bandeja de resolución privada.");
    await page
      .getByRole("button", { name: /Enviar mensaje privado a gerencia/i })
      .click();

    await expect(
      page.getByText(/¡Gracias por avisarnos directamente!/i),
    ).toBeVisible();
  });
});
