// A dish's id in data/dish-photos.json and images/dishes: country + its Latin name, plain ASCII.
export const dishSlug = (country, name) =>
  `${country}-${name}`
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/ı/g, 'i')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
