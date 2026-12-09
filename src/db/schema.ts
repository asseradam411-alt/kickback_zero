import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  username: text('username').notNull().unique(),
  email: text('email'),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').notNull().default('local'),
  bestScore: integer('best_score').notNull().default(0),
  bestWave: integer('best_wave').notNull().default(1),
  totalKills: integer('total_kills').notNull().default(0),
  gamesPlayed: integer('games_played').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const gameRuns = pgTable('game_runs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  score: integer('score').notNull(),
  wave: integer('wave').notNull(),
  kills: integer('kills').notNull(),
  shotsFired: integer('shots_fired').notNull(),
  durationSeconds: integer('duration_seconds').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  gameRuns: many(gameRuns),
}));

export const gameRunsRelations = relations(gameRuns, ({ one }) => ({
  player: one(users, {
    fields: [gameRuns.userId],
    references: [users.id],
  }),
}));
