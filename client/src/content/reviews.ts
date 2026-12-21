/**
 * Customer reviews shown in the "What Our Customers Say" section on the home page.
 * These are real Google reviews of DARA, copied word for word. Add new ones to the list;
 * set `date` (e.g. '2026-11-14') only when you know when it was posted. Without one, no date is shown.
 */
export type CustomerReview = {
  name: string
  rating: 1 | 2 | 3 | 4 | 5
  text: string
  date?: string
  source: 'google'
}

export const customerReviews: CustomerReview[] = [
  {
    name: 'Jeffi Iniya Grace',
    rating: 5,
    text: 'Beautiful design, excellent quality, and a lovely finish! The ring and chain look elegant and stylish. Totally worth it! Very happy with my purchase. Highly recommended!',
    source: 'google',
  },
  {
    name: 'Ashwini N',
    rating: 5,
    text: 'Had a wonderful shopping experience! They have an amazing variety of collections. The staff were very friendly, helpful, and attentive throughout. The quality and designs were excellent, and the prices were also very reasonable.',
    source: 'google',
  },
  {
    name: 'Sathya Bala',
    rating: 5,
    text: 'All products are awesome and they treat the customer very fairly.',
    source: 'google',
  },
  {
    name: 'JOE JUDITH.F',
    rating: 5,
    text: 'This shop has a huge variety of collections. U can purchase with full satisfaction.',
    source: 'google',
  },
  {
    name: 'Jesi Joash',
    rating: 5,
    text: 'I had a fantastic experience shopping at DARA! The staff was incredibly welcoming and patient while I browsed their collections. They have a stunning variety of traditional and modern designs. Highly recommend this store for anyone looking to buy quality jewellery and other accessories.',
    source: 'google',
  },
  {
    name: 'Abinaya',
    rating: 5,
    text: 'Service is good. Collections are very unique and likeable.',
    source: 'google',
  },
  {
    name: 'PUNITHA V',
    rating: 5,
    text: 'Need more collections of silver like bracelets…other than that it was very awesome having beautiful and unique things.',
    source: 'google',
  },
  {
    name: 'Kavi Me',
    rating: 5,
    text: 'Dara has got a variety of collections that meets the expectations of all ages. Loved their collections and hospitality. I went for their ear cuffs and bugadi collections and it was spot on. Glad Tirunelveli has got such spot! Kudos to DARA. Accessorise every occasion!',
    source: 'google',
  },
]
