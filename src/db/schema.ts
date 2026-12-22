import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const businesses = sqliteTable("businesses", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull(),
  accentColor: text("accent_color").notNull().default("#10b981"),
  googleReviewUrl: text("google_review_url").notNull(),
  whatsappNumber: text("whatsapp_number").notNull(),
  createdAt: text("created_at").notNull(),
});

export const feedbackEntries = sqliteTable("feedback_entries", {
  id: text("id").primaryKey(),
  businessId: text("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  rating: integer("rating").notNull(),
  customerName: text("customer_name").notNull(),
  customerContact: text("customer_contact"),
  comment: text("comment").notNull().default(""),
  channel: text("channel").notNull().default("qr"),
  routeOutcome: text("route_outcome").notNull(),
  ticketStatus: text("ticket_status").notNull().default("none"),
  resolutionNote: text("resolution_note"),
  resolvedAt: text("resolved_at"),
  createdAt: text("created_at").notNull(),
});

export const reviewCampaigns = sqliteTable("review_campaigns", {
  id: text("id").primaryKey(),
  businessId: text("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  customerName: text("customer_name").notNull(),
  customerPhone: text("customer_phone").notNull(),
  channel: text("channel").notNull().default("whatsapp"),
  sentAt: text("sent_at").notNull(),
});

export type Business = typeof businesses.$inferSelect;
export type NewBusiness = typeof businesses.$inferInsert;
export type FeedbackEntry = typeof feedbackEntries.$inferSelect;
export type NewFeedbackEntry = typeof feedbackEntries.$inferInsert;
export type ReviewCampaign = typeof reviewCampaigns.$inferSelect;
export type NewReviewCampaign = typeof reviewCampaigns.$inferInsert;
