export const normalizeIdentifier = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

export function matchesIdentifier(value, query) {
  const term = normalizeIdentifier(query);
  return Boolean(term && normalizeIdentifier(value).includes(term));
}

export function searchProducts(
  products,
  query,
  categoryName = (product) => product.category,
) {
  const term = query.trim().toLowerCase();
  if (!term) return products;
  const identifier = normalizeIdentifier(term);
  const words = term.split(/\s+/);
  return products
    .map((product) => {
      const identifiers = [product.part, product.model, product.id].map(
        normalizeIdentifier,
      );
      const description = [
        product.name,
        product.brand,
        categoryName(product),
        product.part,
        product.model,
        product.id,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      let score = 0;
      const brand = normalizeIdentifier(product.brand);
      const brandedMatch = brand && identifier.startsWith(brand) &&
        identifiers.some(value => value && brand + value === identifier);
      if (identifier && (identifiers.includes(identifier) || brandedMatch)) score = 4;
      else if (
        identifier &&
        identifiers.some((value) => value.startsWith(identifier))
      )
        score = 3;
      else if (description.includes(term)) score = 2;
      else if (words.every(word => description.includes(word) ||
        identifiers.some(value => matchesIdentifier(value, word)))) score = 1;
      else if (
        identifier &&
        identifiers.some((value) => value.includes(identifier))
      )
        score = 1;
      return { product, score };
    })
    .filter((result) => result.score)
    .sort((a, b) => b.score - a.score)
    .map((result) => result.product);
}
