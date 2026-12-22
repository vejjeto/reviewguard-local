import { type DatabaseContext, getDbContext } from "./index";
import { businesses, feedbackEntries, reviewCampaigns } from "./schema";

function daysAgoIso(daysAgo: number, hourOffset = 14): string {
  const d = new Date();
  d.setUTCHours(hourOffset, 15, 0, 0);
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString();
}

export async function seedDatabase(
  ctx: DatabaseContext = getDbContext(),
): Promise<{ seeded: boolean; businesses: number; feedback: number }> {
  const existing = ctx.sqlite
    .prepare("SELECT COUNT(*) as count FROM businesses")
    .get() as { count: number } | undefined;

  if (existing && existing.count > 0) {
    const fbCount = ctx.sqlite
      .prepare("SELECT COUNT(*) as count FROM feedback_entries")
      .get() as { count: number } | undefined;
    return {
      seeded: false,
      businesses: existing.count,
      feedback: fbCount?.count ?? 0,
    };
  }

  const nowIso = daysAgoIso(14, 9);

  const seedBusinesses = [
    {
      id: "biz_cafe_bruma",
      slug: "cafe-bruma",
      name: "Café Bruma Specialty",
      category: "Cafetería & Tostaduría",
      accentColor: "#10b981",
      googleReviewUrl:
        "https://search.google.com/local/writereview?placeid=ChIJ_CafeBrumaDemo001",
      whatsappNumber: "+525512345678",
      createdAt: nowIso,
    },
    {
      id: "biz_clinica_sonrisa",
      slug: "clinica-sonrisa",
      name: "Clínica Dental Sonrisa",
      category: "Salud & Odontología",
      accentColor: "#6366f1",
      googleReviewUrl:
        "https://search.google.com/local/writereview?placeid=ChIJ_ClinicaSonrisaDemo002",
      whatsappNumber: "+525587654321",
      createdAt: nowIso,
    },
  ];

  await ctx.db.insert(businesses).values(seedBusinesses);

  // 18 realistic ratings across 14 days:
  // - 13 Google redirects (5★ and 4★)
  // - 3 open private tickets (1–3★) for immediate triage in inbox
  // - 2 resolved private tickets (2–3★) with resolution notes
  const seedFeedback = [
    // Café Bruma (11 entries: 8 google_redirect, 2 open tickets, 1 resolved ticket)
    {
      id: "fb_01",
      businessId: "biz_cafe_bruma",
      rating: 5,
      customerName: "Valeria Mendoza",
      customerContact: null,
      comment:
        "El flat white con grano de Oaxaca estuvo increíble y el WiFi vuela.",
      channel: "qr",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(13, 10),
    },
    {
      id: "fb_02",
      businessId: "biz_cafe_bruma",
      rating: 5,
      customerName: "Andrés Cordero",
      customerContact: null,
      comment: "Excelente barra de métodos artesanales. Atención súper cálida.",
      channel: "whatsapp",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(12, 16),
    },
    {
      id: "fb_03",
      businessId: "biz_cafe_bruma",
      rating: 4,
      customerName: "Sofía Herrera",
      customerContact: null,
      comment:
        "Muy rico el pan de cardamomo, aunque en hora pico cuesta encontrar mesa.",
      channel: "qr",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(11, 11),
    },
    {
      id: "fb_04",
      businessId: "biz_cafe_bruma",
      rating: 2,
      customerName: "Ricardo Ponce",
      customerContact: "+52 55 4011 8822",
      comment: "Mi cold brew llegó tibio y tardaron 18 minutos en entregarlo.",
      channel: "qr",
      routeOutcome: "private_ticket",
      ticketStatus: "resolved",
      resolutionNote:
        "Contactamos por WhatsApp, ofrecimos disculpa y enviamos cortesía de 2 bebidas + cambio de filtro en barra fría.",
      resolvedAt: daysAgoIso(9, 17),
      createdAt: daysAgoIso(10, 15),
    },
    {
      id: "fb_05",
      businessId: "biz_cafe_bruma",
      rating: 5,
      customerName: "Camila Ortiz",
      customerContact: null,
      comment: "El mejor matcha ceremonial del barrio, presentación impecable.",
      channel: "qr",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(9, 12),
    },
    {
      id: "fb_06",
      businessId: "biz_cafe_bruma",
      rating: 5,
      customerName: "Mateo Delgado",
      customerContact: null,
      comment:
        "Compré bolsa de 250g recién tostada y me la molieron al punto exacto.",
      channel: "link",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(7, 18),
    },
    {
      id: "fb_07",
      businessId: "biz_cafe_bruma",
      rating: 4,
      customerName: "Lucía Navarro",
      customerContact: null,
      comment:
        "Ambiente ideal para trabajar 2 horas en la mañana. Gran música.",
      channel: "qr",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(5, 10),
    },
    {
      id: "fb_08",
      businessId: "biz_cafe_bruma",
      rating: 3,
      customerName: "Fernando Salas",
      customerContact: "fernando.salas@example.com",
      comment:
        "Pedí leche de avena por intolerancia y me sirvieron entera por error.",
      channel: "qr",
      routeOutcome: "private_ticket",
      ticketStatus: "open",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(3, 14),
    },
    {
      id: "fb_09",
      businessId: "biz_cafe_bruma",
      rating: 5,
      customerName: "Elena Vázquez",
      customerContact: null,
      comment:
        "Latte art hermoso y baristas que explican cada origen con paciencia.",
      channel: "whatsapp",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(2, 13),
    },
    {
      id: "fb_10",
      businessId: "biz_cafe_bruma",
      rating: 1,
      customerName: "Diego Morales",
      customerContact: "+52 55 7721 9045",
      comment:
        "El croissant de almendra estaba seco y nadie revisó mi mesa al pedir servilletas.",
      channel: "qr",
      routeOutcome: "private_ticket",
      ticketStatus: "open",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(1, 16),
    },
    {
      id: "fb_11",
      businessId: "biz_cafe_bruma",
      rating: 5,
      customerName: "Paula Ríos",
      customerContact: null,
      comment: "Volvería diario. El espresso tonic con romero es otro nivel.",
      channel: "qr",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(0, 11),
    },

    // Clínica Dental Sonrisa (7 entries: 5 google_redirect, 1 open ticket, 1 resolved ticket)
    {
      id: "fb_12",
      businessId: "biz_clinica_sonrisa",
      rating: 5,
      customerName: "Jorge Domínguez",
      customerContact: null,
      comment:
        "Limpieza sin nada de dolor y explicación clara con radiografía digital.",
      channel: "whatsapp",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(12, 11),
    },
    {
      id: "fb_13",
      businessId: "biz_clinica_sonrisa",
      rating: 5,
      customerName: "Mariana Ibáñez",
      customerContact: null,
      comment: "Mi hija perdió el miedo al dentista gracias a la Dra. Serrano.",
      channel: "qr",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(8, 17),
    },
    {
      id: "fb_14",
      businessId: "biz_clinica_sonrisa",
      rating: 3,
      customerName: "Héctor Jiménez",
      customerContact: "+52 55 3104 6621",
      comment:
        "La atención clínica excelente, pero el presupuesto tardó 2 días en llegar por correo.",
      channel: "whatsapp",
      routeOutcome: "private_ticket",
      ticketStatus: "resolved",
      resolutionNote:
        "Enviamos presupuesto detallado en PDF con plan a 6 meses y ajustamos SLA de recepción a 2 horas.",
      resolvedAt: daysAgoIso(6, 12),
      createdAt: daysAgoIso(6, 10),
    },
    {
      id: "fb_15",
      businessId: "biz_clinica_sonrisa",
      rating: 4,
      customerName: "Gabriela Paredes",
      customerContact: null,
      comment: "Consultorio impecable y puntualidad en la cita de ortodoncia.",
      channel: "link",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(4, 15),
    },
    {
      id: "fb_16",
      businessId: "biz_clinica_sonrisa",
      rating: 2,
      customerName: "Carlos Aguirre",
      customerContact: "+52 55 9182 4401",
      comment:
        "Me reagendaron la cita de blanqueamiento con solo 2 horas de aviso.",
      channel: "whatsapp",
      routeOutcome: "private_ticket",
      ticketStatus: "open",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(2, 9),
    },
    {
      id: "fb_17",
      businessId: "biz_clinica_sonrisa",
      rating: 5,
      customerName: "Andrea Beltrán",
      customerContact: null,
      comment:
        "Excelente seguimiento post-extracción por WhatsApp. 100% recomendados.",
      channel: "whatsapp",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(1, 13),
    },
    {
      id: "fb_18",
      businessId: "biz_clinica_sonrisa",
      rating: 5,
      customerName: "Roberto Castañeda",
      customerContact: null,
      comment: "Tecnología de escaneo 3D rapidísima y trato súper humano.",
      channel: "qr",
      routeOutcome: "google_redirect",
      ticketStatus: "none",
      resolutionNote: null,
      resolvedAt: null,
      createdAt: daysAgoIso(0, 10),
    },
  ];

  await ctx.db.insert(feedbackEntries).values(seedFeedback);

  const seedCampaigns = [
    {
      id: "cmp_01",
      businessId: "biz_cafe_bruma",
      customerName: "Elena Vázquez",
      customerPhone: "+525511223344",
      channel: "whatsapp",
      sentAt: daysAgoIso(2, 12),
    },
    {
      id: "cmp_02",
      businessId: "biz_cafe_bruma",
      customerName: "Andrés Cordero",
      customerPhone: "+525599887766",
      channel: "whatsapp",
      sentAt: daysAgoIso(12, 15),
    },
    {
      id: "cmp_03",
      businessId: "biz_clinica_sonrisa",
      customerName: "Andrea Beltrán",
      customerPhone: "+525544556677",
      channel: "whatsapp",
      sentAt: daysAgoIso(1, 12),
    },
  ];

  await ctx.db.insert(reviewCampaigns).values(seedCampaigns);

  return {
    seeded: true,
    businesses: seedBusinesses.length,
    feedback: seedFeedback.length,
  };
}

const isCli =
  typeof process !== "undefined" &&
  Boolean(process.argv[1]?.endsWith("seed.ts"));

if (isCli) {
  seedDatabase()
    .then((res) => {
      console.info(
        `[reviewguard-local] db:seed complete (seeded=${res.seeded}, businesses=${res.businesses}, feedback=${res.feedback})`,
      );
    })
    .catch((err) => {
      console.error("[reviewguard-local] db:seed failed:", err);
      process.exit(1);
    });
}
