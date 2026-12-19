import { z } from 'zod';

const text = (length = 100) => z.string().trim().min(1).max(length);
const optional = (length = 100) => z.string().trim().max(length).default('');
const email = z
  .string()
  .trim()
  .email()
  .max(254)
  .transform(value => value.toLowerCase());
const phone = z.string().trim().regex(/^\+?\d{7,15}$/);

export const reference = z.string().uuid();
export const slug = z.string().regex(/^[a-z0-9][a-z0-9.-]{0,79}$/);
export const orderStatuses = [
  'Order requested',
  'Confirmed',
  'Shipped',
  'Delivered',
  'Cancelled',
];
export const repairStatuses = [
  'Repair requested',
  'Contacted',
  'Scheduled',
  'Completed',
  'Cancelled',
];

export const product = z
  .object({
    id: slug,
    name: text(140),
    category: text(90),
    brand: text(60),
    model: text(120),
    part: text(90),
    type: optional(30),
    description: optional(500),
    size: z.number().int().min(1).max(200).nullable(),
    price: z.number().int().min(1).max(10000000),
    original: z.number().int().min(1).max(10000000),
    stock: z.number().int().min(0).max(100000),
    image: z.number().int().min(0).max(5),
    imageUrl: z
      .union([
        z
          .string()
          .trim()
          .max(2048)
          .url()
          .refine(value => value.startsWith('https://'), {
            message: 'Use an HTTPS image URL.',
          }),
        z.literal(''),
      ])
      .optional(),
    rating: z.number().min(0).max(5).optional(),
    featured: z.boolean(),
    bestseller: z.boolean(),
    fresh: z.boolean(),
  })
  .refine(value => value.original >= value.price, {
    message: 'Original price must be at least the selling price.',
  });

export const catalogSettings = {
  categories: z.object({
    name: text(90),
    image: z.number().int().min(0).max(5).default(1),
  }),
  brands: z.object({ name: text(60) }),
  banners: z.object({ name: text(100), detail: text(220) }),
};

export const offer = z.object({
  title: text(80),
  description: text(220),
  percent: z.number().int().min(0).max(90),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  enabled: z.boolean(),
  drawEnabled: z.boolean().default(false),
  bogoProductId: z.union([slug, z.literal('')]).default(''),
  prize: optional(100),
}).refine(value => !value.prize || value.drawEnabled, {
  path: ['prize'],
  message: 'Enable the winner draw to advertise a gift.',
}).refine(value => value.percent > 0 || value.bogoProductId || (value.prize && value.drawEnabled), {
  path: ['percent'],
  message: 'Use a discount, choose a Buy 1 Get 1 product, or enable a giveaway with a prize.',
}).refine(value => Date.parse(value.endsAt) > Date.parse(value.startsAt), {
  path: ['endsAt'],
  message: 'End time must be after the start time.',
});

export const offerCode = z.string().regex(/^[A-Z0-9][A-Z0-9-]{2,29}$/, {
  message: 'Use 3–30 uppercase letters, numbers or hyphens for the code.',
});

export const order = z
  .object({
    requestId: reference,
    name: text(80),
    email,
    phone,
    address: text(500),
    payment: z.enum(['UPI', 'Card', 'Cash on Delivery', 'Razorpay']),
    coupon: optional(30),
    items: z
      .array(
        z.object({
          id: slug,
          quantity: z.number().int().min(1).max(99),
        }),
      )
      .min(1)
      .max(100),
  })
  .refine(
    value => new Set(value.items.map(item => item.id)).size === value.items.length,
    { message: 'Each item must appear only once.' },
  );

export const repair = z
  .object({
    requestId: reference,
    name: text(80),
    phone,
    email: z.union([email, z.literal('')]).default(''),
    brand: text(60),
    model: text(80),
    type: text(40),
    size: text(40),
    problem: text(120),
    details: optional(500),
    address: text(500),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    hasPhoto: z.boolean().default(false),
  })
  .refine(
    ({ date }) => {
      // Round-trip the date because the regex alone accepts impossible calendar days.
      const day = new Date(date + 'T00:00:00Z');
      return (
        Number.isFinite(day.getTime()) &&
        day.toISOString().slice(0, 10) === date
      );
    },
    { message: 'Choose a valid service date.' },
  );

// Verify both the base64 encoding and file signature, not just the supplied MIME type.
export const productPhoto = z
  .object({
    type: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    data: z
      .string()
      .min(4)
      .max(4 * Math.ceil((2 * 1024 * 1024) / 3))
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  })
  .refine(
    ({ type, data }) => {
      const bytes = Buffer.from(data, 'base64');
      if (bytes.length > 2 * 1024 * 1024 || bytes.toString('base64') !== data) {
        return false;
      }

      if (type === 'image/jpeg') {
        return (
          bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) &&
          bytes.subarray(-2).equals(Buffer.from([255, 217]))
        );
      }

      if (type === 'image/png') {
        return bytes
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
      }

      return (
        bytes.length >= 12 &&
        bytes.toString('ascii', 0, 4) === 'RIFF' &&
        bytes.toString('ascii', 8, 12) === 'WEBP'
      );
    },
    { message: 'Upload a valid JPEG, PNG or WebP image up to 2 MB.' },
  );
