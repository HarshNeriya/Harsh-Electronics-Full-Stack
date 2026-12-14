import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { catalog, categories } from '../src/data/catalog.js';

const html = await readFile('dist/index.html', 'utf8');
const pages = {
  shop: 'Shop',
  search: 'Search Results',
  cart: 'Shopping Cart',
  checkout: 'Checkout',
  wishlist: 'Wishlist',
  services: 'Repair Services',
  'book-repair': 'Book Repair',
  about: 'About Us',
  contact: 'Contact Us',
  login: 'Login',
  register: 'Registration',
  account: 'My Account',
  orders: 'Order History',
  'track-order': 'Track Order',
  privacy: 'Privacy Policy',
  returns: 'Return Policy',
  terms: 'Terms & Conditions',
  admin: 'Admin Dashboard',
};

for (const product of catalog) {
  pages['product/' + product.id] = product.name;
}

for (const category of categories) {
  pages['category/' + category.id] = category.name;
}

for (const [route, title] of Object.entries(pages)) {
  const directory = join('dist', route);
  await mkdir(directory, { recursive: true });

  const pageTitle =
    '<title>' +
    title.replaceAll('&', '&amp;') +
    ' | Harsh Electronics</title>';
  await writeFile(
    join(directory, 'index.html'),
    html.replace(/<title>.*?<\/title>/, pageTitle),
  );
}

// Provide hosts with a not-found document that has its own page title.
await writeFile(
  'dist/404.html',
  html.replace(
    /<title>.*?<\/title>/,
    '<title>Page Not Found | Harsh Electronics</title>',
  ),
);
