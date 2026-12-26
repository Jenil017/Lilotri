import type { Avatar, Reaction, Species } from '@lilotri/shared';
import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const now = sql`(unixepoch() * 1000)`;
const bool = (name: string) => integer(name, { mode: 'boolean' }).notNull().default(false);

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    username: text('username').notNull(),
    usernameKey: text('username_key').notNull(), // lower-cased, for case-insensitive uniqueness
    avatar: text('avatar').$type<Avatar>().notNull(),
    gender: text('gender'), // optional, never returned by the API
    email: text('email'), // lower-cased, verified by OTP, never returned by the API; null for seed accounts
    points: integer('points').notNull().default(0),
    isSeed: bool('is_seed'),
    isCreator: bool('is_creator'),
    isBanned: bool('is_banned'),
    createdAt: integer('created_at').notNull().default(now),
    updatedAt: integer('updated_at').notNull().default(now),
  },
  (t) => [
    uniqueIndex('users_username_key').on(t.usernameKey),
    uniqueIndex('users_email').on(t.email),
    index('users_points').on(t.points),
  ],
);

/** One row per signed-in device. The token itself is never stored, only its SHA-256. */
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    tokenHash: text('token_hash').notNull(),
    createdAt: integer('created_at').notNull().default(now),
  },
  (t) => [uniqueIndex('sessions_token_hash').on(t.tokenHash), index('sessions_user').on(t.userId)],
);

/** Pending email sign-in: one row per email, replaced on each send, deleted once used. */
export const emailCodes = sqliteTable(
  'email_codes',
  {
    email: text('email').primaryKey(),
    codeHash: text('code_hash').notNull(),
    expiresAt: integer('expires_at').notNull(),
    attempts: integer('attempts').notNull().default(0),
    sentAt: integer('sent_at').notNull(),
    windowStart: integer('window_start').notNull(), // start of the hourly send window
    sendCount: integer('send_count').notNull().default(1),
    ticketHash: text('ticket_hash'), // set after a verified code for a new email: allows exactly one sign-up
  },
  (t) => [uniqueIndex('email_codes_ticket').on(t.ticketHash)],
);

export const trees = sqliteTable(
  'trees',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    species: text('species').$type<Species>().notNull(),
    lat: real('lat').notNull(),
    lng: real('lng').notNull(),
    city: text('city').notNull(),
    area: text('area').notNull(),
    note: text('note'),
    waterCount: integer('water_count').notNull().default(0),
    lastWateredAt: integer('last_watered_at'),
    plantedAt: integer('planted_at').notNull(),
    day: text('day').notNull(), // IST date the tree was planted
    isSeed: bool('is_seed'),
    deletedAt: integer('deleted_at'),
  },
  (t) => [
    uniqueIndex('trees_one_per_day').on(t.userId, t.day), // enforces 1 plant/day at the database
    index('trees_lng_lat').on(t.lng, t.lat),
    index('trees_city_area').on(t.city, t.area),
    index('trees_planted_at').on(t.plantedAt),
  ],
);

export const waters = sqliteTable(
  'waters',
  {
    id: text('id').primaryKey(),
    treeId: text('tree_id').notNull(),
    userId: text('user_id').notNull(),
    day: text('day').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    uniqueIndex('waters_once_per_tree_day').on(t.treeId, t.userId, t.day),
    index('waters_user_day').on(t.userId, t.day),
  ],
);

export const comments = sqliteTable(
  'comments',
  {
    id: text('id').primaryKey(),
    treeId: text('tree_id').notNull(),
    userId: text('user_id').notNull(),
    /** Top-level comment this replies to; replies are one level deep. */
    parentId: text('parent_id'),
    body: text('body').notNull(),
    reportCount: integer('report_count').notNull().default(0),
    hidden: bool('hidden'),
    editedAt: integer('edited_at'),
    /** Soft delete by the author: body is cleared, replies stay. */
    deletedAt: integer('deleted_at'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [
    index('comments_tree_created').on(t.treeId, t.createdAt),
    index('comments_user_created').on(t.userId, t.createdAt),
    index('comments_parent').on(t.parentId),
  ],
);

export const commentReactions = sqliteTable(
  'comment_reactions',
  {
    commentId: text('comment_id').notNull(),
    userId: text('user_id').notNull(),
    emoji: text('emoji').$type<Reaction>().notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.commentId, t.userId] })],
);

export const reports = sqliteTable(
  'reports',
  {
    commentId: text('comment_id').notNull(),
    userId: text('user_id').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.commentId, t.userId] })],
);

export type NotificationPayload = {
  by: string;
  byArea: string | null;
  treeId: string;
  treeArea: string;
  species: Species;
};

export const notifications = sqliteTable(
  'notifications',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull(),
    type: text('type').$type<'water' | 'comment' | 'reply'>().notNull(),
    payload: text('payload', { mode: 'json' }).$type<NotificationPayload>().notNull(),
    read: bool('read'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('notifications_user_read').on(t.userId, t.read, t.createdAt)],
);

/** Public activity feed; also the audit trail of every plant, water and comment. */
export const events = sqliteTable(
  'events',
  {
    id: text('id').primaryKey(),
    type: text('type').$type<'plant' | 'water' | 'comment' | 'join' | 'bot'>().notNull(),
    actor: text('actor').notNull(), // username at the time of the event
    userId: text('user_id'),
    treeId: text('tree_id'),
    species: text('species').$type<Species>(),
    city: text('city'),
    area: text('area'),
    text: text('text'), // bot posts only
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('events_created').on(t.createdAt)],
);
