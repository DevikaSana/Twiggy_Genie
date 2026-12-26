/**
 * Curated, dish-accurate food photography library (Unsplash — free commercial license).
 * All URLs use fixed crops, responsive widths, and have styled gradient fallbacks
 * via CuisineBanner / FoodImage so broken images never ruin layouts.
 */

export type FoodMediaMeta = {
  img: string;
  gradient: string;
  label: string;
};

const u = (id: string, w = 900) =>
  `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=${w}&q=80`;

export const HERO_BACKDROPS = [
  u("1585937421612-70a008356fbe", 1800), // rich Indian thali / curries feast
  u("1563379091339-03b21ab4a4f8", 1800), // dramatic saffron biryani
  u("1668236543090-82eba5ee5976", 1800), // crispy golden masala dosa
] as const;

export const CUISINE_MEDIA: Record<string, FoodMediaMeta> = {
  Biryani: {
    img: u("1563379091339-03b21ab4a4f8", 960),
    gradient: "from-amber-950 via-orange-900 to-plum",
    label: "Biryani",
  },
  "South Indian": {
    img: u("1668236543090-82eba5ee5976", 960),
    gradient: "from-emerald-950 via-teal-900 to-plum",
    label: "South Indian",
  },
  "North Indian": {
    img: u("1585937421612-70a008356fbe", 960),
    gradient: "from-rose-950 via-orange-950 to-plum",
    label: "North Indian",
  },
  Chinese: {
    img: u("1585032226651-759b368d7246", 960),
    gradient: "from-red-950 via-amber-950 to-plum",
    label: "Chinese",
  },
  "Street Food": {
    img: u("1601050690597-df0568f70950", 960),
    gradient: "from-orange-950 via-amber-900 to-plum",
    label: "Street Food",
  },
  Desserts: {
    img: u("1551024601-bec78aea704b", 960),
    gradient: "from-fuchsia-950 via-pink-900 to-plum",
    label: "Desserts",
  },
  Healthy: {
    img: u("1512621776951-a57141f2eefd", 960),
    gradient: "from-teal-950 via-emerald-900 to-plum",
    label: "Healthy",
  },
  Seafood: {
    img: u("1559737558-2f5a35f4523b", 960),
    gradient: "from-sky-950 via-cyan-900 to-plum",
    label: "Seafood",
  },
};

/**
 * Specific dish keyword -> verified relevant food photograph (thumb-sized for fast loading).
 * Matched longest/most-specific keywords first.
 */
const DISH_IMAGE_RULES: Array<[string, string]> = [
  // Biryanis
  ["hyderabadi chicken biryani", u("1563379091339-03b21ab4a4f8", 520)],
  ["mutton biryani", u("1642821373181-696a54913e93", 520)],
  ["paneer biryani", u("1589302168068-964664d93dc0", 520)],
  ["veg dum biryani", u("1589302168068-964664d93dc0", 520)],
  ["egg biryani", u("1563379091339-03b21ab4a4f8", 520)],
  ["biryani", u("1563379091339-03b21ab4a4f8", 520)],

  // South Indian
  ["mysore masala dosa", u("1668236543090-82eba5ee5976", 520)],
  ["masala dosa", u("1668236543090-82eba5ee5976", 520)],
  ["dosa", u("1668236543090-82eba5ee5976", 520)],
  ["idli", u("1589301760014-d929f3979dbc", 520)],
  ["medu vada", u("1630383249896-424e482df921", 520)],
  ["upma", u("1630383249896-424e482df921", 520)],
  ["lemon rice", u("1596797038530-2c107229654b", 520)],
  ["veg thali", u("1546833999-b9f581a1996d", 520)],

  // North Indian
  ["butter chicken", u("1603894584373-5ac82b2ae398", 520)],
  ["chettinad chicken", u("1603894584373-5ac82b2ae398", 520)],
  ["rogan josh", u("1545247181-516773cae754", 520)],
  ["paneer butter masala", u("1631452180519-c014fe946bc7", 520)],
  ["kadai paneer", u("1631452180519-c014fe946bc7", 520)],
  ["dal makhani", u("1546833999-b9f581a1996d", 520)],
  ["chole bhature", u("1626132647523-66f5bf380027", 520)],
  ["aloo paratha", u("1626074353765-517a681e40be", 520)],
  ["jeera rice", u("1596797038530-2c107229654b", 520)],
  ["kathi roll", u("1626700051175-6818013e1d4f", 520)],

  // Chinese / Indo-Chinese
  ["hakka noodles", u("1585032226651-759b368d7246", 520)],
  ["schezwan fried rice", u("1603133872878-684f208fb84b", 520)],
  ["egg fried rice", u("1603133872878-684f208fb84b", 520)],
  ["fried rice", u("1603133872878-684f208fb84b", 520)],
  ["chilli paneer", u("1603894584373-5ac82b2ae398", 520)],
  ["manchurian", u("1585032226651-759b368d7246", 520)],
  ["kung pao", u("1525755662778-989d0524087e", 520)],

  // Street Food
  ["pav bhaji", u("1606491956689-2ea866880c84", 520)],
  ["pani puri", u("1601050690597-df0568f70950", 520)],
  ["bhel puri", u("1601050690597-df0568f70950", 520)],
  ["vada pav", u("1606491956689-2ea866880c84", 520)],
  ["dabeli", u("1601050690597-df0568f70950", 520)],
  ["chaat", u("1601050690597-df0568f70950", 520)],

  // Seafood
  ["prawn curry", u("1559737558-2f5a35f4523b", 520)],
  ["crab masala", u("1559737558-2f5a35f4523b", 520)],
  ["fish fry", u("1519708227418-c8fd9a32b7a2", 520)],

  // Desserts
  ["gulab jamun", u("1605197161470-5d2a5c30d0b5", 520)],
  ["rasmalai", u("1551024601-bec78aea704b", 520)],
  ["chocolate brownie", u("1564355808539-22fda35bed7e", 520)],
  ["fruit custard", u("1488477181946-6428a0291777", 520)],
  ["chikki", u("1551024601-bec78aea704b", 520)],

  // Healthy
  ["quinoa salad", u("1512621776951-a57141f2eefd", 520)],
  ["paneer tikka salad", u("1546069901-ba9599a7e63c", 520)],
  ["grilled chicken bowl", u("1546069901-ba9599a7e63c", 520)],
  ["millet khichdi", u("1546833999-b9f581a1996d", 520)],
  ["salad", u("1512621776951-a57141f2eefd", 520)],
];

export function getDishImage(dishName: string, cuisine?: string): string {
  const lower = (dishName || "").toLowerCase();
  for (const [keyword, url] of DISH_IMAGE_RULES) {
    if (lower.includes(keyword)) return url;
  }
  if (cuisine && CUISINE_MEDIA[cuisine]?.img) {
    return CUISINE_MEDIA[cuisine].img;
  }
  return CUISINE_MEDIA["North Indian"].img;
}

export function getCuisineMeta(cuisine?: string): FoodMediaMeta {
  if (cuisine && CUISINE_MEDIA[cuisine]) return CUISINE_MEDIA[cuisine];
  return {
    img: CUISINE_MEDIA["North Indian"].img,
    gradient: "from-plum via-plum-soft to-amber-950",
    label: cuisine ?? "Cuisine",
  };
}
