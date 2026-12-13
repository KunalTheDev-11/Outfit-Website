const ASSET_BASE = 'https://reel-ref-try-the-look.vercel.app/assets/';
const SHOP_BASE = 'https://nike-makknzjs.myshopify.com';

export const NATIVE_CATALOG = {
  source: `${SHOP_BASE}/pages/runway`,
  looks: [
    {
      name: 'The City Edit',
      description: 'A charcoal knit and easy denim.',
      image: `${ASSET_BASE}model-1-640.webp`,
      products: ['tatum-5-orbit-copy', 'tshirt', 'sweatshirt'],
    },
    {
      name: 'Gallery Opening',
      description: 'A clean white tee and relaxed denim.',
      image: `${ASSET_BASE}model-5-640.webp`,
      products: ['tatum-5-orbit', 'hoodie-black', 'tshirt'],
    },
    {
      name: 'Gallery Opening',
      description: 'Olive knitwear. A grounded palette.',
      image: `${ASSET_BASE}model-4-640.webp`,
      products: ['sweatshirt-plus', 'tatum-5-orbit', 'tshirt'],
    },
    {
      name: 'Studio Day',
      description: 'Black, white and laid-back denim.',
      image: `${ASSET_BASE}model-6-640.webp`,
      products: ['hoodie-black', 'tatum-5-orbit-copy', 'tshirt'],
    },
    {
      name: 'Studio Day',
      description: 'Burgundy layers. A tailored perspective.',
      image: `${ASSET_BASE}model-3-640.webp`,
      products: ['sweatshirt', 'tatum-5-orbit', 'tshirt'],
    },
    {
      name: 'Studio Day',
      description: 'A grey crew and your favourite denim.',
      image: `${ASSET_BASE}model-2-640.webp`,
      products: ['hoodie', 'air-jordan-12-retro-copy', 'tshirt'],
    },
  ],
  items: [
    {
      id: 'tatum-5-orbit-copy',
      name: 'Air Jordan 12 Retro',
      type: 'From the original lookbook',
      price: 149,
      image: `${ASSET_BASE}source-tatum-5-orbit-copy.webp`,
      sizes: ['40', '41', '42', '43', '44', '45', '46'],
      variants: [
        { id: 57015167025457, a: true, o: ['40'] },
        { id: 57015167058225, a: true, o: ['41'] },
        { id: 57015167090993, a: true, o: ['42'] },
        { id: 57015167123761, a: true, o: ['43'] },
        { id: 57015167156529, a: true, o: ['44'] },
        { id: 57015167189297, a: true, o: ['45'] },
        { id: 57015167222065, a: true, o: ['46'] },
      ],
      url: `${SHOP_BASE}/products/tatum-5-orbit-copy`,
    },
    {
      id: 'tshirt',
      name: 'Tshirt',
      type: 'From the original lookbook',
      price: 199,
      image: `${ASSET_BASE}source-tshirt.webp`,
      sizes: ['S', 'L', 'M', 'XL'],
      variants: [
        { id: 56835911582001, a: true, o: ['S'] },
        { id: 56835911614769, a: true, o: ['L'] },
        { id: 56835911647537, a: true, o: ['M'] },
        { id: 56835911680305, a: true, o: ['XL'] },
      ],
      url: `${SHOP_BASE}/products/tshirt`,
    },
    {
      id: 'sweatshirt',
      name: 'Sweatshirt',
      type: 'From the original lookbook',
      price: 199,
      image: `${ASSET_BASE}source-sweatshirt.webp`,
      sizes: ['S', 'L', 'M', 'XL'],
      variants: [
        { id: 56835806396721, a: true, o: ['S'] },
        { id: 56835806429489, a: true, o: ['L'] },
        { id: 56835806462257, a: true, o: ['M'] },
        { id: 56835806495025, a: true, o: ['XL'] },
      ],
      url: `${SHOP_BASE}/products/sweatshirt`,
    },
    {
      id: 'tatum-5-orbit',
      name: 'Tatum 5 Orbit',
      type: 'From the original lookbook',
      price: 149,
      image: `${ASSET_BASE}source-tatum-5-orbit.webp`,
      sizes: ['40', '41', '42', '43', '44', '45', '46'],
      variants: [
        { id: 57015166730545, a: true, o: ['40'] },
        { id: 57015166763313, a: true, o: ['41'] },
        { id: 57015166796081, a: true, o: ['42'] },
        { id: 57015166828849, a: true, o: ['43'] },
        { id: 57015166861617, a: true, o: ['44'] },
        { id: 57015166894385, a: true, o: ['45'] },
        { id: 57015166927153, a: true, o: ['46'] },
      ],
      url: `${SHOP_BASE}/products/tatum-5-orbit`,
    },
    {
      id: 'hoodie-black',
      name: 'Hoodie Black',
      type: 'From the original lookbook',
      price: 199,
      image: `${ASSET_BASE}source-hoodie-black.webp`,
      sizes: ['S', 'L', 'M', 'XL'],
      variants: [
        { id: 56836251681073, a: true, o: ['S'] },
        { id: 56836251713841, a: true, o: ['L'] },
        { id: 56836251746609, a: true, o: ['M'] },
        { id: 56836251779377, a: true, o: ['XL'] },
      ],
      url: `${SHOP_BASE}/products/hoodie-black`,
    },
    {
      id: 'sweatshirt-plus',
      name: 'Sweatshirt Plus',
      type: 'From the original lookbook',
      price: 199,
      image: `${ASSET_BASE}source-sweatshirt-plus.webp`,
      sizes: ['S', 'L', 'M', 'XL'],
      variants: [
        { id: 56836143743281, a: true, o: ['S'] },
        { id: 56836143776049, a: true, o: ['L'] },
        { id: 56836143808817, a: true, o: ['M'] },
        { id: 56836143841585, a: true, o: ['XL'] },
      ],
      url: `${SHOP_BASE}/products/sweatshirt-plus`,
    },
    {
      id: 'hoodie',
      name: 'Hoodie',
      type: 'From the original lookbook',
      price: 199,
      image: `${ASSET_BASE}source-hoodie.webp`,
      sizes: ['S', 'L', 'M', 'XL'],
      variants: [
        { id: 56836002185521, a: true, o: ['S'] },
        { id: 56836002218289, a: true, o: ['L'] },
        { id: 56836002251057, a: true, o: ['M'] },
        { id: 56836002283825, a: true, o: ['XL'] },
      ],
      url: `${SHOP_BASE}/products/hoodie`,
    },
    {
      id: 'air-jordan-12-retro-copy',
      name: 'Luka 5',
      type: 'From the original lookbook',
      price: 149,
      image: `${ASSET_BASE}source-air-jordan-12-retro-copy.webp`,
      sizes: ['40', '41', '42', '43', '44', '45', '46'],
      variants: [
        { id: 57015176364337, a: true, o: ['40'] },
        { id: 57015176397105, a: true, o: ['41'] },
        { id: 57015176429873, a: true, o: ['42'] },
        { id: 57015176462641, a: true, o: ['43'] },
        { id: 57015176495409, a: true, o: ['44'] },
        { id: 57015176528177, a: true, o: ['45'] },
        { id: 57015176560945, a: true, o: ['46'] },
      ],
      url: `${SHOP_BASE}/products/air-jordan-12-retro-copy`,
    },
  ],
};

export function validateCatalog(catalog) {
  if (!catalog || typeof catalog !== 'object' || !Array.isArray(catalog.items)) {
    throw new Error('The product list is unavailable.');
  }
  const byVariant = new Map();
  for (const item of catalog.items) {
    if (
      !item ||
      typeof item.id !== 'string' ||
      !item.id ||
      typeof item.name !== 'string' ||
      !item.name ||
      typeof item.price !== 'number' ||
      !Number.isFinite(item.price) ||
      item.price < 0 ||
      !Array.isArray(item.variants)
    ) {
      throw new Error('The product list is unavailable.');
    }
    for (const variant of item.variants) {
      if (
        !variant ||
        !Number.isSafeInteger(variant.id) ||
        typeof variant.a !== 'boolean' ||
        !Array.isArray(variant.o) ||
        !variant.o.every((val) => typeof val === 'string')
      ) {
        throw new Error('The product list is unavailable.');
      }
      byVariant.set(variant.id, { item, variant });
    }
  }
  return byVariant;
}
