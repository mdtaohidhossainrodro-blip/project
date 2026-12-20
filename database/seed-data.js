// Seed data - first run e database e boshe jay
// Prices are in BDT (taka)

const categories = [
  { id: 1, nameEn: "Biryani & Rice", nameBn: "বিরিয়ানি ও ভাত", icon: "🍛" },
  { id: 2, nameEn: "Burger & Fast Food", nameBn: "বার্গার ও ফাস্ট ফুড", icon: "🍔" },
  { id: 3, nameEn: "Pizza & Pasta", nameBn: "পিজ্জা ও পাস্তা", icon: "🍕" },
  { id: 4, nameEn: "Bangla Thali", nameBn: "বাংলা থালি", icon: "🍽️" },
  { id: 5, nameEn: "Kebab & Snacks", nameBn: "কাবাব ও স্ন্যাকস", icon: "🍢" },
  { id: 6, nameEn: "Drinks & Dessert", nameBn: "পানীয় ও মিষ্টি", icon: "🧋" },
  { id: 7, nameEn: "Combo & Meal Deals", nameBn: "কম্বো ও মিল ডিল", icon: "🎁" }
];

const menuItems = [
  // Biryani & Rice
   { id: 1, categoryId: 1, nameEn: "Chicken Biryani", nameBn: "চিকেন বিরিয়ানি", price: 180, oldPrice: 0, rating: 4.8, timeMins: 30, spicy: true, veg: false, available: true, icon: "🍛", description: "Polao chal, murgi, dim ar salad. Sathe borhani nile bhalo lage." },
   { id: 2, categoryId: 1, nameEn: "Beef Tehari", nameBn: "বিফ তেহারি", price: 220, oldPrice: 0, rating: 4.9, timeMins: 35, spicy: true, veg: false, available: true, icon: "🥘", description: "Gorur mangsho diye tehari, sorishar teler ghran ache." },
   { id: 3, categoryId: 1, nameEn: "Mutton Kacchi Biryani", nameBn: "মাটন কাচ্চি বিরিয়ানি", price: 350, oldPrice: 0, rating: 4.9, timeMins: 45, spicy: true, veg: false, available: true, icon: "🍖", description: "Khasir mangsho ar alu diye kacchi. Shukrobar-e taratari shesh hoye jay." },
   { id: 4, categoryId: 1, nameEn: "Chicken Fried Rice", nameBn: "চিকেন ফ্রাইড রাইস", price: 200, oldPrice: 0, rating: 4.6, timeMins: 25, spicy: false, veg: false, available: true, icon: "🍚", description: "Murgi, dim ar sobji diye fried rice." },
   { id: 5, categoryId: 1, nameEn: "Vegetable Khichuri", nameBn: "সবজি খিচুড়ি", price: 120, oldPrice: 0, rating: 4.5, timeMins: 20, spicy: false, veg: true, available: true, icon: "🥗", description: "Mug daler khichuri, sathe dim bhaji." },

  // Burger & Fast Food
   { id: 6, categoryId: 2, nameEn: "Smoky Chicken Burger", nameBn: "স্মোকি চিকেন বার্গার", price: 150, oldPrice: 170, rating: 4.7, timeMins: 20, spicy: true, veg: false, available: true, icon: "🍔", description: "Chicken patty, cheese ar nijeder sauce." },
   { id: 7, categoryId: 2, nameEn: "Beef Cheese Burger", nameBn: "বিফ চিজ বার্গার", price: 220, oldPrice: 0, rating: 4.8, timeMins: 25, spicy: false, veg: false, available: true, icon: "🍔", description: "Gorur mangshor patty, cheese ar peyaj." },
   { id: 8, categoryId: 2, nameEn: "Crispy Fried Chicken (2 pc)", nameBn: "ক্রিসপি ফ্রাইড চিকেন", price: 220, oldPrice: 0, rating: 4.7, timeMins: 25, spicy: true, veg: false, available: true, icon: "🍗", description: "2 piece crispy chicken, sathe sauce." },
   { id: 9, categoryId: 2, nameEn: "Chicken Shawarma", nameBn: "চিকেন শাওয়ারমা", price: 150, oldPrice: 0, rating: 4.6, timeMins: 15, spicy: false, veg: false, available: true, icon: "🌯", description: "Murgi ar garlic sauce diye shawarma." },
   { id: 10, categoryId: 2, nameEn: "Loaded French Fries", nameBn: "লোডেড ফ্রেঞ্চ ফ্রাই", price: 120, oldPrice: 0, rating: 4.5, timeMins: 15, spicy: false, veg: true, available: true, icon: "🍟", description: "Cheese sauce diye french fry." },

  // Pizza & Pasta
   { id: 11, categoryId: 3, nameEn: "Chicken Cheese Pizza (10 inch)", nameBn: "চিকেন চিজ পিজ্জা", price: 450, oldPrice: 500, rating: 4.8, timeMins: 35, spicy: false, veg: false, available: true, icon: "🍕", description: "10 inch, murgi ar mozzarella cheese." },
   { id: 12, categoryId: 3, nameEn: "Beef Pepperoni Pizza (10 inch)", nameBn: "বিফ পেপারনি পিজ্জা", price: 550, oldPrice: 0, rating: 4.9, timeMins: 35, spicy: true, veg: false, available: true, icon: "🍕", description: "10 inch, beef pepperoni ar cheese." },
   { id: 13, categoryId: 3, nameEn: "Veggie Delight Pizza (8 inch)", nameBn: "ভেজি ডিলাইট পিজ্জা", price: 320, oldPrice: 0, rating: 4.4, timeMins: 30, spicy: false, veg: true, available: true, icon: "🍕", description: "8 inch, mashroom, capsicum ar peyaj." },
   { id: 14, categoryId: 3, nameEn: "Creamy Chicken Pasta", nameBn: "ক্রিমি চিকেন পাস্তা", price: 260, oldPrice: 0, rating: 4.7, timeMins: 25, spicy: false, veg: false, available: true, icon: "🍝", description: "White sauce pasta, murgi diye." },
   { id: 15, categoryId: 3, nameEn: "Spicy Naga Pasta", nameBn: "স্পাইসি নাগা পাস্তা", price: 280, oldPrice: 0, rating: 4.6, timeMins: 25, spicy: true, veg: false, available: true, icon: "🌶️", description: "Naga morich diye jhal pasta. Jhal khete parle nin." },

  // Bangla Thali
   { id: 16, categoryId: 4, nameEn: "Hilsa Fish Thali", nameBn: "ইলিশ মাছের থালি", price: 380, oldPrice: 0, rating: 4.9, timeMins: 40, spicy: true, veg: false, available: true, icon: "🐟", description: "Ilish bhaja, dal, bhorta, bhat ar salad." },
   { id: 17, categoryId: 4, nameEn: "Beef Bhuna Thali", nameBn: "বিফ ভুনা থালি", price: 320, oldPrice: 0, rating: 4.8, timeMins: 35, spicy: true, veg: false, available: true, icon: "🍲", description: "Gorur mangsho bhuna, bhat, dal ar bhorta." },
   { id: 18, categoryId: 4, nameEn: "Chicken Roast Thali", nameBn: "চিকেন রোস্ট থালি", price: 280, oldPrice: 0, rating: 4.7, timeMins: 35, spicy: false, veg: false, available: true, icon: "🍗", description: "Murgi roast, polao ar salad." },
   { id: 19, categoryId: 4, nameEn: "Veg Bhorta Thali", nameBn: "ভর্তা থালি", price: 150, oldPrice: 0, rating: 4.6, timeMins: 25, spicy: true, veg: true, available: true, icon: "🥔", description: "Aloo bhorta, begun bhorta, dal ar bhat." },

  // Kebab & Snacks
   { id: 20, categoryId: 5, nameEn: "Chicken Tikka Kebab", nameBn: "চিকেন টিক্কা কাবাব", price: 220, oldPrice: 0, rating: 4.8, timeMins: 25, spicy: true, veg: false, available: true, icon: "🍢", description: "Koylay pora chicken tikka, pudina chatni shoho." },
   { id: 21, categoryId: 5, nameEn: "Beef Seekh Kebab", nameBn: "বিফ শিক কাবাব", price: 280, oldPrice: 0, rating: 4.8, timeMins: 30, spicy: true, veg: false, available: true, icon: "🍢", description: "Gorur shik kabab, peyaj salad ar raita." },
   { id: 22, categoryId: 5, nameEn: "Chicken Wings (6 pc)", nameBn: "চিকেন উইংস", price: 200, oldPrice: 0, rating: 4.6, timeMins: 20, spicy: true, veg: false, available: true, icon: "🍗", description: "6 piece wings, BBQ ba jhal — jeta bolben." },
   { id: 23, categoryId: 5, nameEn: "Vegetable Singara (4 pc)", nameBn: "সবজি সিঙ্গারা", price: 60, oldPrice: 0, rating: 4.5, timeMins: 10, spicy: false, veg: true, available: true, icon: "🥟", description: "4 piece sobji singara." },
   { id: 24, categoryId: 5, nameEn: "Fuchka Plate", nameBn: "ফুচকা প্লেট", price: 80, oldPrice: 0, rating: 4.7, timeMins: 10, spicy: true, veg: true, available: true, icon: "🫓", description: "Tok-jhal fuchka, 8 piece." },

  // Drinks & Dessert
   { id: 25, categoryId: 6, nameEn: "Borhani", nameBn: "বোরহানি", price: 60, oldPrice: 0, rating: 4.8, timeMins: 5, spicy: true, veg: true, available: true, icon: "🥛", description: "Biryani-r sathe borhani." },
   { id: 26, categoryId: 6, nameEn: "Cold Coffee", nameBn: "কোল্ড কফি", price: 120, oldPrice: 0, rating: 4.6, timeMins: 10, spicy: false, veg: true, available: true, icon: "🧋", description: "Thanda coffee, upore chocolate." },
   { id: 27, categoryId: 6, nameEn: "Mango Lassi", nameBn: "আমের লাচ্ছি", price: 120, oldPrice: 0, rating: 4.7, timeMins: 10, spicy: false, veg: true, available: true, icon: "🥭", description: "Aam diye ghono lacchi. Aamer morshume paben." },
   { id: 28, categoryId: 6, nameEn: "Firni Cup", nameBn: "ফিরনি", price: 80, oldPrice: 0, rating: 4.8, timeMins: 5, spicy: false, veg: true, available: true, icon: "🍮", description: "Matir bati-te firni." },
   { id: 29, categoryId: 6, nameEn: "Misti Doi", nameBn: "মিষ্টি দই", price: 80, oldPrice: 0, rating: 4.7, timeMins: 5, spicy: false, veg: true, available: true, icon: "🍯", description: "Mishti doi." }
];

const riders = [
  { id: 1, name: "Rahim Uddin", phone: "01711000001", area: "Kasba", status: "available", vehicle: "Motorbike" },
  { id: 2, name: "Karim Mia", phone: "01711000002", area: "Brahmanbaria Sadar", status: "available", vehicle: "Motorbike" },
  { id: 3, name: "Sakib Hasan", phone: "01711000003", area: "Akhaura", status: "busy", vehicle: "Bicycle" }
];

const vouchers = [
  { id: 1, code: "WELCOME10", discountPercent: 10, minOrder: 300, active: true },
  { id: 2, code: "BIRYANI20", discountPercent: 20, minOrder: 600, active: true },
  { id: 3, code: "FREEDEL", discountPercent: 0, minOrder: 500, active: true, freeDelivery: true }
];


// Combo / meal deals (foodpanda-Toast style bundles) - normal menu item hishebei order hoy
menuItems.push(
  { id: 30, categoryId: 7, nameEn: "Family Biryani Combo (4 Person)", nameBn: "ফ্যামিলি বিরিয়ানি কম্বো", price: 899, oldPrice: 1180, rating: 4.9, timeMins: 45, spicy: true, veg: false, available: true, icon: "🎁", description: "4 Chicken Biryani + 4 Borhani + salad. Family-r jonno best deal.", isCombo: true, comboItems: "Chicken Biryani x4, Borhani x4, Salad" },
  { id: 31, categoryId: 7, nameEn: "Burger Duo Combo", nameBn: "বার্গার ডুয়ো কম্বো", price: 449, oldPrice: 598, rating: 4.8, timeMins: 25, spicy: true, veg: false, available: true, icon: "🍔", description: "2 Smoky Chicken Burger + Loaded Fries + 2 Cold Coffee.", isCombo: true, comboItems: "Smoky Chicken Burger x2, Loaded Fries, Cold Coffee x2" },
  { id: 32, categoryId: 7, nameEn: "Pizza Party Combo", nameBn: "পিজ্জা পার্টি কম্বো", price: 999, oldPrice: 1298, rating: 4.9, timeMins: 40, spicy: false, veg: false, available: true, icon: "🍕", description: "Chicken Cheese Pizza + Chicken Wings (6 pc) + Mango Lassi x2.", isCombo: true, comboItems: "Chicken Cheese Pizza, Wings x6, Mango Lassi x2" },
  { id: 33, categoryId: 7, nameEn: "Student Budget Meal", nameBn: "স্টুডেন্ট বাজেট মিল", price: 199, oldPrice: 270, rating: 4.7, timeMins: 20, spicy: false, veg: false, available: true, icon: "🎓", description: "Chicken Fried Rice + Borhani. Student-der jonno sosta complete meal.", isCombo: true, comboItems: "Chicken Fried Rice, Borhani" }
);

// Nutrition / allergen / spice level (approx values, menu card e dekhano hoy)
const nutritionByCategory = {
  1: { calories: 650, protein: 28 }, 2: { calories: 520, protein: 24 },
  3: { calories: 780, protein: 32 }, 4: { calories: 720, protein: 34 },
  5: { calories: 380, protein: 26 }, 6: { calories: 180, protein: 4 },
  7: { calories: 1450, protein: 62 }
};
menuItems.forEach((m) => {
  const base = nutritionByCategory[m.categoryId] || { calories: 450, protein: 20 };
  m.calories = m.calories || base.calories + (m.id % 5) * 20;
  m.protein = m.protein || base.protein + (m.id % 4);
  const text = (m.nameEn + " " + m.description).toLowerCase();
  const allergens = [];
  if (/pizza|pasta|burger|shawarma|singara|fuchka|naan|wrap/.test(text)) allergens.push("gluten");
  if (/cheese|borhani|lassi|firni|doi|coffee|cream|raita/.test(text)) allergens.push("milk");
  if (/egg|biryani|fried rice|pasta/.test(text)) allergens.push("egg");
  if (/peanut|singara/.test(text)) allergens.push("peanut");
  if (/hilsa|fish|shutki/.test(text)) allergens.push("fish");
  m.allergens = allergens.join(", ") || "none known";
  m.spiceLevel = /naga/.test(text) ? 3 : (m.spicy ? 2 : 0); // 0 none, 1 mild, 2 medium, 3 hot
  m.isCombo = !!m.isCombo;
  m.comboItems = m.comboItems || "";
});

// Delivery zones - Kasba / Brahmanbaria area (fee, minimum order, free delivery threshold, ETA)
const deliveryZones = [
  { id: "kasba-pourashava", nameEn: "Kasba Pourashava", nameBn: "কসবা পৌরসভা", fee: 40, minOrder: 150, freeAbove: 500, etaMins: 30 },
  { id: "kasba-upazila", nameEn: "Kasba Upazila (villages)", nameBn: "কসবা উপজেলা (গ্রাম)", fee: 60, minOrder: 200, freeAbove: 700, etaMins: 45 },
  { id: "akhaura", nameEn: "Akhaura", nameBn: "আখাউড়া", fee: 80, minOrder: 300, freeAbove: 900, etaMins: 60 },
  { id: "brahmanbaria-sadar", nameEn: "Brahmanbaria Sadar", nameBn: "ব্রাহ্মণবাড়িয়া সদর", fee: 100, minOrder: 400, freeAbove: 1200, etaMins: 75 },
  { id: "nabinagar", nameEn: "Nabinagar", nameBn: "নবীনগর", fee: 120, minOrder: 500, freeAbove: 1500, etaMins: 90 }
];

// Restaurant tables for QR table ordering (table e QR scan -> ?table=5)
const restaurantTables = Array.from({ length: 12 }, (_, i) => ({
  id: i + 1, tableNo: i + 1, seats: i < 4 ? 2 : (i < 9 ? 4 : 6),
  zone: i >= 9 ? "VIP Cabin" : (i >= 6 ? "Rooftop" : "Main Hall"),
  qrCode: "TABLE-" + (i + 1)
}));

// Kasba Kitchen Pro subscription
const subscriptionPlans = [
  { id: "pro-monthly", nameEn: "Kasba Kitchen Pro (Monthly)", nameBn: "কসবা কিচেন প্রো (মাসিক)", price: 199, days: 30, benefits: "Free delivery on all orders, member-only offers, priority kitchen queue" },
  { id: "pro-yearly", nameEn: "Kasba Kitchen Pro (Yearly)", nameBn: "কসবা কিচেন প্রো (বার্ষিক)", price: 1499, days: 365, benefits: "Free delivery all year, member-only offers, priority kitchen queue, birthday treat" }
];

module.exports = { categories, menuItems, riders, vouchers, deliveryZones, restaurantTables, subscriptionPlans };
