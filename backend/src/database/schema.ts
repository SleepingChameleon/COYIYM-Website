import {
  pgTable,
  pgEnum,
  serial,
  integer,
  varchar,
  text,
  boolean,
  timestamp,
  jsonb,
  unique,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// --------------------------------------------------
// ENUMS
// --------------------------------------------------

export const userRoleEnum = pgEnum('user_role', ['admin', 'contributor']);

export const publicationStatusEnum = pgEnum('publication_status', [
  'pending',
  'approved',
  'rejected',
  'published',
  'archived',
]);

export const eventTypeEnum = pgEnum('event_type', ['regular', 'church_feast']);

export const mediaTypeEnum = pgEnum('media_type', ['image', 'audio']);

export const requestStatusEnum = pgEnum('request_status', [
  'new',
  'emailed',
  'email_failed',
  'handled',
  'closed',
]);

// --------------------------------------------------
// USERS
// --------------------------------------------------

export const users = pgTable('users', {
  id: serial('id').primaryKey(),

  fullName: varchar('full_name', { length: 150 }).notNull(),

  email: varchar('email', { length: 255 }).notNull().unique(),

  // Store a password HASH, never a plaintext password.
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),

  role: userRoleEnum('role').notNull().default('contributor'),

  districtId: integer('district_id').references(() => districts.id, {
    onDelete: 'restrict',
  }),

  isActive: boolean('is_active').notNull().default(true),

  mustChangePassword: boolean('must_change_password').notNull().default(false),

  passwordChangedAt: timestamp('password_changed_at', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),

  tokenVersion: integer('token_version').notNull().default(0),

  createdAt: timestamp('created_at', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),

  updatedAt: timestamp('updated_at', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
});

// --------------------------------------------------
// DISTRICTS
// --------------------------------------------------

export const districts = pgTable('districts', {
  id: serial('id').primaryKey(),

  name: varchar('name', { length: 150 }).notNull(),

  slug: varchar('slug', { length: 180 }).notNull().unique(),

  description: text('description'),

  createdAt: timestamp('created_at', {
    withTimezone: true,
  })
    .notNull()
    .defaultNow(),
});

// --------------------------------------------------
// POSTS / WEBSITE CONTENT
// --------------------------------------------------

export const posts = pgTable(
  'posts',
  {
    id: serial('id').primaryKey(),

    title: varchar('title', { length: 250 }).notNull(),

    slug: varchar('slug', { length: 280 }).notNull().unique(),

    // Examples: general, youth, ministers, evangelism
    section: varchar('section', { length: 100 }).notNull(),

    summary: text('summary'),

    body: text('body'),

    status: publicationStatusEnum('status').notNull().default('pending'),

    authorId: integer('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    districtId: integer('district_id').references(() => districts.id, {
      onDelete: 'restrict',
    }),

    reviewedBy: integer('reviewed_by').references(() => users.id, {
      onDelete: 'set null',
    }),

    reviewedAt: timestamp('reviewed_at', {
      withTimezone: true,
    }),

    publishedAt: timestamp('published_at', {
      withTimezone: true,
    }),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('posts_section_idx').on(table.section),
    index('posts_status_idx').on(table.status),
    index('posts_author_idx').on(table.authorId),
    index('posts_district_idx').on(table.districtId),
  ],
);

// --------------------------------------------------
// EVENTS
// --------------------------------------------------

export const events = pgTable(
  'events',
  {
    id: serial('id').primaryKey(),

    title: varchar('title', { length: 250 }).notNull(),

    slug: varchar('slug', { length: 280 }).notNull().unique(),

    description: text('description'),

    location: varchar('location', { length: 300 }),

    // Store timezone-aware timestamps.
    startsAt: timestamp('starts_at', {
      withTimezone: true,
    }).notNull(),

    endsAt: timestamp('ends_at', {
      withTimezone: true,
    }),

    section: varchar('section', { length: 100 }).notNull(),

    eventType: eventTypeEnum('event_type').notNull().default('regular'),

    status: publicationStatusEnum('status').notNull().default('pending'),

    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('events_start_idx').on(table.startsAt),
    index('events_status_idx').on(table.status),
  ],
);

// --------------------------------------------------
// MEDIA: IMAGES AND AUDIO
// --------------------------------------------------

export const media = pgTable(
  'media',
  {
    id: serial('id').primaryKey(),

    type: mediaTypeEnum('type').notNull().default('image'),

    // Examples: events, youth, districts, baptism-gallery
    section: varchar('section', { length: 100 }).notNull(),

    // Object storage key, not the actual file contents.
    // Example: pending/uuid/original.jpg
    storageKey: varchar('storage_key', { length: 500 }).notNull().unique(),

    mimeType: varchar('mime_type', { length: 100 }).notNull(),

    // File size in bytes.
    sizeBytes: integer('size_bytes').notNull(),

    caption: text('caption'),

    altText: varchar('alt_text', { length: 300 }),

    status: publicationStatusEnum('status').notNull().default('pending'),

    uploadedBy: integer('uploaded_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    // Optional relationships: a media item can belong
    // to a post, an event, or a standalone gallery.
    postId: integer('post_id').references(() => posts.id, {
      onDelete: 'set null',
    }),

    eventId: integer('event_id').references(() => events.id, {
      onDelete: 'set null',
    }),

    reviewedBy: integer('reviewed_by').references(() => users.id, {
      onDelete: 'set null',
    }),

    reviewedAt: timestamp('reviewed_at', {
      withTimezone: true,
    }),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('media_section_idx').on(table.section),
    index('media_status_idx').on(table.status),
    index('media_event_idx').on(table.eventId),
    index('media_post_idx').on(table.postId),
  ],
);

// --------------------------------------------------
// EVENT / DISTRICT MANY-TO-MANY RELATIONSHIP
// --------------------------------------------------

export const eventDistricts = pgTable(
  'event_districts',
  {
    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, {
        onDelete: 'cascade',
      }),

    districtId: integer('district_id')
      .notNull()
      .references(() => districts.id, {
        onDelete: 'cascade',
      }),

    startsAt: timestamp('starts_at', {
      withTimezone: true,
    }),

    endsAt: timestamp('ends_at', {
      withTimezone: true,
    }),

    venue: varchar('venue', {
      length: 300,
    }),

    description: text('description'),

    status: publicationStatusEnum('status').notNull().default('pending'),
  },
  (table) => [
    unique('event_district_unique').on(table.eventId, table.districtId),
  ],
);

export const districtScheduleSubmissions = pgTable(
  'district_schedule_submissions',
  {
    id: serial('id').primaryKey(),

    eventId: integer('event_id')
      .notNull()
      .references(() => events.id, {
        onDelete: 'restrict',
      }),

    districtId: integer('district_id')
      .notNull()
      .references(() => districts.id, {
        onDelete: 'restrict',
      }),

    startsAt: timestamp('starts_at', {
      withTimezone: true,
    }).notNull(),

    endsAt: timestamp('ends_at', {
      withTimezone: true,
    }).notNull(),

    venue: varchar('venue', {
      length: 300,
    }).notNull(),

    description: text('description'),

    status: publicationStatusEnum('status').notNull().default('pending'),

    submittedBy: integer('submitted_by')
      .notNull()
      .references(() => users.id, {
        onDelete: 'restrict',
      }),

    reviewedBy: integer('reviewed_by').references(() => users.id, {
      onDelete: 'set null',
    }),

    reviewComment: text('review_comment'),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),

    reviewedAt: timestamp('reviewed_at', {
      withTimezone: true,
    }),
  },
  (table) => [
    uniqueIndex('district_schedule_one_pending_idx')
      .on(table.eventId, table.districtId)
      .where(sql`${table.status} = 'pending'`),
  ],
);

// --------------------------------------------------
// POST REVIEW HISTORY
// --------------------------------------------------

export const postReviews = pgTable(
  'post_reviews',
  {
    id: serial('id').primaryKey(),

    postId: integer('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),

    reviewerId: integer('reviewer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    decision: varchar('decision', { length: 30 }).notNull(),

    comment: text('comment'),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('post_reviews_post_idx').on(table.postId)],
);

// --------------------------------------------------
// BAPTISM LETTER REQUESTS
// --------------------------------------------------

export const baptismRequests = pgTable(
  'baptism_requests',
  {
    id: serial('id').primaryKey(),

    fullName: varchar('full_name', { length: 150 }).notNull(),

    email: varchar('email', { length: 255 }).notNull(),

    phone: varchar('phone', { length: 40 }),

    message: text('message'),

    status: requestStatusEnum('status').notNull().default('new'),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('baptism_requests_created_idx').on(table.createdAt)],
);

// --------------------------------------------------
// VISITATION REQUESTS
// --------------------------------------------------

export const visitationRequests = pgTable(
  'visitation_requests',
  {
    id: serial('id').primaryKey(),

    fullName: varchar('full_name', { length: 150 }).notNull(),

    email: varchar('email', { length: 255 }),

    phone: varchar('phone', { length: 40 }).notNull(),

    preferredAt: timestamp('preferred_at', {
      withTimezone: true,
    }),

    message: text('message'),

    status: requestStatusEnum('status').notNull().default('new'),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [index('visitation_requests_created_idx').on(table.createdAt)],
);

// --------------------------------------------------
// AUDIT LOG
// --------------------------------------------------

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: serial('id').primaryKey(),

    actorId: integer('actor_id').references(() => users.id, {
      onDelete: 'set null',
    }),

    action: varchar('action', { length: 100 }).notNull(),

    entityType: varchar('entity_type', { length: 100 }),

    entityId: integer('entity_id'),

    details: jsonb('details'),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('audit_logs_created_idx').on(table.createdAt),
    index('audit_logs_actor_idx').on(table.actorId),
  ],
);

// Recording-specific metadata.
// The audio file itself remains in object storage.
export const recordings = pgTable(
  'recordings',
  {
    id: serial('id').primaryKey(),

    title: varchar('title', { length: 250 }).notNull(),

    slug: varchar('slug', { length: 280 }).notNull().unique(),

    description: text('description'),

    // Reference the audio file in the shared media table.
    audioMediaId: integer('audio_media_id')
      .notNull()
      .references(() => media.id, { onDelete: 'restrict' })
      .unique(),

    // Optional cover image.
    coverMediaId: integer('cover_media_id').references(() => media.id, {
      onDelete: 'set null',
    }),

    durationSeconds: integer('duration_seconds'),

    recordedAt: timestamp('recorded_at', {
      withTimezone: true,
    }),

    status: publicationStatusEnum('status').notNull().default('pending'),

    createdBy: integer('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),

    createdAt: timestamp('created_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),

    updatedAt: timestamp('updated_at', {
      withTimezone: true,
    })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index('recordings_status_idx').on(table.status),
    index('recordings_recorded_at_idx').on(table.recordedAt),
  ],
);

export const eventPhotos = pgTable('event_photos', {
  id: serial('id').primaryKey(),

  eventId: integer('event_id')
    .notNull()
    .references(() => events.id, { onDelete: 'cascade' }),

  imageUrl: text('image_url').notNull(),

  storagePath: text('storage_path').notNull().unique(),

  caption: text('caption'),

  uploadedBy: integer('uploaded_by')
    .notNull()
    .references(() => users.id),

  createdAt: timestamp('created_at', {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),
});
