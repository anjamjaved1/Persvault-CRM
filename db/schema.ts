import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  email: text('email').notNull().unique(),
  phone: text('phone').unique(),
  salt: text('salt').notNull(),
  verifier: text('verifier').notNull(),
  pinSalt: text('pin_salt'),
  pinVerifier: text('pin_verifier'),
  iv: text('iv').notNull(),
  cipher: text('cipher').notNull(),
  revision: integer('revision').notNull().default(0),
});
export const sessions = sqliteTable('sessions', {
  token: text('token').primaryKey(),
  userId: text('user_id')
    .notNull()
    .references(() => users.id),
  expires: integer('expires').notNull(),
  secondVerified: integer('second_verified').notNull().default(0),
});
export const attempts = sqliteTable('attempts', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  expires: integer('expires').notNull(),
});
